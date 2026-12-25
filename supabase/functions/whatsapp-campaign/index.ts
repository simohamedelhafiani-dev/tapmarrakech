import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isOptOut } from "../_shared/whatsapp-opt-out.ts";

// Who a campaign can reach, which approved templates exist, and the submission
// of a new message to Meta's review. Sending goes through whatsapp-send-message.
const origin = Deno.env.get("KELYANI_APP_ORIGIN") ?? "";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Component = { type?: string; format?: string; text?: string; buttons?: { url?: string }[] };
type Template = { name?: string; language?: string; status?: string; components?: Component[] };

/** Only templates that can be sent as they are: no variable and no media to provide. */
function sendable(template: Template) {
  const parts = template.components ?? [];
  if (parts.some((part) => part.type === "HEADER" && part.format !== "TEXT")) return false;
  return !JSON.stringify(parts).includes("{{");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    if (!origin || req.headers.get("origin") !== origin) return new Response("origin_not_allowed", { status: 403, headers: { "Vary": "Origin" } });
    return new Response("ok", { headers: cors });
  }
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!origin || req.headers.get("origin") !== origin) return reply({ error: "origin_not_allowed" }, 403);
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const graphVersion = Deno.env.get("META_GRAPH_API_VERSION");
  if (!supabaseUrl || !anonKey || !serviceKey || !graphVersion || !/^v[0-9]{2,3}\.[0-9]+$/.test(graphVersion)) {
    return reply({ error: "server_configuration_invalid" }, 500);
  }

  const body = await req.json().catch(() => null) as { establishmentId?: unknown; action?: unknown; text?: unknown; language?: unknown } | null;
  const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId : "";
  if (!uuidPattern.test(establishmentId)) return reply({ error: "invalid_request_fields" }, 400);

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: auth } },
  });
  const { data: user, error: authError } = await userClient.auth.getUser();
  if (authError || !user.user) return reply({ error: "unauthorized" }, 401);
  const { data: allowed, error: accessError } = await userClient.rpc("user_can_manage_whatsapp", { target_establishment_id: establishmentId });
  if (accessError || allowed !== true) return reply({ error: "establishment_access_denied" }, 403);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: connection, error: connectionError } = await admin.from("whatsapp_connections")
    .select("waba_id,access_token_secret_id,status").eq("establishment_id", establishmentId).maybeSingle();
  if (connectionError) return reply({ error: "connection_lookup_failed" }, 500);
  if (!connection || connection.status !== "active") return reply({ error: "whatsapp_not_connected" }, 409);

  const { data: token } = await admin.rpc("whatsapp_read_secret", { p_secret_id: connection.access_token_secret_id });
  const templatesUrl = typeof token === "string" && token && /^\d{5,32}$/.test(String(connection.waba_id))
    ? `https://graph.facebook.com/${graphVersion}/${connection.waba_id}/message_templates`
    : "";

  if (body?.action === "create_template") {
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const language = body.language === "ar" || body.language === "en_US" ? body.language : "fr";
    if (!text || text.length > 1024 || text.includes("{{")) return reply({ error: "invalid_request_fields" }, 400);
    if (!templatesUrl) return reply({ error: "whatsapp_token_unavailable" }, 500);
    // Every campaign tells the customer how to stop receiving them.
    const footer = language === "ar" ? "أرسل STOP لإيقاف الرسائل" : language === "en_US" ? "Reply STOP to unsubscribe" : "Répondez STOP pour ne plus recevoir";
    const response = await fetch(templatesUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `kelyani_${Date.now()}`, language, category: "MARKETING", components: [{ type: "BODY", text }, { type: "FOOTER", text: footer }] }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!response?.ok) {
      const detail = await response?.json().catch(() => null) as { error?: { error_user_msg?: string; code?: number } } | null;
      return reply({ error: "meta_template_rejected", message: detail?.error?.error_user_msg ?? null, code: detail?.error?.code ?? null }, 502);
    }
    return reply({ success: true });
  }

  const { data: conversations, error: listError } = await admin.from("whatsapp_conversations")
    .select("id,customer_phone,customer_name").eq("establishment_id", establishmentId)
    .order("last_message_at", { ascending: false }).limit(500);
  if (listError) return reply({ error: "audience_lookup_failed" }, 500);

  const audience: { phone: string; name: string | null; lastInboundAt: string | null; optedOut: boolean }[] = [];
  // In batches so that a long list does not open hundreds of queries at once.
  for (let start = 0; start < (conversations?.length ?? 0); start += 20) {
    const batch = await Promise.all(conversations!.slice(start, start + 20).map(async (conversation) => {
      const { data: inbound, error } = await admin.from("whatsapp_messages")
        .select("body,created_at").eq("conversation_id", conversation.id).eq("direction", "inbound")
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return {
        phone: `+${String(conversation.customer_phone).replace(/^\+/, "")}`,
        name: conversation.customer_name as string | null,
        lastInboundAt: (inbound?.[0]?.created_at ?? null) as string | null,
        optedOut: (inbound ?? []).some((message) => isOptOut(message.body)),
      };
    })).catch(() => null);
    if (!batch) return reply({ error: "audience_lookup_failed" }, 500);
    audience.push(...batch);
  }

  // The imported client list: people already in a conversation are listed once.
  const byPhone = new Map(audience.map((contact) => [contact.phone, contact]));
  for (let from = 0; from < 5000; from += 1000) {
    const { data: imported, error } = await admin.from("campaign_contacts")
      .select("phone,full_name,opted_out_at").eq("establishment_id", establishmentId)
      .order("created_at", { ascending: false }).range(from, from + 999);
    if (error) return reply({ error: "audience_lookup_failed" }, 500);
    for (const row of imported ?? []) {
      const known = byPhone.get(row.phone);
      if (known) {
        known.name = row.full_name || known.name;
        known.optedOut ||= row.opted_out_at !== null;
      } else {
        const contact = { phone: row.phone as string, name: row.full_name as string | null, lastInboundAt: null, optedOut: row.opted_out_at !== null };
        byPhone.set(contact.phone, contact);
        audience.push(contact);
      }
    }
    if ((imported?.length ?? 0) < 1000) break;
  }

  let templates: { name: string; language: string; text: string }[] = [];
  let templatesError = false;
  if (templatesUrl) {
    try {
      const response = await fetch(`${templatesUrl}?fields=name,language,status,components&limit=100`, {
        headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) templatesError = true;
      else {
        const data = await response.json() as { data?: Template[] };
        templates = (data.data ?? [])
          .filter((template) => template.status === "APPROVED" && sendable(template))
          .map((template) => ({
            name: String(template.name),
            language: String(template.language),
            text: String(template.components?.find((part) => part.type === "BODY")?.text ?? template.name),
          }));
      }
    } catch { templatesError = true; }
  } else templatesError = true;

  return reply({ audience, templates, templatesError });
});
