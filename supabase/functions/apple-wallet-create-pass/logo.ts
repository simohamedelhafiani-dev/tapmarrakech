// The business logo, resized to the Apple Wallet logo area. Merchants upload large files,
// so the image is decoded and shrunk here. PNG (not interlaced) or JPEG, from our own storage.
import { crc32 } from "./pkpass.ts";
import { canDraw, drawText, type Font, fitSize, textWidth } from "./text.ts";

export type Image = { width: number; height: number; data: Uint8Array }; // RGBA

const MAX_BYTES = 5_000_000; // upload limit of the Studio
const MAX_PIXELS = 12_000_000;

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function decodePng(bytes: Uint8Array): Promise<Image | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  let palette: Uint8Array | null = null, alpha: Uint8Array | null = null;
  const parts: Uint8Array[] = [];
  for (let at = 8; at + 8 <= bytes.length;) {
    const length = view.getUint32(at);
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (name === "IHDR") {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      [depth, type] = [data[8], data[9]];
      interlace = data[12];
    } else if (name === "PLTE") palette = data;
    else if (name === "tRNS") alpha = data;
    else if (name === "IDAT") parts.push(data);
    else if (name === "IEND") break;
    at += 12 + length;
  }
  const channels = [1, 0, 3, 1, 2, 0, 4][type];
  if (!channels || !width || !height || interlace || width * height > MAX_PIXELS) return null;
  if (type === 3 && !palette) return null;

  const raw = await pipe(new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer()), new DecompressionStream("deflate"));
  const stride = Math.ceil((width * channels * depth) / 8);
  const step = Math.max(1, (channels * depth) >> 3);
  if (raw.length < (stride + 1) * height) return null;
  const out = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride), line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    for (let i = 0; i < stride; i++) {
      const a = i >= step ? line[i - step] : 0, b = previous[i], c = i >= step ? previous[i - step] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (raw[start + 1 + i] + add) & 255;
    }
    // Sample n of the line as stored (16-bit samples keep their high byte below).
    const sample = (n: number) =>
      depth === 8 ? line[n]
      : depth === 16 ? line[n * 2]
      : (line[(n * depth) >> 3] >> (8 - depth - ((n * depth) % 8))) & ((1 << depth) - 1);
    const scale = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const n = x * channels;
      if (type === 3) {
        const index = sample(n);
        out.set(palette!.subarray(index * 3, index * 3 + 3), o);
        out[o + 3] = alpha && index < alpha.length ? alpha[index] : 255;
      } else if (type === 0 || type === 4) {
        const value = sample(n) * scale;
        out[o] = out[o + 1] = out[o + 2] = value;
        out[o + 3] = type === 4 ? sample(n + 1) : alpha && depth <= 8 && sample(n) === alpha[1] ? 0 : 255;
      } else {
        out[o] = sample(n);
        out[o + 1] = sample(n + 1);
        out[o + 2] = sample(n + 2);
        out[o + 3] = type === 6 ? sample(n + 3)
          : alpha && depth === 8 && out[o] === alpha[1] && out[o + 1] === alpha[3] && out[o + 2] === alpha[5] ? 0 : 255;
      }
    }
    [previous, line] = [line, previous];
  }
  return { width, height, data: out };
}

/** Shrinks (never enlarges) to fit the box, averaging the covered pixels. */
export function fit(image: Image, maxWidth: number, maxHeight: number): Image {
  const ratio = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor((y * image.height) / height), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * image.height) / height));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * image.width) / width), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * image.width) / width));
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const s = (sy * image.width + sx) * 4, weight = image.data[s + 3];
          r += image.data[s] * weight;
          g += image.data[s + 1] * weight;
          b += image.data[s + 2] * weight;
          a += weight;
        }
      }
      const o = (y * width + x) * 4;
      if (a) data.set([Math.round(r / a), Math.round(g / a), Math.round(b / a)], o);
      data[o + 3] = Math.round(a / ((x1 - x0) * (y1 - y0)));
    }
  }
  return { width, height, data };
}

export async function encodePng({ width, height, data }: Image): Promise<Uint8Array> {
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const chunk = (name: string, body: Uint8Array) => {
    const out = new Uint8Array(body.length + 12);
    const view = new DataView(out.buffer);
    view.setUint32(0, body.length);
    out.set([...name].map((c) => c.charCodeAt(0)), 4);
    out.set(body, 8);
    view.setUint32(body.length + 8, crc32(out.subarray(4, body.length + 8)));
    return out;
  };
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6], 8); // 8-bit RGBA
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", await pipe(raw, new CompressionStream("deflate"))),
    chunk("IEND", new Uint8Array(0)),
  ];
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
}

async function download(url: unknown, supabaseUrl: string): Promise<Image | null> {
  if (typeof url !== "string" || !url.startsWith(`${supabaseUrl}/storage/v1/object/public/`)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_BYTES) return null;
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await decodePng(bytes);
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    const { default: jpeg } = await import("https://esm.sh/jpeg-js@0.4.4");
    return jpeg.decode(bytes, { useTArray: true, maxResolutionInMP: 12, maxMemoryUsageInMB: 128 });
  } catch (error) {
    console.error("apple-wallet logo skipped", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

/** The logo and the business name side by side, in the 160 x 50 point logo area (drawn at 3x). */
export function lockup(mark: Image | null, font: Font, name: string, color: [number, number, number]): Image {
  const small = mark ? fit(mark, 120, 120) : null;
  const offset = small ? small.width + 18 : 0;
  const size = fitSize(font, name, 96, 480 - offset - 6);
  const width = Math.min(480, Math.ceil(offset + textWidth(font, name, size) + 6)), height = 150;
  const data = new Uint8Array(width * height * 4);
  if (small) {
    const top = (height - small.height) >> 1;
    for (let y = 0; y < small.height; y++) {
      data.set(small.data.subarray(y * small.width * 4, (y + 1) * small.width * 4), (y + top) * width * 4);
    }
  }
  drawText(font, name, size, offset, height / 2 + size * 0.34, width, height, (x, y, a) => {
    data.set([...color, Math.round(a * 255)], (y * width + x) * 4);
  }, 0.8);
  return { width, height, data };
}

/** The first logo of the business that can be read, or null. */
export async function findLogo(urls: unknown[], supabaseUrl: string): Promise<Image | null> {
  for (const url of urls) {
    const image = await download(url, supabaseUrl);
    if (image) return image;
  }
  return null;
}

const channels = (hex: string): [number, number, number] => {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
};

/** White lettering on transparency (even only part of the logo) would vanish on a white square. */
function isPaleCutout(image: Image): boolean {
  let clear = 0, opaque = 0, white = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] < 128) clear++;
    else {
      opaque++;
      if (Math.min(image.data[i], image.data[i + 1], image.data[i + 2]) > 225) white++;
    }
  }
  return clear > 0 && white > opaque * 0.2;
}

/**
 * The icon shown beside the pass notifications: the business logo, else its initial in the card
 * colours. Empty when neither can be drawn, so that the caller keeps its default icon.
 */
export async function iconFiles(
  mark: Image | null, name: { font: Font; value: string } | null,
  colors: { background: string; text: string },
): Promise<Record<string, Uint8Array>> {
  const initial = name ? [...name.value.trim()][0]?.toUpperCase() ?? "" : "";
  if (!mark && !(name && initial && canDraw(name.font, initial))) return {};
  const back = channels(!mark ? colors.background : isPaleCutout(mark) ? "#1C1C1E" : "#FFFFFF");
  const files: Record<string, Uint8Array> = {};
  for (const [file, side] of [["icon.png", 29], ["icon@2x.png", 58], ["icon@3x.png", 87]] as const) {
    const data = new Uint8Array(side * side * 4);
    for (let i = 0; i < data.length; i += 4) data.set([...back, 255], i);
    const paint = (x: number, y: number, color: ArrayLike<number>, alpha: number) => {
      const o = (y * side + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = Math.round(color[c] * alpha + data[o + c] * (1 - alpha));
    };
    if (mark) {
      const box = Math.round(side * 0.9), small = fit(mark, box, box);
      const left = (side - small.width) >> 1, top = (side - small.height) >> 1;
      for (let y = 0; y < small.height; y++) {
        for (let x = 0; x < small.width; x++) {
          const s = (y * small.width + x) * 4;
          paint(left + x, top + y, small.data.subarray(s, s + 3), small.data[s + 3] / 255);
        }
      }
    } else {
      const size = side * 0.62, color = channels(colors.text);
      const left = Math.round((side - textWidth(name!.font, initial, size)) / 2);
      drawText(name!.font, initial, size, left, side / 2 + size * 0.36, side, side,
        (x, y, a) => paint(x, y, color, Math.min(1, a)), 0.8);
    }
    files[file] = await encodePng({ width: side, height: side, data });
  }
  return files;
}

/**
 * logo@2x / logo@3x pass files. With `name`, the business name is lettered next to the logo
 * (and Wallet's own logo text must then be left out). Empty when there is nothing to draw.
 */
export async function logoFiles(
  mark: Image | null,
  name?: { font: Font; value: string; color: [number, number, number] } | null,
): Promise<Record<string, Uint8Array>> {
  const lettered = name && canDraw(name.font, name.value) ? name : null;
  const large = lettered ? lockup(mark, lettered.font, lettered.value, lettered.color) : mark && fit(mark, 480, 150);
  if (!large) return {};
  return {
    "logo@2x.png": await encodePng(fit(large, 320, 100)),
    "logo@3x.png": await encodePng(large),
  };
}
