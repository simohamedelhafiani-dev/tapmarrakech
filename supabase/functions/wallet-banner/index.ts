import { drawBanner, GOOGLE, type BannerContent } from "../apple-wallet-create-pass/banner.ts";
import { jpegPhoto } from "../apple-wallet-create-pass/photo.ts";
import { resolvePalette } from "../apple-wallet-create-pass/templates.ts";

// Public image fetched by Google Wallet (hero image, 1032 x 336). Reads no customer data:
// the template and the progression are in the address (see _shared/google-wallet-banner.ts).
Deno.serve(async (request) => {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
  try {
    const params = new URL(request.url).searchParams;
    const whole = (name: string, max: number) => Math.max(0, Math.min(max, Math.floor(Number(params.get(name)) || 0)));
    const style = params.get("s");
    const content: BannerContent = params.has("g")
      ? {
        kind: "stamps",
        filled: whole("f", 12),
        goal: Math.max(1, whole("g", 12)),
        shape: style === "squares" ? "square" : "circle",
        mark: style === "stars" ? "star" : style === "hearts" ? "heart" : "check",
      }
      : { kind: "progress", ratio: whole("r", 100) / 100 };
    const photo = await jpegPhoto(params.get("i"), Deno.env.get("SUPABASE_URL") || "");
    const image = await drawBanner(resolvePalette(params.get("p") || ""), content, 1032 / 375, photo, GOOGLE);
    return new Response(image as BodyInit, {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
    });
  } catch (error) {
    console.error("wallet-banner failed", error instanceof Error ? error.message : "unknown error");
    return new Response(null, { status: 500 });
  }
});
