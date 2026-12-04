import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refreshGooglePasses } from "../_shared/google-wallet-refresh.ts";

// Pushes a customer's current balance to the Google Wallet passes they already saved.
// Only the scanner of the customer's business may call it; values are read from the database.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ success: false }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const issuer = (Deno.env.get("GOOGLE_WALLET_ISSUER_ID") || Deno.env.get("WALLET_ISSUER_ID") || "").trim();
    const raw = Deno.env.get("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON") || Deno.env.get("GOOGLE_WALLET_SERVICE_ACCOUNT") || Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") || "";
    if (!url || !serviceKey || !issuer || !raw) return reply({ success: false }, 503);

    const body = await request.json().catch(() => ({}));
    const scannerToken = String(body.scanner_token || "");
    const customerId = String(body.customer_id || "");
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

    // Raises for an unknown scanner; returns no row for another business's customer.
    const { data: status, error: statusError } = await admin.rpc("get_scanner_customer_status", {
      p_scanner_token: scannerToken, p_customer_id: customerId,
    });
    const balances = Array.isArray(status) ? status[0] : status;
    if (statusError || !balances) return reply({ success: false }, 403);

    const updated = await refreshGooglePasses(admin, customerId, balances, { url, issuer, account: raw }, false);
    return reply({ success: true, updated });
  } catch (error) {
    console.error("google-wallet-refresh-pass failed", error instanceof Error ? error.message : "unknown");
    return reply({ success: false }, 500);
  }
});
