// "Par métier" Wallet cards: one drawing per business type, coloured from the business logo.
// Pure and dependency-free: used by the Wallet functions and by the Studio preview.

export type Trade = "restaurant" | "beaute" | "spa" | "garage" | "riad" | "voyage" | "commerce" | "deco";
export type TradeColors = { background: string; backgroundEnd: string; accent: string; text: string };

const TRADES: Record<string, Trade> = {
  "restaurant": "restaurant", "salon de beauté": "beaute", "spa": "spa", "garage": "garage",
  "hôtel / riad": "riad", "agence de voyage": "voyage", "commerce": "commerce",
};
/** Drawing for a business type of the admin list; Art déco for the others. */
export const tradeFor = (businessType: unknown): Trade =>
  TRADES[String(businessType ?? "").trim().toLowerCase()] ?? "deco";

const BLACK_GOLD: TradeColors = { background: "#141110", backgroundEnd: "#2c2420", accent: "#e8c57e", text: "#fff8ea" };
const HEX = /^#[0-9a-f]{6}$/i;

/** The saved choice of a card design, or null when the business keeps a colour theme. */
export function metierLook(config: unknown): { trade: Trade; colors: TradeColors } | null {
  const c = (config ?? {}) as Record<string, unknown>;
  if (c.wallet_style !== "metier") return null;
  const saved = (c.wallet_palette ?? {}) as Record<string, unknown>;
  return { trade: tradeFor(c.wallet_trade), colors: safeColors(saved) };
}

/** The given colours when all four are valid, else black and gold. */
export function safeColors(saved: Record<string, unknown>): TradeColors {
  const valid = ["background", "backgroundEnd", "accent", "text"].every((k) => HEX.test(String(saved[k])));
  return valid ? saved as TradeColors : BLACK_GOLD;
}

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, c = max - min;
  if (!c) return [0, 0, l];
  const h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [(h * 60 + 360) % 360, c / (1 - Math.abs(2 * l - 1)), l];
}

function hex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    return v.toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Main logo colour for the background, second one (if any) for the accent. RGBA pixels. */
export function colorsFromLogo(pixels: ArrayLike<number> | null): TradeColors {
  const bins = Array.from({ length: 24 }, (_, i) => ({ i, n: 0, s: 0, h: 0 }));
  for (let i = 0; pixels && i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [h, s, l] = hsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    if (s < 0.25 || l < 0.1 || l > 0.9) continue;
    const bin = bins[Math.floor(h / 15) % 24];
    bin.n++; bin.s += s; bin.h += h;
  }
  const top = bins.filter((b) => b.n > 50).sort((a, b) => b.n - a.n);
  if (!top.length) return BLACK_GOLD;
  const main = top[0], h = main.h / main.n, s = Math.min(0.75, main.s / main.n);
  const other = top.find((b) => Math.min(Math.abs(b.i - main.i), 24 - Math.abs(b.i - main.i)) > 2 && b.n > main.n * 0.12);
  return {
    background: hex(h, s, 0.15),
    backgroundEnd: hex(h, s, 0.26),
    accent: other ? hex(other.h / other.n, Math.min(0.85, other.s / other.n), 0.7) : hex(h, Math.max(0.55, s), 0.74),
    text: "#fffaf2",
  };
}

// Drawings in points on a 375 x 90 image. They stay on the two sides, away from the name.
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const cov = (d: number) => clamp(0.5 - d * 3);
const M = Math.max;
const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1));
  return Math.hypot(x - ax - t * vx, y - ay - t * vy);
};
const stroke = (d: number, w = 1.3) => cov(d - w / 2);
const circ = (x: number, y: number, cx: number, cy: number, r: number) => Math.hypot(x - cx, y - cy) - r;
const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, a = 0) => {
  const dx = x - cx, dy = y - cy, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
  return (Math.hypot(u / rx, v / ry) - 1) * Math.min(rx, ry);
};
const box = (x: number, y: number, cx: number, cy: number, hw: number, hh: number, r = 0) => {
  const qx = Math.abs(x - cx) - hw + r, qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(M(qx, 0), M(qy, 0)) + Math.min(M(qx, qy), 0) - r;
};
const ARTS: Record<Trade, (x: number, y: number) => number> = {
 restaurant(x, y) {let a=0;
  for(const[cx,cy]of[[8,45],[367,45]]){for(const r of[44,37,24])a=M(a,stroke(Math.abs(circ(x,y,cx,cy,r)),r===44?1.5:0.9));}
  const fx=48,kx=327;
  for(const dx of[-6,-2,2,6])a=M(a,stroke(seg(x,y,fx+dx,14,fx+dx,31),1.5));
  a=M(a,stroke(seg(x,y,fx-6,31,fx+6,31),2),stroke(seg(x,y,fx,31,fx,76),3));
  a=M(a,cov(M(ell(x,y,kx,32,6,22),-(x-kx))),stroke(seg(x,y,kx,12,kx,76),3));
  return a;},
 beaute(x, y) {let a=0;
  const flower=(cx: number,cy: number,R: number,rot: number)=>{for(let i=0;i<6;i++){const t=rot+i*Math.PI/3;const dd=ell(x,y,cx+Math.cos(t)*R*0.55,cy+Math.sin(t)*R*0.55,R*0.5,R*0.28,t);a=M(a,stroke(Math.abs(dd),1.2),cov(dd)*0.25);}a=M(a,cov(circ(x,y,cx,cy,R*0.16)));};
  flower(28,26,28,0.2);flower(68,66,17,0.8);flower(14,78,14,0.5);flower(348,62,28,0.5);flower(308,22,17,0.1);flower(364,12,13,1);
  for(const[px,py,t]of[[84,30,0.6],[55,8,-0.5],[292,66,0.6],[322,84,-0.3]])a=M(a,cov(ell(x,y,px,py,9,3.5,t))*0.6);
  return a;},
 spa(x, y) {let a=0;
  for(const[cx,cy]of[[30,92],[345,-2]])for(let r=14;r<=86;r+=12)a=M(a,stroke(Math.abs(circ(x,y,cx,cy,r)),1)*(1-r/120));
  for(const[cx,by]of[[50,74],[325,74]]){for(const[dy,rx,ry]of[[0,26,9],[-15,20,8],[-28,13,6.5],[-38,7,4]]){const dd=ell(x,y,cx,by+dy,rx,ry);a=M(a*(dd<0?0.15:1),stroke(Math.abs(dd),1.4),cov(dd)*0.3);}}
  return a;},
 garage(x, y) {let a=0;
  const gear=(cx: number,cy: number,R: number,n: number)=>{const r=Math.hypot(x-cx,y-cy),t=Math.atan2(y-cy,x-cx);const out=R+(Math.cos(t*n)>0?R*0.17:0);
   a=M(a,stroke(Math.abs(r-out),1.4),cov(M(r-out,R*0.55-r))*0.3,stroke(Math.abs(r-R*0.55),1.2),stroke(Math.abs(r-R*0.2),1.2));};
  gear(24,32,30,12);gear(72,66,18,9);gear(352,58,32,12);gear(305,22,16,8);
  if(y>80&&((x+ (y>85?(90-y):(y-80)))%13)<6)a=M(a,0.55);
  return a;},
 riad(x, y) {let a=0;
  for(const cx of[28,342]){const w=26,top=40;
   for(const[hw,t]of[[w,top],[w-7,top+4]]){const dd=y<t?M(circ(x,y,cx-hw*0.45,t,hw*1.45),circ(x,y,cx+hw*0.45,t,hw*1.45)):M(Math.abs(x-cx)-hw,y-96);a=M(a,stroke(Math.abs(dd),1.2));}
   const u=x-cx,v=y-52,st=Math.min(M(Math.abs(u),Math.abs(v)),(Math.abs(u)+Math.abs(v))/Math.SQRT2)-7;a=M(a,stroke(Math.abs(st),1.1),cov(st)*0.3);}
  return a;},
 voyage(x, y) {let a=0;
  const g=circ(x,y,16,62,46);a=M(a,stroke(Math.abs(g),1.4));
  if(g<0){for(const rx of[14,31])a=M(a,stroke(Math.abs(ell(x,y,16,62,rx,46)),0.9));for(const dy of[-24,0,24])a=M(a,stroke(Math.abs(y-62-dy),0.9));}
  let px=62,py=74;for(let i=1;i<=40;i++){const t=i/40,nx=(1-t)**2*62+2*(1-t)*t*190+t*t*322,ny=(1-t)**2*74+2*(1-t)*t*-34+t*t*34;if(i%2&&(nx<70||nx>305))a=M(a,stroke(seg(x,y,px,py,nx,ny),1.4));px=nx;py=ny;}
  const c=Math.cos(0.5),s=Math.sin(0.5),u=(x-338)*c+(y-42)*s,v=-(x-338)*s+(y-42)*c;
  a=M(a,cov(ell(u,v,0,0,19,3.6)),cov(seg(u,v,3,0,-8,17)-2.2),cov(seg(u,v,3,0,-8,-17)-2.2),cov(seg(u,v,-14,0,-19,7)-1.5),cov(seg(u,v,-14,0,-19,-7)-1.5));
  return a;},
 commerce(x, y) {let a=0;
  const bag=(cx: number,cy: number,w: number,h: number)=>{const b=box(x,y,cx,cy,w,h,3);if(b<0)a*=0.15;a=M(a,stroke(Math.abs(b),1.4),cov(b)*0.25,stroke(Math.abs(M(circ(x,y,cx,cy-h,w*0.5),y-(cy-h))),1.4));};
  bag(24,52,17,22);bag(50,68,12,15);bag(351,52,17,22);bag(325,68,12,15);
  for(const[px,py,r]of[[54,24,7],[18,16,4.5],[320,24,7],[358,14,4.5],[56,44,3.5],[318,44,3.5]])a=M(a,cov(Math.min(seg(x,y,px-r,py,px+r,py),seg(x,y,px,py-r,px,py+r))-0.8));
  return a;},
 // Art déco fans
 deco(x, y) {let a=0;const R=34;
  for(let row=0;row<4;row++){const cy=row*R*0.75+R*0.75,off=row%2?R:0,cx=Math.round((x-off)/(2*R))*2*R+off,r=Math.hypot(x-cx,y-cy);
   if(r<=R&&y<=cy){a=0;for(let k=1;k<=4;k++)a=M(a,stroke(Math.abs(r-k*R/4+0.5),0.9));
    if(r>R/4)a=M(a,stroke(Math.abs(Math.sin(Math.atan2(cy-y,x-cx)*6))*r/6,0.7));}}
  return a*0.8;},
};

/**
 * How strongly the accent colour covers the point (x, y) of a 375 x `height` point image, 0..1.
 * Shorter images (Google) show the same drawing, smaller, still against the two sides.
 */
export function motifAt(trade: Trade, x: number, y: number, height: number): number {
  const side = clamp((Math.abs(x - 187.5) - 122) / 10);
  if (!side) return 0;
  const k = 90 / height;
  return ARTS[trade](x < 187.5 ? x * k : 375 - (375 - x) * k, y * k) * side * 0.6;
}

/** A drawing key read from an address; Art déco when unknown. */
export const asTrade = (key: string): Trade => Object.prototype.hasOwnProperty.call(ARTS, key) ? key as Trade : "deco";
