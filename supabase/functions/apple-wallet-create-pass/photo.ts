import type { Photo } from "./banner.ts";

/** First readable photo among the addresses; same order as the Studio preview. */
export async function firstPhoto(urls: unknown[], supabaseUrl: string): Promise<Photo | null> {
  for (const url of urls) {
    const photo = await jpegPhoto(url, supabaseUrl);
    if (photo) return photo;
  }
  return null;
}

/** The business photo (a JPEG from our own storage). Without it the banner keeps the card art. */
export async function jpegPhoto(url: unknown, supabaseUrl: string): Promise<Photo | null> {
  if (typeof url !== "string" || !url.startsWith(`${supabaseUrl}/storage/v1/object/public/`)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > 4_000_000) return null;
    const { default: jpeg } = await import("https://esm.sh/jpeg-js@0.4.4");
    return jpeg.decode(bytes, { useTArray: true, maxResolutionInMP: 12, maxMemoryUsageInMB: 160 });
  } catch (error) {
    console.error("apple-wallet photo skipped", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}
