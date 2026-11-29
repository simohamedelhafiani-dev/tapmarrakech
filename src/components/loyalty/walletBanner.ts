// Draws the cover banner of a Google Wallet pass (1032×336, Google's hero image ratio)
// from a template motif, for businesses that have not added a photo.
import type { WalletBannerPattern } from './walletTemplates';

export const WALLET_BANNER_WIDTH = 1032;
export const WALLET_BANNER_HEIGHT = 336;

export function drawWalletBanner(canvas: HTMLCanvasElement, pattern: WalletBannerPattern, accent: string, background: string) {
  const W = WALLET_BANNER_WIDTH;
  const H = WALLET_BANNER_HEIGHT;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);
  const shade = ctx.createLinearGradient(0, 0, W, H);
  shade.addColorStop(0, 'rgba(255,255,255,0.10)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.55;
  if (pattern === 'rings') {
    for (let r = 40; r < 520; r += 34) { ctx.beginPath(); ctx.arc(W * 0.82, H * 0.5, r, 0, Math.PI * 2); ctx.stroke(); }
  } else if (pattern === 'grid') {
    ctx.globalAlpha = 0.22;
    for (let x = 0; x < W; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  } else if (pattern === 'waves') {
    for (let k = 0; k < 9; k += 1) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = 60 + k * 34 + Math.sin(x / 70 + k) * 14;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (pattern === 'rays') {
    ctx.globalAlpha = 0.3;
    for (let i = 0; i < 36; i += 1) {
      const angle = Math.PI + (i * Math.PI) / 35;
      ctx.beginPath();
      ctx.moveTo(W * 0.15, H + 20);
      ctx.lineTo(W * 0.15 + Math.cos(angle) * 1400, H + 20 + Math.sin(angle) * 1400);
      ctx.stroke();
    }
  } else if (pattern === 'dots') {
    ctx.globalAlpha = 0.45;
    for (let x = 14; x < W; x += 30) {
      for (let y = 14; y < H; y += 30) { ctx.beginPath(); ctx.arc(x, y, (x / W) * 6 + 1, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (pattern === 'zellige') {
    ctx.globalAlpha = 0.4;
    const step = 84;
    for (let x = -step; x < W + step; x += step) {
      for (let y = -step; y < H + step; y += step) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeRect(-24, -24, 48, 48);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-24, -24, 48, 48);
        ctx.restore();
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function walletBannerDataUrl(pattern: WalletBannerPattern, accent: string, background: string): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  drawWalletBanner(canvas, pattern, accent, background);
  return canvas.toDataURL('image/png');
}

export function walletBannerBlob(pattern: WalletBannerPattern, accent: string, background: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  drawWalletBanner(canvas, pattern, accent, background);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Bannière Wallet impossible à générer.'))), 'image/png');
  });
}
