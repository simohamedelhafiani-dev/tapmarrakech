import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { balancePatch, walletBalance } from "./balance.ts";
import { googleBannerUrl } from "../_shared/google-wallet-banner.ts";

// Pushes a customer's current balance to the Google Wallet passes they already saved.
// Only the scanner of the customer's business may call it; values are read from the database.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function b64url(value: Uint8Array | string) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function pemBytes(pem: string) {
  const raw = atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, ""));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function accessToken(email: string, privateKey: string) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({alg:"RS256",typ:"JWT"}))}.${b64url(JSON.stringify({
    iss: email, scope: "https://www.googleapis.com/auth/wallet_object.issuer",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }))}`;
  const key = await crypto.subtle.importKey("pkcs8", pemBytes(privateKey), {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:`${unsigned}.${b64url(sig)}`}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("Authentification Google Wallet impossible.");
  return String(data.access_token);
}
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

    const { data: customer } = await admin.from("loyalty_customers").select("establishment_id").eq("id", customerId).single();
    if (!customer) return reply({ success: false }, 404);
    const [{ data: program }, { data: designs }, { data: cardDesign }, { data: rewards }, { data: establishment }] = await Promise.all([
      admin.from("loyalty_settings").select("program_type,stamp_goal").eq("establishment_id", customer.establishment_id).maybeSingle(),
      admin.from("loyalty_wallet_design_catalog").select("design_key,design_config").eq("establishment_id", customer.establishment_id).not("google_class_id", "is", null),
      admin.from("loyalty_card_designs").select("template_id,design_config,published").eq("establishment_id", customer.establishment_id).maybeSingle(),
      admin.from("loyalty_rewards").select("points_required").eq("establishment_id", customer.establishment_id).eq("active", true).order("points_required").limit(1),
      admin.from("establishments").select("name").eq("id", customer.establishment_id).maybeSingle(),
    ]);
    if (!designs?.length) return reply({ success: true, updated: 0 });

    const account = JSON.parse(raw);
    const token = await accessToken(account.client_email, account.private_key);
    const results = await Promise.all(designs.map(async row => {
      const design = (row.design_config || {}) as Record<string, unknown>;
      const balance = walletBalance(design, program || {}, balances);
      // Outcome only: no tokens, names or customer identifiers.
      const log = (step: string, detail: Record<string, unknown> = {}) =>
        console.log("wallet-refresh", JSON.stringify({ design: row.design_key, step, ...detail }));
      if (!balance) { log("skipped-mode"); return false; }
      const suffix = String(row.design_key).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
      // Same identifier as in google-wallet-create-pass.
      const objectId = `${issuer}.kelyani_${String(customer.establishment_id).replace(/-/g, "")}_${customerId.replace(/-/g, "")}_${suffix}`;
      const endpoint = `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(objectId)}`;
      const current = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
      if (current.status === 404) { log("not-found"); return false; } // This customer never saved this design.
      if (!current.ok) {
        const detail = await current.json().catch(() => ({}));
        log("read-failed", { status: current.status, google: String(detail.error?.message || "").slice(0, 200) });
        throw new Error(`read ${current.status}`);
      }
      const object = await current.json();
      // Same banner as at creation, redrawn with the new balance.
      const published = cardDesign?.published ? cardDesign : null;
      const look = (published?.design_config || {}) as Record<string, unknown>;
      const banner = googleBannerUrl({
        supabaseUrl: url,
        templateId: String(published ? published.template_id ?? "" : "restaurant-elegant"),
        businessName: establishment?.name,
        mode: String(design.walletProgramType || program?.program_type || "POINTS").toUpperCase(),
        stamps: Number(balances.stamps_balance ?? 0),
        stampGoal: Number(design.walletStampGoal || program?.stamp_goal || 10),
        points: Number(balances.points_balance ?? 0),
        rewardPoints: Number(rewards?.[0]?.points_required ?? 0),
        stampStyle: look.stamp_style,
        photoUrls: [design.heroImageUrl, design.heroImageSourceUrl, look.background_image_url, look.wallpaperUrl],
      });
      const patch = balancePatch(design, balance, object.textModulesData || [], banner);
      if (!patch) { log("skipped-hidden-balance"); return false; }
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const saved = await response.json().catch(() => ({}));
      if (!response.ok) {
        log("update-failed", { status: response.status, google: String(saved.error?.message || "").slice(0, 200) });
        throw new Error(`update ${response.status}`);
      }
      log("updated", { sent: balance.text, stored: saved.loyaltyPoints?.balance?.string, hasUsers: saved.hasUsers });
      return true;
    }));
    return reply({ success: true, updated: results.filter(Boolean).length });
  } catch (error) {
    console.error("google-wallet-refresh-pass failed", error instanceof Error ? error.message : "unknown");
    return reply({ success: false }, 500);
  }
});
