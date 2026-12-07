// Text in our own fonts, drawn into pass images (Wallet imposes its font on every text field).
// Glyph outlines are served by the app (public/apple-wallet/fonts.json): y up, 1000 units per em.

export type Font = Record<string, [number, number[][]]>;
export type Fonts = { title: Font; small: Font };

let cached: Promise<Fonts | null> | null = null;

/** The fonts, or null: the pass is then drawn without lettering. */
export function loadFonts(appBaseUrl = "https://app.kelyani.com"): Promise<Fonts | null> {
  cached ??= fetch(`${appBaseUrl}/apple-wallet/fonts.json`, { signal: AbortSignal.timeout(4000) })
    .then(async (response) => response.ok ? await response.json() as Fonts : null)
    .catch(() => null)
    .then((fonts) => {
      if (!fonts) cached = null; // try again on the next request
      return fonts;
    });
  return cached;
}

/** False for a name written in another alphabet (Arabic…), which these fonts cannot draw. */
export const canDraw = (font: Font, value: string) => value.length > 0 && [...value].every((c) => c in font);

export const textWidth = (font: Font, value: string, size: number) =>
  [...value].reduce((sum, c) => sum + (font[c]?.[0] ?? 0), 0) * size / 1000;

/** Largest size up to `size` at which the text fits in `maxWidth`. */
export const fitSize = (font: Font, value: string, size: number, maxWidth: number) =>
  Math.min(size, size * maxWidth / Math.max(1, textWidth(font, value, size)));

/**
 * Anti-aliased fill of a line of text, in pixels: `left` and `baseline` place it,
 * `plot` receives each covered pixel with its coverage (0..1). `bold` thickens thin strokes.
 */
export function drawText(
  font: Font, value: string, size: number, left: number, baseline: number,
  width: number, height: number, plot: (x: number, y: number, alpha: number) => void, bold = 0,
): void {
  const k = size / 1000;
  const edges: [number, number, number, number][] = [];
  let pen = left;
  for (const char of value) {
    const glyph = font[char];
    if (!glyph) continue;
    for (const contour of glyph[1]) {
      for (let i = 0; i < contour.length; i += 2) {
        const j = (i + 2) % contour.length;
        edges.push([pen + contour[i] * k, baseline - contour[i + 1] * k, pen + contour[j] * k, baseline - contour[j + 1] * k]);
      }
    }
    pen += glyph[0] * k;
  }
  if (!edges.length) return;
  const x0 = Math.max(0, Math.floor(left - 2)), x1 = Math.min(width, Math.ceil(pen + size * 0.2));
  const top = Math.max(0, Math.floor(baseline - size * 1.2)), bottom = Math.min(height, Math.ceil(baseline + size * 0.4));
  const SAMPLES = 4;
  const cover = new Float32Array(Math.max(0, x1 - x0));
  for (let y = top; y < bottom; y++) {
    cover.fill(0);
    for (let s = 0; s < SAMPLES; s++) {
      const sy = y + (s + 0.5) / SAMPLES;
      const hits: [number, number][] = [];
      for (const [ax, ay, bx, by] of edges) {
        if (ay <= sy !== by <= sy) hits.push([ax + ((sy - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
      }
      hits.sort((a, b) => a[0] - b[0]);
      // Non-zero winding rule, as in the font files.
      let winding = 0, start = 0;
      const spans: [number, number][] = [];
      for (const [x, direction] of hits) {
        if (winding === 0) start = x;
        winding += direction;
        if (winding !== 0) continue;
        const last = spans[spans.length - 1];
        if (last && start - bold <= last[1]) last[1] = Math.max(last[1], x + bold);
        else spans.push([start - bold, x + bold]);
      }
      for (const [from, to] of spans) {
        for (let x = Math.max(x0, Math.floor(from)); x < Math.min(x1, Math.ceil(to)); x++) {
          cover[x - x0] += Math.max(0, Math.min(to, x + 1) - Math.max(from, x)) / SAMPLES;
        }
      }
    }
    for (let i = 0; i < cover.length; i++) if (cover[i] > 0) plot(x0 + i, y, Math.min(1, cover[i]));
  }
}
