import { useEffect, useState } from 'react';
import { drawBanner, type Photo } from '../../../supabase/functions/apple-wallet-create-pass/banner.ts';
import { letteringFor } from '../../../supabase/functions/apple-wallet-create-pass/pass.ts';
import { loadFonts } from '../../../supabase/functions/apple-wallet-create-pass/text.ts';
import { appleLook, lookFor } from '../../../supabase/functions/apple-wallet-create-pass/templates.ts';

type Props = {
  templateId: string;
  walletDesign: object;
  photoUrl: string | null;
  establishmentName: string;
  stamps: boolean;
  goal: number;
};

export async function readPhoto(url: string): Promise<Photo> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: new Uint8Array(data.buffer) };
}

/** The image and colours of the iPhone card, drawn by the same code as the real pass. */
export default function AppleStripPreview({ templateId, walletDesign, photoUrl, establishmentName, stamps, goal }: Props) {
  const [url, setUrl] = useState('');
  const config = { wallet_design: walletDesign };
  const palette = appleLook(lookFor(templateId, config), config);
  const key = JSON.stringify(palette);

  useEffect(() => {
    let current = true;
    let created = '';
    void (async () => {
      const [photo, fonts] = await Promise.all([
        photoUrl ? readPhoto(photoUrl).catch(() => null) : null,
        loadFonts(window.location.origin),
      ]);
      const words = letteringFor(establishmentName, stamps ? 'stamps' : 'other', goal);
      const png = await drawBanner(
        JSON.parse(key),
        stamps ? { kind: 'stamps', filled: 3, goal, shape: 'circle', mark: 'check' } : { kind: 'progress', ratio: 0.6 },
        2, photo, undefined, fonts && { fonts, title: words.title, subtitle: words.subtitle },
      );
      if (!current) return;
      created = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
      setUrl(created);
    })().catch(() => current && setUrl(''));
    return () => {
      current = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [key, photoUrl, establishmentName, stamps, goal]);

  return (
    <div className="overflow-hidden rounded-2xl p-3" style={{ background: palette.background, color: palette.text }}>
      <p className="text-xs font-semibold">{establishmentName}</p>
      {url ? <img src={url} alt="Aperçu réel du bandeau Apple Wallet" className="mt-2 w-full" /> : <div className="mt-2 aspect-[375/144] w-full animate-pulse bg-black/10" />}
      <p className="mt-2 text-[9px] font-bold uppercase" style={{ color: palette.accent }}>Récompense</p>
      <p className="text-xs">Cadeau fidélité</p>
    </div>
  );
}
