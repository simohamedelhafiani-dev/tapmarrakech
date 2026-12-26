import { cardQrUrl } from "../_shared/card-qr.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { drawBanner } from "./banner.ts";
import { firstPhoto } from "./photo.ts";
import { canDraw, loadFonts } from "./text.ts";
import { findLogo, iconFiles, logoFiles } from "./logo.ts";
import { buildPass, PASS_TYPE_ID } from "./pass.ts";
import { passAuthToken, walletStore } from "./store.ts";
import { walletWebService } from "./webservice.ts";
import { applePassSmart, walletSmart } from "../_shared/wallet-smart.ts";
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

/** The signed pass of one customer card, or null when the card does not exist. */
async function createPass(
  token: string, supabaseUrl: string, anonKey: string, privateKey: string,
  // deno-lint-ignore no-explicit-any
  admin: any,
): Promise<Uint8Array | null> {
  const client = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const args = { p_access_token: token };
  const [cardResult, programResult, designResult, tierResult, rewardsResult] = await Promise.all([
    client.rpc("get_public_loyalty_card", args),
    client.rpc("get_public_loyalty_program_context", args),
    client.rpc("get_public_loyalty_card_builder_config", args),
    client.rpc("get_public_loyalty_customer_tier", args),
    client.rpc("get_public_loyalty_rewards", args),
  ]);
  const referral = await client.rpc("get_public_referral_code", args);
  const card = cardResult.data?.[0];
  if (cardResult.error || !card) return null;

  const design = (designResult.data?.[0]?.design_config ?? {}) as Record<string, unknown>;
  // The app (and its public/apple-wallet files) is on app.kelyani.com; www is the marketing site.
  const appBaseUrl = "https://app.kelyani.com";
  const { passJson, palette, banner, lettering } = buildPass({
    card,
    program: programResult.data?.[0] ?? {},
    design,
    templateId: String(designResult.data?.[0]?.template_id ?? ""),
    rewardPoints: Number(rewardsResult.data?.[0]?.points_required ?? 0),
    tierName: String(tierResult.data?.[0]?.tier_name ?? ""),
    cardUrl: `${appBaseUrl}/loyalty/${encodeURIComponent(token)}`,
    qrUrl: cardQrUrl(appBaseUrl, card.establishment_id, referral.data?.[0]?.referral_code ?? null, card.loyalty_number),
  });

  // Smart marketing: nearby location and latest message. A pass is still made without them.
  if (admin) try {
    const { keys, field } = applePassSmart(await walletSmart(admin, String(card.customer_id)));
    Object.assign(passJson, keys);
    if (field) (passJson.storeCard as { backFields: unknown[] }).backFields.unshift(field);
  } catch (error) {
    console.error("apple-wallet smart content unavailable", error instanceof Error ? error.message : "unknown error");
  }

  const [icon1, icon2, icon3, signer, intermediate] = await Promise.all(
    ["icon.png", "icon@2x.png", "icon@3x.png", "pass-certificate.pem", "wwdr-g4.pem"]
      .map((name) => appAsset(appBaseUrl, name)),
  );
  const wallet = (design.wallet_design ?? {}) as Record<string, unknown>;
  const [photo, fonts] = await Promise.all([
    // A "Par métier" design shows its drawing instead of the photo.
    palette.motif ? null : firstPhoto([
      wallet.appleHeroImageUrl, wallet.heroImageSourceUrl, wallet.heroImageUrl,
      design.background_image_url, design.wallpaperUrl,
    ], supabaseUrl),
    loadFonts(appBaseUrl),
  ]);
  const accent = parseInt(palette.accent.slice(1), 16);
  const mark = await findLogo([wallet.logoUrl, design.logo_url, card.establishment_logo_url], supabaseUrl);
  const logo = await logoFiles(
    mark,
    fonts && { font: fonts.title, value: lettering.name, color: [accent >> 16, (accent >> 8) & 255, accent & 255] },
  );
  // The name is already lettered in the logo image.
  if (fonts && canDraw(fonts.title, lettering.name)) delete (passJson as Record<string, unknown>).logoText;
  const files: Record<string, Uint8Array> = {
    "pass.json": new TextEncoder().encode(JSON.stringify(passJson)),
    "icon.png": icon1,
    "icon@2x.png": icon2,
    "icon@3x.png": icon3,
    // Replaces the Kelyani icons: notifications carry the business's own image.
    ...await iconFiles(mark, fonts && { font: fonts.title, value: lettering.name }, palette),
    ...logo,
  };
  const words = fonts && { fonts, title: lettering.title, subtitle: lettering.subtitle };
  files["strip@2x.png"] = await drawBanner(palette, banner, 2, photo, undefined, words);
  files["strip@3x.png"] = await drawBanner(palette, banner, 3, photo, undefined, words);

  // Lets Wallet register the pass and fetch it again when the balance changes.
  if (admin) try {
    Object.assign(passJson, {
      webServiceURL: `${supabaseUrl}/functions/v1/apple-wallet-create-pass`,
      authenticationToken: await passAuthToken(admin, String(card.customer_id)),
    });
    files["pass.json"] = new TextEncoder().encode(JSON.stringify(passJson));
  } catch (error) {
    console.error("apple-wallet updates unavailable", error instanceof Error ? error.message : "unknown error");
  }

  return await buildPkpass(files, {
    signer: new TextDecoder().decode(signer),
    intermediate: new TextDecoder().decode(intermediate),
    privateKey,
  });
}

function serviceClient(supabaseUrl: string) {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return key ? createClient(supabaseUrl, key, { auth: { autoRefreshToken: false, persistSession: false } }) : null;
}

// GET so that Safari receives the file directly and opens the "Add to Wallet" sheet.
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    // Calls made by Wallet itself to register a pass and download its updates.
    if (new URL(request.url).pathname.match(/\/v1\/(devices|passes|log)(\/|$)/)) {
      const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY");
      const key = Deno.env.get("APPLE_PASS_PRIVATE_KEY"), admin = url && serviceClient(url);
      if (!url || !anon || !key || !admin) return new Response(null, { status: 503 });
      const store = walletStore(admin, (accessToken) => createPass(accessToken, url, anon, key, admin));
      return await walletWebService(request, store, PASS_TYPE_ID);
    }
    if (request.method !== "GET") return json({ success: false, error: "Méthode non autorisée" }, 405);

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

    const pkpass = await createPass(token, supabaseUrl, anonKey, privateKey, serviceClient(supabaseUrl));
    if (!pkpass) return json({ success: false, error: "Carte de fidélité introuvable" }, 404);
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
