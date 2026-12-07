import { drawBanner, GOOGLE, type BannerContent } from "../apple-wallet-create-pass/banner.ts";
import { jpegPhoto } from "../apple-wallet-create-pass/photo.ts";
import { asTrade, safeColors } from "../apple-wallet-create-pass/trades.ts";
import { lookFor } from "../apple-wallet-create-pass/templates.ts";
import { letteringFor } from "../apple-wallet-create-pass/pass.ts";
import { loadFonts } from "../apple-wallet-create-pass/text.ts";

// Public image fetched by Google Wallet (hero image, 1032 x 336). Reads no customer data:
// the template, the business name and the progression are in the address (see _shared/google-wallet-banner.ts).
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
    const name = (params.get("n") || "").trim().slice(0, 40);
    const fonts = name ? await loadFonts() : null;
    const lettering = fonts && letteringFor(
      name,
      content.kind === "stamps" ? "stamps" : params.has("t") ? "points" : "other",
      content.kind === "stamps" ? content.goal : whole("t", 1_000_000),
    );
    // "Par métier" design: drawing key and colours; otherwise the palette of the theme.
    const [background, backgroundEnd, accent, text] = (params.get("c") || "").split("-").map((v) => `#${v}`);
    const motif = params.get("m");
    const palette = motif
      ? { ...safeColors({ background, backgroundEnd, accent, text }), pattern: "none" as const, motif: asTrade(motif) }
      : lookFor(params.get("p") || "", null);
    const image = await drawBanner(
      palette, content, 1032 / 375, photo, GOOGLE,
      fonts && lettering && { fonts, title: lettering.title, subtitle: lettering.subtitle },
    );
    // Without the fonts the image is incomplete: do not let it be kept for a day.
    const cache = name && !fonts ? "no-store" : "public, max-age=86400";
    return new Response(image as BodyInit, {
      headers: { "Content-Type": "image/png", "Cache-Control": cache },
    });
  } catch (error) {
    console.error("wallet-banner failed", error instanceof Error ? error.message : "unknown error");
    return new Response(null, { status: 500 });
  }
});
