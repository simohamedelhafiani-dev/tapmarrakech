import type { Photo } from "./banner.ts";

/** The business photo (a JPEG from our own storage). Without it the banner keeps the card art. */
export async function jpegPhoto(url: unknown, supabaseUrl: string): Promise<Photo | null> {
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
