import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { answerNow } from "../_shared/background.ts";
import { sendPushes } from "../apple-wallet-create-pass/apns.ts";
import { googlePassHolders, refreshGooglePasses } from "../_shared/google-wallet-refresh.ts";

// Called by the database when something shown on a card changes: updates the Apple and Google
// Wallet cards of one customer, or of every customer of a business. It only sends what the database holds.
const APNS_HOST = "api.push.apple.com";
// Same value as in apple-wallet-create-pass/pass.ts (not imported: it would pull in the pass drawing code).
const PASS_TYPE_ID = "pass.com.kelyani.loyalty";

// The stored key can be one line with "\\n" or without its PEM lines (the pass signing accepts
// both); the TLS connection to Apple needs a well-formed PEM.
function keyPem(raw: string): string {
  const base64 = raw.replace(/\\n/g, "").replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  return `-----BEGIN PRIVATE KEY-----\n${(base64.match(/.{1,64}/g) ?? []).join("\n")}\n-----END PRIVATE KEY-----\n`;
}

// deno-lint-ignore no-explicit-any
async function pushApple(admin: any, customerIds: string[] | { establishment: string }): Promise<number> {
  const privateKey = Deno.env.get("APPLE_PASS_PRIVATE_KEY");
  if (!privateKey) return 0;
  const query = admin.from("apple_wallet_registrations");
  const { data: rows, error } = Array.isArray(customerIds)
    ? await query.select("push_token").in("customer_id", customerIds)
    : await query.select("push_token,loyalty_customers!inner(establishment_id)")
      .eq("loyalty_customers.establishment_id", customerIds.establishment);
  if (error) throw new Error(error.message);
  const tokens = [...new Set<string>((rows ?? []).map((row: { push_token: string }) => row.push_token))];
  if (!tokens.length) return 0;
  const certificate = await fetch("https://app.kelyani.com/apple-wallet/pass-certificate.pem", { signal: AbortSignal.timeout(5000) });
  const cert = await certificate.text();
  if (!certificate.ok || !cert.includes("BEGIN CERTIFICATE")) throw new Error("pass certificate unavailable");

  let sent = 0;
  const errors: string[] = [];
  // Apple allows many pushes per connection; keep each one short.
  for (let from = 0; from < tokens.length; from += 100) {
    const conn = await Deno.connectTls({ hostname: APNS_HOST, port: 443, alpnProtocols: ["h2"], cert, key: keyPem(privateKey) });
    const timer = setTimeout(() => conn.close(), 8000);
    try {
      const results = await sendPushes(conn, APNS_HOST, PASS_TYPE_ID, tokens.slice(from, from + 100));
      sent += results.filter((r) => r.ok).length;
      errors.push(...results.filter((r) => !r.ok).map((r) => r.reason));
      const gone = results.filter((r) => r.gone).map((r) => r.token);
      if (gone.length) await admin.from("apple_wallet_registrations").delete().in("push_token", gone);
    } finally {
      clearTimeout(timer);
      try { conn.close(); } catch { /* already closed by the timer */ }
    }
  }
  // Outcome only: no tokens or customer identifiers.
  console.log("wallet-sync apple", JSON.stringify({ sent, errors: errors.slice(0, 5) }));
  return sent;
}

// deno-lint-ignore no-explicit-any
async function patchGoogle(admin: any, ids: string[], config: { url: string; issuer: string; account: string }, notify: boolean) {
  let updated = 0;
  for (let from = 0; from < ids.length; from += 5) {
    const results = await Promise.allSettled(ids.slice(from, from + 5).map(async (id) => {
      const { data } = await admin.from("loyalty_customers").select("points_balance,stamps_balance").eq("id", id).maybeSingle();
      return data ? await refreshGooglePasses(admin, id, data, config, notify) : 0;
    }));
    for (const result of results) {
      if (result.status === "fulfilled") updated += result.value;
      else console.error("wallet-sync google failed", String(result.reason?.message ?? result.reason));
    }
  }
  return updated;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !serviceKey) return new Response(null, { status: 503 });
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: secret } = await admin.from("wallet_internal_secrets").select("value").eq("name", "sync").single();
  if (!secret?.value || request.headers.get("x-wallet-secret") !== secret.value) return new Response(null, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const customerId = uuid.test(String(body.customer_id)) ? String(body.customer_id) : "";
  const establishmentId = uuid.test(String(body.establishment_id)) ? String(body.establishment_id) : "";
  if (!customerId && !establishmentId) return new Response(null, { status: 400 });

  return answerNow("wallet-sync", async () => {
    const issuer = (Deno.env.get("GOOGLE_WALLET_ISSUER_ID") || Deno.env.get("WALLET_ISSUER_ID") || "").trim();
    const account = Deno.env.get("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON") || Deno.env.get("GOOGLE_WALLET_SERVICE_ACCOUNT") || Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") || "";
    const config = { url, issuer, account };
    // One Wallet failing must not stop the other.
    const [apple, google] = await Promise.allSettled([
      pushApple(admin, customerId ? [customerId] : { establishment: establishmentId }),
      // A phone notification only for one customer's own change, not for a design change.
      // A new message is already delivered to Google by its sender: only Apple needs the new pass.
      issuer && account && body.apple_only !== true
        ? (customerId ? Promise.resolve([customerId]) : googlePassHolders(admin, establishmentId, config))
          .then((ids) => patchGoogle(admin, ids, config, Boolean(customerId)))
        : Promise.resolve(0),
    ]);
    for (const [name, result] of [["apple", apple], ["google", google]] as const) {
      if (result.status === "rejected") console.error(`wallet-sync ${name} failed`, String(result.reason?.message ?? result.reason));
    }
    return new Response(JSON.stringify({
      apple: apple.status === "fulfilled" ? apple.value : null,
      google: google.status === "fulfilled" ? google.value : null,
    }), { headers: { "Content-Type": "application/json" } });
  });
});
