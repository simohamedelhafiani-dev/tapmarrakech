import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { drawBanner } from '../../../supabase/functions/apple-wallet-create-pass/banner.ts';
import { letteringFor } from '../../../supabase/functions/apple-wallet-create-pass/pass.ts';
import { loadFonts } from '../../../supabase/functions/apple-wallet-create-pass/text.ts';
import { appleLook, lookFor } from '../../../supabase/functions/apple-wallet-create-pass/templates.ts';
import { readPhoto } from './AppleStripPreview';

export type JoinCard = {
  establishment_name: string;
  establishment_logo_url: string | null;
  program_type: string | null;
  stamp_goal: number | null;
  template_id: string | null;
  design_config: Record<string, unknown> | null;
};

const text = (value: unknown) => (typeof value === 'string' && value ? value : null);

export function joinCardLogo(card: JoinCard) {
  const config = card.design_config ?? {};
  const wallet = (config.wallet_design ?? {}) as Record<string, unknown>;
  return text(wallet.logoUrl) ?? text(config.logo_url) ?? card.establishment_logo_url;
}

/** The card the visitor is about to receive, with the banner drawn by the same code as the pass. */
export default function JoinCardPreview({ card, memberName, sample }: {
  card: JoinCard;
  memberName: string;
  /** Example balance and QR, for the manager's preview. A new member's card starts empty. */
  sample?: { stamps: number; points: number };
}) {
  const [banner, setBanner] = useState('');
  const [qr, setQr] = useState('');
  const withQr = Boolean(sample);
  useEffect(() => {
    if (withQr) void QRCode.toDataURL('https://app.kelyani.com', { margin: 1, width: 240 }).then(setQr).catch(() => setQr(''));
  }, [withQr]);
  const config = card.design_config ?? {};
  const wallet = (config.wallet_design ?? {}) as Record<string, unknown>;
  const palette = appleLook(lookFor(card.template_id ?? '', config), config);
  const stamps = card.program_type === 'STAMP';
  const goal = card.stamp_goal ?? 10;
  const logo = joinCardLogo(card);
  const photoUrl = palette.motif ? null : text(wallet.appleHeroImageUrl) ?? text(wallet.heroImageSourceUrl)
    ?? text(wallet.heroImageUrl) ?? text(config.background_image_url) ?? text(config.wallpaperUrl);
  const key = JSON.stringify(palette);
  const filled = sample ? Math.min(sample.stamps, goal) : 0;
  const ratio = sample ? 0.6 : 0;

  useEffect(() => {
    let current = true;
    let created = '';
    void (async () => {
      const [photo, fonts] = await Promise.all([
        photoUrl ? readPhoto(photoUrl).catch(() => null) : null,
        loadFonts(window.location.origin),
      ]);
      const words = letteringFor(card.establishment_name, stamps ? 'stamps' : 'other', goal);
      const png = await drawBanner(
        JSON.parse(key),
        stamps ? { kind: 'stamps', filled, goal, shape: 'circle', mark: 'check' } : { kind: 'progress', ratio },
        2, photo, undefined, fonts && { fonts, title: words.title, subtitle: words.subtitle },
      );
      if (!current) return;
      created = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
      setBanner(created);
    })().catch(() => current && setBanner(''));
    return () => {
      current = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [key, photoUrl, card.establishment_name, stamps, goal, filled, ratio]);

  return (
    <div className="overflow-hidden rounded-[22px] shadow-[0_20px_40px_rgba(0,0,0,0.28)]" style={{ background: palette.background, color: palette.text }} aria-label="Aperçu de votre carte de fidélité">
      <div className="flex items-center gap-2.5 px-4 py-3">
        {logo && <img src={logo} alt="" className="h-8 max-w-[96px] object-contain" />}
        <span className="truncate text-sm font-semibold">{card.establishment_name}</span>
      </div>
      {banner ? <img src={banner} alt="" className="block w-full" /> : <div className="aspect-[375/144] w-full animate-pulse bg-black/10" />}
      <div className="flex justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: palette.accent }}>Membre</span>
          <span className="block truncate text-base">{memberName || 'Votre nom ici'}</span>
        </div>
        <div className="shrink-0 text-right">
          <span className="block text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: palette.accent }}>{stamps ? 'Tampons' : 'Points'}</span>
          <span className="block text-base">{stamps ? `${filled} / ${goal}` : sample?.points ?? 0}</span>
        </div>
      </div>
      {sample && qr && <img src={qr} alt="" className="mx-auto mb-4 h-28 w-28 rounded-xl bg-white p-1.5" />}
    </div>
  );
}
