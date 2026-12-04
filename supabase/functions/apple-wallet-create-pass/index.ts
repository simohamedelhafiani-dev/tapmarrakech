import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ICON_1X, ICON_2X, ICON_3X, PASS_CERT_PEM, WWDR_CERT_PEM } from "./assets.ts";
import { buildPassJson } from "./pass.ts";
import { base64ToBytes, buildPkpass } from "./pkpass.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/** The establishment logo, only if it is a small PNG from our own storage (Wallet rejects other formats). */
async function pngLogo(url: unknown, supabaseUrl: string): Promise<Uint8Array | null> {
  if (typeof url !== "string" || !url.startsWith(`${supabaseUrl}/storage/v1/object/public/`)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    return isPng && bytes.length <= 400_000 ? bytes : null;
  } catch {
    return null;
  }
}

// GET so that Safari receives the file directly and opens the "Add to Wallet" sheet.
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "GET") return json({ success: false, error: "Méthode non autorisée" }, 405);

  try {
    const params = new URL(request.url).searchParams;
    const privateKey = Deno.env.get("APPLE_PASS_PRIVATE_KEY") || "";
    // Lets the card page show the button only once the signing key is configured.
    if (params.get("check") === "1") return json({ ready: Boolean(privateKey) });

    const token = params.get("token") || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
      return json({ success: false, error: "Lien de carte invalide" }, 400);
    }
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey || !privateKey) {
      return json({ success: false, error: "Apple Wallet n'est pas encore configuré." }, 503);
    }

    const client = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const args = { p_access_token: token };
    const [cardResult, programResult, designResult, tierResult] = await Promise.all([
      client.rpc("get_public_loyalty_card", args),
      client.rpc("get_public_loyalty_program_context", args),
      client.rpc("get_public_loyalty_card_builder_config", args),
      client.rpc("get_public_loyalty_customer_tier", args),
    ]);
    const card = cardResult.data?.[0];
    if (cardResult.error || !card) return json({ success: false, error: "Carte de fidélité introuvable" }, 404);

    const design = (designResult.data?.[0]?.design_config ?? {}) as Record<string, unknown>;
    const appBaseUrl = (Deno.env.get("APP_BASE_URL") || "https://www.kelyani.com").replace(/\/+$/, "");
    const passJson = buildPassJson({
      card,
      program: programResult.data?.[0] ?? {},
      design,
      tierName: String(tierResult.data?.[0]?.tier_name ?? ""),
      cardUrl: `${appBaseUrl}/loyalty/${encodeURIComponent(token)}`,
    });

    const files: Record<string, Uint8Array> = {
      "pass.json": new TextEncoder().encode(JSON.stringify(passJson)),
      "icon.png": base64ToBytes(ICON_1X),
      "icon@2x.png": base64ToBytes(ICON_2X),
      "icon@3x.png": base64ToBytes(ICON_3X),
    };
    const wallet = (design.wallet_design ?? {}) as Record<string, unknown>;
    const logo = await pngLogo(wallet.logoUrl || design.logo_url, supabaseUrl);
    if (logo) files["logo@2x.png"] = logo;

    const pkpass = await buildPkpass(files, {
      signer: PASS_CERT_PEM,
      intermediate: WWDR_CERT_PEM,
      privateKey,
    });
    return new Response(pkpass as BodyInit, {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/vnd.apple.pkpass",
        "Content-Disposition": 'attachment; filename="kelyani.pkpass"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("apple-wallet-create-pass failed", error instanceof Error ? error.message : "unknown error");
    return json({ success: false, error: "Impossible de préparer la carte Apple Wallet pour le moment" }, 500);
  }
});
