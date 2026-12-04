import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { drawBanner, type Photo } from "./banner.ts";
import { buildPass } from "./pass.ts";
import { buildPkpass } from "./pkpass.ts";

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

/**
 * Icons and certificates served by the app itself (public/apple-wallet). All public material:
 * both certificates travel inside every signed pass. The pass certificate expires on 2028-01-03.
 */
async function appAsset(appBaseUrl: string, name: string): Promise<Uint8Array> {
  const response = await fetch(`${appBaseUrl}/apple-wallet/${name}`, { signal: AbortSignal.timeout(5000) });
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A missing file would be answered by the app's HTML page.
  if (!response.ok || bytes[0] === 0x3c) throw new Error(`asset unavailable: ${name}`);
  return bytes;
}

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

/** The business photo (a JPEG from our own storage). Without it the banner keeps the card art. */
async function jpegPhoto(url: unknown, supabaseUrl: string): Promise<Photo | null> {
  if (typeof url !== "string" || !url.startsWith(`${supabaseUrl}/storage/v1/object/public/`)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > 1_500_000) return null;
    const { default: jpeg } = await import("https://esm.sh/jpeg-js@0.4.4");
    return jpeg.decode(bytes, { useTArray: true, maxResolutionInMP: 6, maxMemoryUsageInMB: 128 });
  } catch (error) {
    console.error("apple-wallet photo skipped", error instanceof Error ? error.message : "unknown error");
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
    const [cardResult, programResult, designResult, tierResult, rewardsResult] = await Promise.all([
      client.rpc("get_public_loyalty_card", args),
      client.rpc("get_public_loyalty_program_context", args),
      client.rpc("get_public_loyalty_card_builder_config", args),
      client.rpc("get_public_loyalty_customer_tier", args),
      client.rpc("get_public_loyalty_rewards", args),
    ]);
    const card = cardResult.data?.[0];
    if (cardResult.error || !card) return json({ success: false, error: "Carte de fidélité introuvable" }, 404);

    const design = (designResult.data?.[0]?.design_config ?? {}) as Record<string, unknown>;
    // The app (and its public/apple-wallet files) is on app.kelyani.com; www is the marketing site.
    const appBaseUrl = "https://app.kelyani.com";
    const { passJson, palette, banner } = buildPass({
      card,
      program: programResult.data?.[0] ?? {},
      design,
      templateId: String(designResult.data?.[0]?.template_id ?? ""),
      rewardPoints: Number(rewardsResult.data?.[0]?.points_required ?? 0),
      tierName: String(tierResult.data?.[0]?.tier_name ?? ""),
      cardUrl: `${appBaseUrl}/loyalty/${encodeURIComponent(token)}`,
    });

    const [icon1, icon2, icon3, signer, intermediate] = await Promise.all(
      ["icon.png", "icon@2x.png", "icon@3x.png", "pass-certificate.pem", "wwdr-g4.pem"]
        .map((name) => appAsset(appBaseUrl, name)),
    );
    const files: Record<string, Uint8Array> = {
      "pass.json": new TextEncoder().encode(JSON.stringify(passJson)),
      "icon.png": icon1,
      "icon@2x.png": icon2,
      "icon@3x.png": icon3,
    };
    const wallet = (design.wallet_design ?? {}) as Record<string, unknown>;
    const photo = await jpegPhoto(wallet.appleHeroImageUrl || design.background_image_url || design.wallpaperUrl, supabaseUrl);
    files["strip@2x.png"] = await drawBanner(palette, banner, 2, photo);
    files["strip@3x.png"] = await drawBanner(palette, banner, 3, photo);
    const logo = await pngLogo(wallet.logoUrl || design.logo_url, supabaseUrl);
    if (logo) files["logo@2x.png"] = logo;

    const pkpass = await buildPkpass(files, {
      signer: new TextDecoder().decode(signer),
      intermediate: new TextDecoder().decode(intermediate),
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
