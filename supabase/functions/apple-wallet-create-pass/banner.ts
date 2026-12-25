// Draws the pass banner (Apple strip): the business image on top and, under it, a single
// row of stamps or a thick progress bar, in the card palette. Lettering on the image only: Wallet renders the figures itself. Dependency-free PNG.
import type { Palette } from "./templates.ts";
import { motifAt } from "./trades.ts";
import { crc32 } from "./pkpass.ts";
import { canDraw, drawText, type Fonts, fitSize, textWidth } from "./text.ts";

export type BannerContent =
  | { kind: "stamps"; filled: number; goal: number; shape: "circle" | "square"; mark: "check" | "star" | "heart" }
  | { kind: "progress"; ratio: number };

/** Lettering on the image: a large title and one short line under it. */
export type Lettering = { fonts: Fonts; title: string; subtitle: string };

/** Decoded business photo (RGBA). */
export type Photo = { width: number; height: number; data: Uint8Array };

// 375 x 144 points is the largest strip Apple allows on a store card.
const WIDTH = 375;
export type Layout = { height: number; imageHeight: number };
export const APPLE: Layout = { height: 144, imageHeight: 90 };
/** Google hero image: 1032 x 336 pixels, drawn at scale 1032 / 375. */
export const GOOGLE: Layout = { height: 122, imageHeight: 72 };

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

type Inside = (x: number, y: number) => boolean;

function roundRect(x0: number, y0: number, w: number, h: number, r: number): Inside {
  return (x, y) => {
    if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
    const dx = Math.max(x0 + r - x, 0, x - (x0 + w - r));
    const dy = Math.max(y0 + r - y, 0, y - (y0 + h - r));
    return dx * dx + dy * dy <= r * r;
  };
}

function segment(ax: number, ay: number, bx: number, by: number, width: number): Inside {
  return (x, y) => {
    const vx = bx - ax, vy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(x - ax - t * vx, y - ay - t * vy) <= width / 2;
  };
}

function polygon(points: [number, number][]): Inside {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}

function markShape(mark: "check" | "star" | "heart", cx: number, cy: number, r: number): Inside {
  if (mark === "star") {
    return polygon(Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.27 : r * 0.62;
      return [cx + d * Math.cos(a), cy + d * Math.sin(a)] as [number, number];
    }));
  }
  if (mark === "heart") {
    return (x, y) => {
      const u = (x - cx) / (r * 0.46), v = (cy - y) / (r * 0.46) + 0.1;
      return (u * u + v * v - 1) ** 3 - u * u * v * v * v <= 0;
    };
  }
  const a = segment(cx - r * 0.42, cy + r * 0.02, cx - r * 0.12, cy + r * 0.32, r * 0.2);
  const b = segment(cx - r * 0.12, cy + r * 0.32, cx + r * 0.44, cy - r * 0.28, r * 0.2);
  return (x, y) => a(x, y) || b(x, y);
}

function patternAt(palette: Palette, x: number, y: number, w: number): boolean {
  const u = w / 100; // same proportions as the web card (cqw)
  switch (palette.pattern) {
    case "dots": return Math.hypot((x % (4.6 * u)) - 2.3 * u, (y % (4.6 * u)) - 2.3 * u) < 0.5 * u;
    case "grid": return x % (7 * u) < 1.5 || y % (7 * u) < 1.5;
    case "rings": return Math.hypot(x - 0.88 * w, y - 0.12 * w * 0.33) % (3.7 * u) > 3.4 * u;
    case "rays": return (Math.atan2(y - 0.03 * w, x - 0.88 * w) * 180 / Math.PI + 360) % 13 < 5;
    case "zellige": return (Math.floor((x + y) / (4.2 * u)) + Math.floor((x - y + w) / (4.2 * u))) % 2 === 0;
    case "waves": return Math.abs((y % (6 * u)) - 3 * u - 1.3 * u * Math.sin((x / (13 * u)) * Math.PI)) < 0.2 * u;
    default: return false;
  }
}

/** Share of accent colour (0 to 1) of the card's light or tile effect, strongest at the bottom. */
function effectAt(palette: Palette, x: number, y: number, w: number, h: number): number {
  const u = w / 100, down = y / h, rise = Math.max(0, (down - 0.25) / 0.75);
  const glow = (cx: number, rx: number, ry: number) => Math.max(0, 1 - Math.hypot((x / w - cx) / rx, (down - 1.04) / ry));
  switch (palette.effect) {
    case "halo": return 0.65 * glow(0.5, 0.75, 0.85);
    case "neon": return h - y < 1.4 * u ? 1 : 0.5 * Math.max(0, 1 - (h - y) / (22 * u)) ** 2;
    case "aurore": return 0.6 * Math.max(glow(0.06, 0.55, 0.8), glow(0.94, 0.55, 0.8));
    case "faisceaux": return 0.5 * [0.12, 0.88].reduce((best, cx) => {
      const lean = Math.abs((x - cx * w) / Math.max(1, h * 1.08 - y) - (cx < 0.5 ? 0.45 : -0.45));
      return Math.max(best, Math.max(0, 1 - lean / 0.22));
    }, 0) * down;
    case "damier": return (Math.floor(x / (6.5 * u)) + Math.floor((h - y) / (6.5 * u))) % 2 ? 0 : 0.4 * rise;
    case "zellige": return (Math.floor((x + y) / (5 * u)) + Math.floor((x - y + w) / (5 * u))) % 2 ? 0 : 0.35 * rise;
    case "losanges": return (x + y) % (7 * u) < 1.6 || (x - y + 10 * w) % (7 * u) < 1.6 ? 0.45 * rise : 0;
    default: return 0;
  }
}

/** Colour of the photo under one output pixel: average of 3 x 3 bilinear samples (no jagged edges). */
function samplePhoto(photo: Photo, x: number, y: number, cover: number, width: number, height: number): Rgb {
  const out: Rgb = [0, 0, 0];
  const { data } = photo;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const sx = Math.min(photo.width - 1, Math.max(0, (x + (i + 0.5) / 3 - width / 2) / cover + photo.width / 2 - 0.5));
    const sy = Math.min(photo.height - 1, Math.max(0, (y + (j + 0.5) / 3 - height / 2) / cover + photo.height / 2 - 0.5));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(photo.width - 1, x0 + 1), y1 = Math.min(photo.height - 1, y0 + 1);
    const fx = sx - x0, fy = sy - y0;
    for (let c = 0; c < 3; c++) {
      const top = data[(y0 * photo.width + x0) * 4 + c] * (1 - fx) + data[(y0 * photo.width + x1) * 4 + c] * fx;
      const bottom = data[(y1 * photo.width + x0) * 4 + c] * (1 - fx) + data[(y1 * photo.width + x1) * 4 + c] * fx;
      out[c] += (top * (1 - fy) + bottom * fy) / 9;
    }
  }
  return out;
}

/** WCAG contrast between two colours (1 = identical). */
function contrast(a: Rgb, b: Rgb): number {
  const light = (color: Rgb) => color.reduce((sum, value, i) => {
    const v = value / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0) + 0.05;
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return high / low;
}

async function png(width: number, height: number, pixels: Uint8Array): Promise<Uint8Array> {
  const raw = new Uint8Array((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  const data = new Uint8Array(await new Response(
    new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream("deflate")),
  ).arrayBuffer());
  const chunk = (type: string, body: Uint8Array) => {
    const out = new Uint8Array(body.length + 12);
    const view = new DataView(out.buffer);
    view.setUint32(0, body.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(body, 8);
    view.setUint32(body.length + 8, crc32(out.subarray(4, body.length + 8)));
    return out;
  };
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 2], 8); // 8-bit RGB
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", data), chunk("IEND", new Uint8Array())];
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
}

/** scale 1 = 375 x 144 points, the Apple store-card strip. */
export async function drawBanner(
  palette: Palette, content: BannerContent, scale: number, photo?: Photo | null, layout: Layout = APPLE,
  lettering?: Lettering | null,
): Promise<Uint8Array> {
  const width = Math.round(WIDTH * scale), height = Math.round(layout.height * scale);
  const imageHeight = Math.round(layout.imageHeight * scale);
  const from = rgb(palette.background), to = rgb(palette.backgroundEnd);
  const text = rgb(palette.text);
  // An accent too close to the background would hide the stamps and the bar.
  const accent = contrast(rgb(palette.accent), from) < 1.6 ? text : rgb(palette.accent);
  const pixels = new Uint8Array(width * height * 3);

  // Top: the business photo (cropped to cover), or the card art. Bottom: the pass colour,
  // so that the stamps read as a separate line under the image.
  const cover = photo ? Math.max(width / photo.width, imageHeight / photo.height) : 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3;
      if (y >= imageHeight) {
        pixels.set(from, o);
      } else if (photo) {
        // The image melts into the card colour over its last points, without a hard edge.
        const color = samplePhoto(photo, x, y, cover, width, imageHeight);
        const fade = Math.max(0, (y - (imageHeight - 10 * scale)) / (10 * scale)) ** 2;
        for (let c = 0; c < 3; c++) pixels[o + c] = Math.round(color[c] + (from[c] - color[c]) * fade);
      } else {
        const t = Math.min(1, (x / width) * 0.6 + (y / imageHeight) * 0.4);
        const p = palette.motif
          ? motifAt(palette.motif, x / scale, y / scale, layout.imageHeight)
          : [0.25, 0.75].reduce((sum, dx) => sum + [0.25, 0.75].reduce((part, dy) =>
            part + (patternAt(palette, x + dx, y + dy, width) ? 0.035 : 0), 0), 0);
        for (let c = 0; c < 3; c++) {
          const base = from[c] + (to[c] - from[c]) * t;
          pixels[o + c] = Math.round(base + (accent[c] - base) * p);
        }
      }
    }
  }

  if (palette.effect && !palette.motif) {
    // Under a photo, only the stamp line below the image is lit.
    for (let y = photo ? imageHeight : 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 3;
        const share = effectAt(palette, x + 0.5, y + 0.5, width, height);
        for (let c = 0; c < 3; c++) pixels[o + c] = Math.round(pixels[o + c] + (accent[c] - pixels[o + c]) * share);
      }
    }
  }

  // The business image (often its logo) is left untouched: the name is already in the pass header.
  // Lettering is only drawn on the card art, with a light veil behind it.
  const title = !photo && lettering && canDraw(lettering.fonts.title, lettering.title) ? lettering : null;
  // A drawing stays on the sides: no veil needed, but a narrower title.
  const motif = !photo && palette.motif;
  if (title) {
    for (let y = 0; y < imageHeight; y++) {
      const veil = motif ? 0 : 0.1 + 0.1 * (y / imageHeight);
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 3;
        for (let c = 0; c < 3; c++) pixels[o + c] = Math.round(pixels[o + c] * (1 - veil) + from[c] * veil);
      }
    }
    // Title in the pass text colour, short line in the accent colour.
    const write = (font: Fonts["title"], value: string, size: number, baseline: number, color: Rgb, bold: number) => {
      const points = fitSize(font, value, size, motif ? 236 : 343);
      const left = (WIDTH - textWidth(font, value, points)) / 2;
      drawText(font, value, points * scale, left * scale, baseline * scale, width, height, (x, y, a) => {
        const o = (y * width + x) * 3;
        for (let c = 0; c < 3; c++) pixels[o + c] = Math.round(pixels[o + c] + (color[c] - pixels[o + c]) * a);
      }, bold * scale);
    };
    const middle = layout.imageHeight / 2;
    write(title.fonts.title, title.title, layout.imageHeight * 0.44, middle + layout.imageHeight * 0.08, text, 0.2);
    if (canDraw(title.fonts.small, title.subtitle)) {
      write(title.fonts.small, title.subtitle, layout.imageHeight * 0.14, middle + layout.imageHeight * 0.33, accent, 0.12);
    }
  }

  // Anti-aliased fill: 4 x 4 samples per pixel inside the shape's bounding box (points).
  const paint = (box: [number, number, number, number], inside: Inside, color: Rgb, alpha = 1) => {
    const [bx, by, bw, bh] = box;
    for (let y = Math.max(0, Math.floor(by * scale)); y < Math.min(height, Math.ceil((by + bh) * scale)); y++) {
      for (let x = Math.max(0, Math.floor(bx * scale)); x < Math.min(width, Math.ceil((bx + bw) * scale)); x++) {
        let hit = 0;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
          if (inside((x + (i + 0.5) / 4) / scale, (y + (j + 0.5) / 4) / scale)) hit++;
        }
        if (!hit) continue;
        const a = (hit / 16) * alpha;
        const o = (y * width + x) * 3;
        for (let c = 0; c < 3; c++) pixels[o + c] = Math.round(pixels[o + c] + (color[c] - pixels[o + c]) * a);
      }
    }
  };

  if (content.kind === "stamps") {
    const goal = Math.max(1, Math.min(12, content.goal));
    const gap = 5;
    const size = Math.min(42, (351 - gap * (goal - 1)) / goal);
    const space = goal > 1 ? Math.min((351 - size * goal) / (goal - 1), 14) : 0;
    const left = (375 - size * goal - space * (goal - 1)) / 2;
    const top = layout.imageHeight + (layout.height - layout.imageHeight - size) / 2;
    for (let i = 0; i < goal; i++) {
      const x = left + i * (size + space);
      const radius = content.shape === "square" ? size * 0.22 : size / 2;
      const box: [number, number, number, number] = [x, top, size, size];
      const outer = roundRect(x, top, size, size, radius);
      const mark = markShape(content.mark, x + size / 2, top + size / 2, size / 2);
      if (i < content.filled) {
        paint(box, outer, accent);
        paint(box, mark, from);
      } else {
        const inner = roundRect(x + 1.6, top + 1.6, size - 3.2, size - 3.2, Math.max(0, radius - 1.6));
        paint(box, outer, from, 0.35);
        paint(box, (px, py) => outer(px, py) && !inner(px, py), accent, 0.9);
        paint(box, mark, accent, 0.4);
      }
    }
  } else {
    const x = 20, w = 335, h = 10, y = layout.imageHeight + (layout.height - layout.imageHeight - h) / 2;
    const ratio = Math.max(0, Math.min(1, content.ratio));
    const cy = y + h / 2, cx = x + Math.max(h / 2, w * ratio);
    const dot = (r: number, color: Rgb) => paint([cx - r, cy - r, 2 * r, 2 * r], (px, py) => Math.hypot(px - cx, py - cy) <= r, color);
    paint([x, y, w, h], roundRect(x, y, w, h, h / 2), text, 0.18);
    if (ratio > 0) paint([x, y, cx - x, h], roundRect(x, y, Math.max(h, cx - x), h, h / 2), accent);
    // A marker shows where the customer stands, even at zero.
    dot(11, accent);
    dot(6, from);
  }
  return await png(width, height, pixels);
}
