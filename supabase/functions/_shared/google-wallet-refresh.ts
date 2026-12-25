// Writes a customer's current balance to the Google Wallet passes they saved.
import { balancePatch, walletBalance } from "../google-wallet-refresh-pass/balance.ts";
import { googleBannerUrl } from "./google-wallet-banner.ts";
import { cardQrUrl } from "./card-qr.ts";
import { googleLocations, walletSmart } from "./wallet-smart.ts";

type Balances = { points_balance?: number | null; stamps_balance?: number | null };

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
/** Returns the number of passes updated. */
export async function refreshGooglePasses(
  // deno-lint-ignore no-explicit-any
  admin: any, customerId: string, balances: Balances,
  config: { url: string; issuer: string; account: string }, notify: boolean,
): Promise<number> {
  const { url, issuer } = config;
  const { data: customer } = await admin.from("loyalty_customers").select("establishment_id,first_name,last_name,loyalty_number,referral_code").eq("id", customerId).single();
  if (!customer) return 0;
  const [{ data: program }, { data: designs }, { data: cardDesign }, { data: rewards }, { data: establishment }] = await Promise.all([
    admin.from("loyalty_settings").select("program_type,stamp_goal,stamp_reward_name").eq("establishment_id", customer.establishment_id).maybeSingle(),
    admin.from("loyalty_wallet_design_catalog").select("design_key,design_config").eq("establishment_id", customer.establishment_id).not("google_class_id", "is", null),
    admin.from("loyalty_card_designs").select("template_id,design_config,published").eq("establishment_id", customer.establishment_id).maybeSingle(),
    admin.from("loyalty_rewards").select("points_required").eq("establishment_id", customer.establishment_id).eq("active", true).order("points_required").limit(1),
    admin.from("establishments").select("name").eq("id", customer.establishment_id).maybeSingle(),
  ]);
  if (!designs?.length) return 0;
  // Undefined when unreadable: the pass then keeps the location it has.
  const merchantLocations = await walletSmart(admin, customerId).then(googleLocations).catch((error) => {
    console.error("wallet-refresh smart content unavailable", String(error?.message ?? error));
    return undefined;
  });

  const account = JSON.parse(config.account);
  const token = await accessToken(account.client_email, account.private_key);
  const results = await Promise.all(designs.map(async (row: { design_key: string; design_config: unknown }) => {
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
      cardConfig: look,
      photoUrls: [design.heroImageUrl, design.heroImageSourceUrl, look.background_image_url, look.wallpaperUrl],
    });
    // The reward and the customer's name may have changed too (same values as at creation).
    const reward = String(design.walletRewardLabel || program?.stamp_reward_name || "").slice(0, 80);
    const modules = (object.textModulesData || []).map((item: { id?: string }) =>
      item.id === "wallet-reward" && reward ? { ...item, body: reward } : item
    );
    const name = [customer.first_name, customer.last_name].filter(Boolean).join(" ").slice(0, 20);
    const update = balancePatch(design, balance, modules, banner);
    const patch = update && {
      ...update,
      ...(merchantLocations ? { merchantLocations } : {}),
      // Passes saved earlier get the referral QR.
      ...(object.barcode && customer.loyalty_number
        ? { barcode: { ...object.barcode, value: cardQrUrl("https://app.kelyani.com", customer.establishment_id, customer.referral_code, customer.loyalty_number) } }
        : {}),
      ...(name ? { accountName: name } : {}),
      ...(customer.loyalty_number ? { accountId: String(customer.loyalty_number).slice(0, 20) } : {}),
    };
    if (!patch) { log("skipped-hidden-balance"); return false; }
    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // Google shows at most three such notifications per pass and per day.
      body: JSON.stringify(notify ? { ...patch, notifyPreference: "NOTIFY_ON_UPDATE" } : patch),
    });
    const saved = await response.json().catch(() => ({}));
    if (!response.ok) {
      log("update-failed", { status: response.status, google: String(saved.error?.message || "").slice(0, 200) });
      throw new Error(`update ${response.status}`);
    }
    log("updated", { sent: balance.text, stored: saved.loyaltyPoints?.balance?.string, hasUsers: saved.hasUsers });
    return true;
  }));
  return results.filter(Boolean).length;
}

/** Customers of a business who saved a Google Wallet pass. */
export async function googlePassHolders(
  // deno-lint-ignore no-explicit-any
  admin: any, establishmentId: string, config: { issuer: string; account: string },
): Promise<string[]> {
  const { data: catalog } = await admin.from("loyalty_wallet_design_catalog")
    .select("google_class_id").eq("establishment_id", establishmentId).not("google_class_id", "is", null);
  if (!catalog?.length) return [];
  const account = JSON.parse(config.account);
  const token = await accessToken(account.client_email, account.private_key);
  const prefix = `${config.issuer}.kelyani_${establishmentId.replace(/-/g, "")}_`;
  const holders = new Set<string>();
  for (const classId of new Set<string>(catalog.map((row: { google_class_id: string }) => row.google_class_id))) {
    let page = "";
    do {
      const response = await fetch(
        `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject?classId=${encodeURIComponent(classId)}&maxResults=200${page ? `&token=${encodeURIComponent(page)}` : ""}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!response.ok) break;
      const data = await response.json().catch(() => ({}));
      for (const object of data.resources ?? []) {
        const key = String(object.id ?? "").startsWith(prefix) ? String(object.id).slice(prefix.length).split("_")[0] : "";
        if (/^[0-9a-f]{32}$/.test(key)) holders.add(key.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-"));
      }
      page = String(data.pagination?.nextPageToken ?? "");
    } while (page);
  }
  return [...holders];
}
