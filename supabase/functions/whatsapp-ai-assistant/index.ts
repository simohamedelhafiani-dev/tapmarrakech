import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { aiProviderReady, describeBooking, generateDecision, loadAgendaContext, loadAiSettings, loadDocuments, loadKnowledge } from "../_shared/whatsapp-ai-runtime.ts";
import { cleanDocumentName, MAX_AI_DOCUMENTS, normalizeDocumentText } from "../_shared/whatsapp-ai.ts";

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
  if (!uuidPattern.test(establishmentId) || !["get", "save", "preview", "discard", "add_document", "delete_document"].includes(action)) return json({ error: "invalid_request_fields" }, 400);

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
      const { error } = await admin.from("whatsapp_ai_settings").upsert({
        establishment_id: establishmentId,
        enabled,
        mode,
        custom_notes: notes,
        updated_by: user.user.id,
        updated_at: new Date().toISOString(),
      }, { onConflict: "establishment_id" });
      if (error) return json({ error: "ai_settings_save_failed" }, 500);
      return json({ success: true, settings: { enabled, mode, custom_notes: notes } });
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
      const agenda = canAgenda === true ? await loadAgendaContext(admin, establishmentId, null).catch(() => null) : null;
      const decision = await generateDecision(admin, name, knowledge.text, notes, [{ direction: "inbound", body: question }], agenda, documents);
      return json({
        reply: decision.reply,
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
