import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const origin = Deno.env.get("KELYANI_APP_ORIGIN") ?? "";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store", "Pragma": "no-cache" },
});
const idPattern = /^[0-9]{5,32}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

async function graphGet(url: URL, token: string) {
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  const parsed = await response.json().catch(() => ({}));
  const data = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {};
  return { response, data };
}

async function graphPost(url: URL, token: string) {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  const parsed = await response.json().catch(() => ({}));
  const data = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {};
  return { response, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    if (!origin || req.headers.get("origin") !== origin) return new Response("origin_not_allowed", { status: 403, headers: { "Vary": "Origin" } });
    return new Response("ok", { headers: cors });
  }
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!origin || req.headers.get("origin") !== origin) return reply({ error: "origin_not_allowed" }, 403);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const appId = Deno.env.get("META_APP_ID");
  const appSecret = Deno.env.get("META_APP_SECRET");
  const graphVersion = Deno.env.get("META_GRAPH_API_VERSION");
  if (!supabaseUrl || !anonKey || !serviceKey || !appId || !appSecret || !graphVersion) {
    return reply({ error: "server_configuration_missing" }, 500);
  }
  // Keep the configured Graph API version in a strict path-safe format.
  if (!/^v[0-9]{2,3}\.[0-9]+$/.test(graphVersion)) {
    return reply({ error: "server_configuration_invalid" }, 500);
  }

  let body: { code?: string; establishmentId?: string; wabaId?: string; phoneNumberId?: string | null; state?: string };
  const rawBody = await req.text();
  if (new TextEncoder().encode(rawBody).byteLength > 32_000) return reply({ error: "payload_too_large" }, 413);
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply({ error: "invalid_json" }, 400);
    body = parsed;
  } catch { return reply({ error: "invalid_json" }, 400); }
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const establishmentId = typeof body.establishmentId === "string" ? body.establishmentId.trim() : "";
  const wabaId = typeof body.wabaId === "string" ? body.wabaId.trim() : "";
  const phoneNumberId = typeof body.phoneNumberId === "string" ? body.phoneNumberId.trim() : null;
  const state = typeof body.state === "string" ? body.state.trim() : "";
  if (!code || !establishmentId || !wabaId || !state) {
    return reply({ error: "code_establishment_waba_and_state_required" }, 400);
  }
  // Reject oversized OAuth codes and control characters before forwarding them to Meta.
  if (code.length > 2_048 || [...code].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    return reply({ error: "invalid_oauth_code" }, 400);
  }
  if (!/^[a-f0-9]{64}$/.test(state)) return reply({ error: "invalid_oauth_state" }, 400);
  if (!uuidPattern.test(establishmentId) || !idPattern.test(wabaId) || (phoneNumberId !== null && !idPattern.test(phoneNumberId))) {
    return reply({ error: "invalid_identifiers" }, 400);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return reply({ error: "unauthorized" }, 401);
  const { data: canManageWhatsApp, error: accessError } = await userClient.rpc("user_can_manage_whatsapp", {
    target_establishment_id: establishmentId,
  });
  if (accessError || canManageWhatsApp !== true) return reply({ error: "establishment_access_denied" }, 403);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  // Consume the nonce atomically: only a matching, unexpired, unused row for
  // this user and establishment can be updated. Concurrent reuse loses the race.
  const stateHash = await sha256(state);
  const { data: consumedState, error: stateError } = await admin.from("whatsapp_oauth_states")
    .update({ consumed_at: new Date().toISOString() })
    .eq("nonce_hash", stateHash)
    .eq("user_id", userData.user.id)
    .eq("establishment_id", establishmentId)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (stateError) return reply({ error: "oauth_state_validation_failed" }, 500);
  if (!consumedState) return reply({ error: "oauth_state_invalid_expired_or_used" }, 403);

  const { data: establishment, error: establishmentError } = await admin.from("establishments")
    .select("id").eq("id", establishmentId).maybeSingle();
  if (establishmentError || !establishment) return reply({ error: "establishment_not_found" }, 404);

  // Exchange the short-lived Embedded Signup authorization code server-side only.
  const exchangeUrl = new URL(`https://graph.facebook.com/${graphVersion}/oauth/access_token`);
  exchangeUrl.search = new URLSearchParams({ client_id: appId, client_secret: appSecret, code }).toString();
  let exchange: Response;
  let tokenData: Record<string, unknown>;
  try {
    exchange = await fetch(exchangeUrl, { method: "GET", redirect: "error", signal: AbortSignal.timeout(15_000) });
    const parsed = await exchange.json().catch(() => ({}));
    tokenData = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return reply({ error: "meta_code_exchange_unavailable" }, 502);
  }
  const accessToken = typeof tokenData.access_token === "string" ? tokenData.access_token.trim() : "";
  const rawExpiresIn = tokenData.expires_in;
  const expiresInSeconds = typeof rawExpiresIn === "number" && Number.isSafeInteger(rawExpiresIn) && rawExpiresIn > 0
    ? rawExpiresIn
    : typeof rawExpiresIn === "string" && /^\d{1,10}$/.test(rawExpiresIn) && Number.isSafeInteger(Number(rawExpiresIn)) && Number(rawExpiresIn) > 0
    ? Number(rawExpiresIn)
    : null;
  const tokenExpiresAt = expiresInSeconds === null
    ? null
    : new Date(Date.now() + expiresInSeconds * 1000).toISOString();
  // Reject malformed or unexpectedly large token payloads before using/storing them.
  if (!exchange.ok || accessToken.length < 20 || accessToken.length > 4_096) {
    return reply({ error: "meta_code_exchange_failed" }, 400);
  }

  // Verify the WABA exists and is readable by the newly exchanged token.
  const wabaUrl = new URL(`https://graph.facebook.com/${graphVersion}/${wabaId}`);
  wabaUrl.searchParams.set("fields", "id,name,timezone_id");
  let wabaCheck: Awaited<ReturnType<typeof graphGet>>;
  try {
    wabaCheck = await graphGet(wabaUrl, accessToken);
  } catch {
    return reply({ error: "meta_waba_verification_unavailable" }, 502);
  }
  if (!wabaCheck.response.ok || String(wabaCheck.data.id ?? "") !== wabaId) {
    return reply({ error: "meta_waba_verification_failed" }, 403);
  }

  // Verify the submitted Phone Number ID is actually attached to that WABA.
  let phoneData: Record<string, unknown> | null = null;
  const fallbackPhoneCandidates: Record<string, unknown>[] = [];
  let nextUrl: URL | null = new URL(`https://graph.facebook.com/${graphVersion}/${wabaId}/phone_numbers`);
  nextUrl.searchParams.set("fields", "id,display_phone_number,verified_name,status,platform_type,is_on_biz_app");
  nextUrl.searchParams.set("limit", "100");
  for (let page = 0; page < 5 && nextUrl; page += 1) {
    let pageResult: Awaited<ReturnType<typeof graphGet>>;
    try {
      pageResult = await graphGet(nextUrl, accessToken);
    } catch {
      return reply({ error: "meta_phone_numbers_verification_unavailable" }, 502);
    }
    if (!pageResult.response.ok) return reply({ error: "meta_phone_numbers_verification_failed" }, 403);
    const items = Array.isArray(pageResult.data.data) ? pageResult.data.data : [];
    if (phoneNumberId) {
      phoneData = items.find((item: { id?: string }) => String(item?.id ?? "") === phoneNumberId) ?? phoneData;
    } else {
      fallbackPhoneCandidates.push(...items.filter((item: { id?: string }) => typeof item?.id === "string" && idPattern.test(item.id)));
    }
    const paging = pageResult.data.paging;
    const pagingNext = paging && typeof paging === "object" && !Array.isArray(paging)
      ? (paging as Record<string, unknown>).next
      : undefined;
    if (typeof pagingNext === "string") {
      try {
        const candidate = new URL(pagingNext);
        // Never forward the OAuth access token to a URL outside Meta Graph.
        if (candidate.protocol !== "https:" || candidate.hostname !== "graph.facebook.com" || candidate.username || candidate.password) {
          return reply({ error: "meta_pagination_url_invalid" }, 502);
        }
        // Pagination URLs may contain provider credentials. Strip them before the
        // request; the token is supplied exclusively in the Authorization header.
        candidate.searchParams.delete("access_token");
        nextUrl = candidate;
      } catch {
        return reply({ error: "meta_pagination_url_invalid" }, 502);
      }
    } else nextUrl = null;
  }
  if (!phoneNumberId && !nextUrl) {
    if (fallbackPhoneCandidates.length === 1) phoneData = fallbackPhoneCandidates[0];
    else if (fallbackPhoneCandidates.length > 1) return reply({ error: "coexistence_multiple_phone_numbers_require_selection" }, 409);
  }
  if (!phoneData && nextUrl) return reply({ error: "meta_phone_numbers_verification_incomplete" }, 502);
  if (!phoneData) return reply({ error: phoneNumberId ? "phone_number_not_attached_to_waba" : "coexistence_phone_number_not_found" }, 403);

  // Meta requires the application to subscribe to each customer WABA for
  // message and status webhooks; a configured app-level callback alone is not
  // sufficient to receive that WABA's events.
  const subscribeUrl = new URL(`https://graph.facebook.com/${graphVersion}/${wabaId}/subscribed_apps`);
  let subscription: Awaited<ReturnType<typeof graphPost>>;
  try {
    subscription = await graphPost(subscribeUrl, accessToken);
  } catch {
    return reply({ error: "meta_webhook_subscription_unavailable" }, 502);
  }
  if (!subscription.response.ok || subscription.data.success !== true) {
    return reply({ error: "meta_webhook_subscription_failed" }, 502);
  }

  // Numbers created through the classic Embedded Signup flow stay PENDING (not
  // reachable on WhatsApp) until the partner registers them on Cloud API.
  // Coexistence numbers are already live in the WhatsApp Business app and must
  // not be re-registered. The two-step verification PIN goes to Vault only.
  const needsRegistration = phoneData.is_on_biz_app !== true && String(phoneData.platform_type ?? "") !== "CLOUD_API";
  if (needsRegistration) {
    const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const { data: pinSecretId, error: pinVaultError } = await admin.rpc("whatsapp_store_secret", {
      // whatsapp_store_secret rejects values shorter than 20 characters, so the
      // 6-digit PIN is stored inside a small labelled record.
      p_secret: JSON.stringify({ kind: "whatsapp_two_step_pin", phone_number_id: String(phoneData.id), pin }),
      p_name: `whatsapp-2fa-pin-${establishmentId}-${Date.now()}`,
    });
    if (pinVaultError || !pinSecretId) return reply({ error: "secure_token_storage_failed" }, 500);
    let registration: Response;
    try {
      registration = await fetch(new URL(`https://graph.facebook.com/${graphVersion}/${String(phoneData.id)}/register`), {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", pin }),
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      return reply({ error: "meta_phone_registration_unavailable" }, 502);
    }
    if (!registration.ok) return reply({ error: "meta_phone_registration_failed" }, 502);
  }

  // Never store provider access tokens in the connection table. Save to Supabase Vault
  // through the service-role-only wrapper, then keep only the Vault secret UUID.
  const { data: secretId, error: vaultError } = await admin.rpc("whatsapp_store_secret", {
    p_secret: accessToken,
    p_name: `whatsapp-access-${establishmentId}-${Date.now()}`,
  });
  if (vaultError || !secretId) return reply({ error: "secure_token_storage_failed" }, 500);

  const { error: saveError } = await admin.from("whatsapp_connections").upsert({
    establishment_id: establishmentId,
    connected_by: userData.user.id,
    waba_id: wabaId,
    phone_number_id: String(phoneData.id),
    display_phone_number: phoneData.display_phone_number ?? null,
    business_name: phoneData.verified_name ?? wabaCheck.data.name ?? null,
    access_token_secret_id: secretId,
    token_expires_at: tokenExpiresAt,
    status: "active",
    auto_reply_enabled: false,
    updated_at: new Date().toISOString(),
  }, { onConflict: "establishment_id" });
  if (saveError) {
    // The Vault entry is intentionally not exposed or deleted here; cleanup must be
    // performed using a Vault-aware administrative routine after safe confirmation.
    return reply({ error: "connection_save_failed" }, 500);
  }

  return reply({
    success: true,
    status: "active",
    verified: { waba: true, phone_number: true },
    phoneNumber: phoneData.display_phone_number ?? null,
    businessName: phoneData.verified_name ?? wabaCheck.data.name ?? null,
    message: "WhatsApp Business account and phone number verified and securely connected.",
  });
});
