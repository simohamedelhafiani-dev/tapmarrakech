import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { aiProviderReady, describeBooking, generateDecision, loadAgendaContext, loadAiSettings, loadDocuments, loadKnowledge, loadOrderContext, sendWhatsAppText } from "../_shared/whatsapp-ai-runtime.ts";
import { cleanDocumentName, MAX_AI_DOCUMENTS, normalizeDocumentText } from "../_shared/whatsapp-ai.ts";
import { formatRecap, priceOrder } from "../_shared/whatsapp-orders.ts";

// Settings, knowledge preview, reference documents (PDF/TXT text), test chat and
// draft dismissal for the WhatsApp AI assistant. Every action requires a user who can manage WhatsApp for the establishment.
const origin = Deno.env.get("KELYANI_APP_ORIGIN") ?? "";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// deno-lint-ignore no-explicit-any
async function listDocuments(admin: any, establishmentId: string) {
  const { data, error } = await admin.from("whatsapp_ai_documents").select("id,file_name,file_type,content,created_at")
    .eq("establishment_id", establishmentId).order("created_at");
  if (error) throw new Error("ai_documents_lookup_failed");
  // The page shows name, size and a short preview; the full text never leaves the server here.
  return (data ?? []).map((d: { id: string; file_name: string; file_type: string; content: string; created_at: string }) => ({
    id: d.id, fileName: d.file_name, fileType: d.file_type, chars: d.content.length, preview: d.content.slice(0, 200), createdAt: d.created_at,
  }));
}

// deno-lint-ignore no-explicit-any
async function listOrders(admin: any, establishmentId: string) {
  const { data, error } = await admin.from("whatsapp_orders")
    .select("id,customer_name,customer_phone,items,delivery_fee,total,fulfilment,address,note,status,created_at")
    .eq("establishment_id", establishmentId).order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error("ai_orders_lookup_failed");
  return data ?? [];
}

/** A delivery fee in MAD between 0 and 10 000, or null when nothing usable was sent. */
function feeFrom(value: unknown): number | null {
  const fee = typeof value === "number" ? value : NaN;
  return Number.isFinite(fee) && fee >= 0 && fee <= 10000 ? Math.round(fee * 100) / 100 : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    if (!origin || req.headers.get("origin") !== origin) return new Response("origin_not_allowed", { status: 403, headers: { "Vary": "Origin" } });
    return new Response("ok", { headers: cors });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!origin || req.headers.get("origin") !== origin) return json({ error: "origin_not_allowed" }, 403);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "server_configuration_missing" }, 500);

  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 200_000) return json({ error: "payload_too_large" }, 413);
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "invalid_json" }, 400);
    body = parsed;
  } catch { return json({ error: "invalid_json" }, 400); }

  const action = typeof body.action === "string" ? body.action : "";
  const establishmentId = typeof body.establishmentId === "string" ? body.establishmentId.trim() : "";
  if (!uuidPattern.test(establishmentId) || !["get", "save", "preview", "discard", "add_document", "delete_document", "list_orders", "set_order_status"].includes(action)) return json({ error: "invalid_request_fields" }, 400);

  const userClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: authorization } } });
  const { data: user, error: authError } = await userClient.auth.getUser();
  if (authError || !user.user) return json({ error: "unauthorized" }, 401);
  const { data: allowed, error: accessError } = await userClient.rpc("user_can_manage_whatsapp", { target_establishment_id: establishmentId });
  if (accessError || allowed !== true) return json({ error: "establishment_access_denied" }, 403);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  try {
    if (action === "get") {
      const [settings, knowledge, providerReady, connection, documents] = await Promise.all([
        loadAiSettings(admin, establishmentId),
        loadKnowledge(admin, establishmentId),
        aiProviderReady(admin),
        admin.from("whatsapp_connections").select("status,display_phone_number").eq("establishment_id", establishmentId).maybeSingle(),
        listDocuments(admin, establishmentId),
      ]);
      return json({
        settings,
        knowledge: knowledge.text,
        hasHours: knowledge.hasHours,
        menuItemCount: knowledge.itemCount,
        providerReady,
        whatsappConnected: connection.data?.status === "active",
        displayPhoneNumber: connection.data?.display_phone_number ?? null,
        documents,
      });
    }

    if (action === "add_document") {
      const fileName = cleanDocumentName(body.fileName);
      const fileType = body.fileType === "pdf" ? "pdf" : body.fileType === "txt" ? "txt" : "";
      const content = normalizeDocumentText(body.content).slice(0, 40_000);
      if (!fileName || !fileType) return json({ error: "invalid_request_fields" }, 400);
      if (!content) return json({ error: "document_empty" }, 400);
      const { count, error: countError } = await admin.from("whatsapp_ai_documents")
        .select("id", { count: "exact", head: true }).eq("establishment_id", establishmentId);
      if (countError) return json({ error: "ai_document_save_failed" }, 500);
      if ((count ?? 0) >= MAX_AI_DOCUMENTS) return json({ error: "document_limit_reached" }, 400);
      const { error } = await admin.from("whatsapp_ai_documents").insert({
        establishment_id: establishmentId, file_name: fileName, file_type: fileType, content, uploaded_by: user.user.id,
      });
      if (error) return json({ error: "ai_document_save_failed" }, 500);
      return json({ success: true, documents: await listDocuments(admin, establishmentId) });
    }

    if (action === "delete_document") {
      const documentId = typeof body.documentId === "string" ? body.documentId.trim() : "";
      if (!uuidPattern.test(documentId)) return json({ error: "invalid_request_fields" }, 400);
      const { error } = await admin.from("whatsapp_ai_documents").delete().eq("id", documentId).eq("establishment_id", establishmentId);
      if (error) return json({ error: "ai_document_delete_failed" }, 500);
      return json({ success: true, documents: await listDocuments(admin, establishmentId) });
    }

    if (action === "save") {
      const enabled = body.enabled === true;
      const mode = body.mode === "auto" ? "auto" : "draft";
      const notes = typeof body.customNotes === "string" ? body.customNotes.slice(0, 6000) : "";
      const modules = {
        booking_enabled: body.bookingEnabled !== false,
        orders_enabled: body.ordersEnabled === true,
        order_pickup: body.orderPickup !== false,
        order_delivery: body.orderDelivery === true,
        delivery_fee: feeFrom(body.deliveryFee) ?? 0,
      };
      const { error } = await admin.from("whatsapp_ai_settings").upsert({
        establishment_id: establishmentId,
        enabled,
        mode,
        custom_notes: notes,
        ...modules,
        updated_by: user.user.id,
        updated_at: new Date().toISOString(),
      }, { onConflict: "establishment_id" });
      if (error) return json({ error: "ai_settings_save_failed" }, 500);
      return json({ success: true, settings: { enabled, mode, custom_notes: notes, ...modules } });
    }

    if (action === "list_orders") return json({ success: true, orders: await listOrders(admin, establishmentId) });

    if (action === "set_order_status") {
      const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
      const status = String(body.status ?? "");
      if (!uuidPattern.test(orderId) || !["accepted", "rejected", "done"].includes(status)) return json({ error: "invalid_request_fields" }, 400);
      // Only the first answer to an order counts, so the customer is told once.
      const { data: order, error } = await admin.from("whatsapp_orders").update({ status, updated_at: new Date().toISOString() })
        .eq("id", orderId).eq("establishment_id", establishmentId).eq("status", status === "done" ? "accepted" : "new")
        .select("conversation_id,customer_phone").maybeSingle();
      if (error) return json({ error: "ai_order_update_failed" }, 500);
      let notified: boolean | null = null;
      if (order && status !== "done" && order.conversation_id && order.customer_phone) {
        const { data: connection } = await admin.from("whatsapp_connections")
          .select("id,establishment_id,phone_number_id,access_token_secret_id,token_expires_at,status")
          .eq("establishment_id", establishmentId).eq("status", "active").limit(1).maybeSingle();
        try {
          if (!connection) throw new Error("whatsapp_not_connected");
          const result = await sendWhatsAppText(admin, connection, order.conversation_id, order.customer_phone,
            status === "accepted" ? "Votre commande est acceptée ✅ Merci !" : "Désolé, nous ne pouvons pas prendre votre commande pour le moment. L'équipe reste à votre disposition.",
            orderId, { order_id: orderId });
          notified = result.sent === true;
        } catch (sendError) {
          console.error("order notification failed", sendError instanceof Error ? sendError.message : sendError);
          notified = false;
        }
      }
      return json({ success: true, notified, orders: await listOrders(admin, establishmentId) });
    }

    if (action === "preview") {
      const question = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";
      if (!question) return json({ error: "invalid_request_fields" }, 400);
      // Unsaved notes from the form can be tested before saving.
      const notes = typeof body.customNotes === "string" ? body.customNotes.slice(0, 6000) : (await loadAiSettings(admin, establishmentId)).custom_notes;
      const [knowledge, documents] = await Promise.all([loadKnowledge(admin, establishmentId), loadDocuments(admin, establishmentId)]);
      const name = knowledge.text.split("\n")[0].replace(/^#\s*/, "");
      // Free slots are only shown to the AI test chat for users who manage this agenda
      // (never to platform admins). The preview never creates an appointment.
      const { data: canAgenda } = await userClient.rpc("can_manage_agenda", { target_establishment_id: establishmentId });
      const saved = await loadAiSettings(admin, establishmentId);
      // Module switches from the form can be tested before saving.
      const trial = {
        ...saved,
        booking_enabled: typeof body.bookingEnabled === "boolean" ? body.bookingEnabled : saved.booking_enabled,
        orders_enabled: typeof body.ordersEnabled === "boolean" ? body.ordersEnabled : saved.orders_enabled,
        order_pickup: typeof body.orderPickup === "boolean" ? body.orderPickup : saved.order_pickup,
        order_delivery: typeof body.orderDelivery === "boolean" ? body.orderDelivery : saved.order_delivery,
        delivery_fee: feeFrom(body.deliveryFee) ?? saved.delivery_fee,
      };
      const orders = await loadOrderContext(admin, establishmentId, trial);
      const agenda = canAgenda === true && trial.booking_enabled ? await loadAgendaContext(admin, establishmentId, null).catch(() => null) : null;
      const decision = await generateDecision(admin, name, knowledge.text, notes, [{ direction: "inbound", body: question }], agenda, documents, orders);
      const priced = orders && decision.order ? priceOrder(orders, decision.order) : null;
      return json({
        reply: priced && decision.order ? `${decision.reply}\n\n${formatRecap(priced)}` : decision.reply,
        handoff: decision.handoff,
        reason: decision.reason,
        agendaConnected: Boolean(agenda),
        booking: agenda && decision.booking ? describeBooking(agenda, decision.booking) : null,
      });
    }

    // discard
    const draftId = typeof body.draftId === "string" ? body.draftId.trim() : "";
    if (!uuidPattern.test(draftId)) return json({ error: "invalid_request_fields" }, 400);
    const { error } = await admin.from("whatsapp_ai_drafts").update({ status: "discarded", updated_at: new Date().toISOString() })
      .eq("id", draftId).eq("establishment_id", establishmentId).eq("status", "pending");
    if (error) return json({ error: "ai_draft_update_failed" }, 500);
    return json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ai_assistant_failed";
    console.error("whatsapp-ai-assistant failed", message);
    const known = ["ai_provider_not_configured", "establishment_lookup_failed", "ai_settings_lookup_failed"];
    return json({ error: known.includes(message) ? message : message.startsWith("ai_provider_error") ? "ai_provider_error" : "ai_assistant_failed" }, 500);
  }
});
