import { useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { drawBanner } from '../../../supabase/functions/apple-wallet-create-pass/banner.ts';
import { letteringFor } from '../../../supabase/functions/apple-wallet-create-pass/pass.ts';
import { loadFonts } from '../../../supabase/functions/apple-wallet-create-pass/text.ts';
import { colorsFromLogo, tradeFor, type TradeColors } from '../../../supabase/functions/apple-wallet-create-pass/trades.ts';

/** Card colours taken from the logo; black and gold without a readable one. */
export async function logoColors(url: string | null | undefined): Promise<TradeColors> {
  if (!url) return colorsFromLogo(null);
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 120;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0, 120, 120);
    return colorsFromLogo(context.getImageData(0, 0, 120, 120).data);
  } catch {
    return colorsFromLogo(null);
  }
}

type Props = {
  /** Saved choice: a colour theme or the drawing of the business type. */
  value: 'theme' | 'metier';
  onChange: (value: 'metier') => void;
  businessType: string | null;
  establishmentName: string;
  logoUrl: string | null | undefined;
  stampGoal: number;
  /** The theme grid. */
  children: ReactNode;
};

export default function WalletStylePicker({ value, onChange, businessType, establishmentName, logoUrl, stampGoal, children }: Props) {
  const [tab, setTab] = useState(value);
  const [preview, setPreview] = useState('');
  useEffect(() => setTab(value), [value]);

  useEffect(() => {
    if (tab !== 'metier') return;
    let current = true;
    let url = '';
    void (async () => {
      const [colors, fonts] = await Promise.all([logoColors(logoUrl), loadFonts(window.location.origin)]);
      const words = letteringFor(establishmentName, 'stamps', stampGoal);
      const png = await drawBanner(
        { ...colors, pattern: 'none', motif: tradeFor(businessType) },
        { kind: 'stamps', filled: 3, goal: stampGoal, shape: 'circle', mark: 'check' },
        2, null, undefined, fonts && { fonts, title: words.title, subtitle: words.subtitle },
      );
      if (!current) return;
      url = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
      setPreview(url);
    })().catch(() => current && setPreview(''));
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [tab, businessType, establishmentName, logoUrl, stampGoal]);

  return (
    <div className="mt-3">
      <div className="flex gap-1 rounded-2xl bg-[#f1f2ef] p-1">
        {([['theme', 'Thèmes'], ['metier', 'Par métier']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[11px] font-semibold ${tab === key ? 'bg-white text-forest shadow-sm' : 'text-ink/40'}`}
          >
            {label}{value === key && <Check size={12} />}
          </button>
        ))}
      </div>
      {tab === 'theme' ? children : (
        <div className="mt-3 rounded-2xl border border-ink/10 p-3">
          {preview
            ? <img src={preview} alt="Aperçu de la carte Wallet par métier" className="w-full rounded-xl" />
            : <div className="aspect-[375/144] w-full animate-pulse rounded-xl bg-ink/5" />}
          <p className="mt-2 text-[10px] leading-4 text-ink/45">
            Dessin : {businessType || 'type non renseigné (Art déco)'}. Couleurs tirées du logo. Ce design concerne les cartes Apple et Google Wallet et remplace la photo.
          </p>
          <button
            type="button"
            onClick={() => onChange('metier')}
            disabled={value === 'metier'}
            className="mt-3 w-full rounded-xl bg-forest px-3 py-2.5 text-xs font-semibold text-[#FBF7F0] disabled:opacity-50"
          >
            {value === 'metier' ? 'Design sélectionné' : 'Utiliser ce design'}
          </button>
          <p className="mt-2 text-[10px] text-ink/35">Publie ensuite la carte. Après un changement de logo, publie-la de nouveau.</p>
        </div>
      )}
    </div>
  );
}
