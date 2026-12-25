// Palettes of the KELYANI cards (mirrors src/components/loyalty/cardTemplates.ts):
// the Wallet pass takes the palette the business chose for its card.
import { metierLook, type Trade } from './trades.ts';

export type Pattern = 'waves' | 'dots' | 'grid' | 'rays' | 'rings' | 'zellige' | 'none';
export type Effect = 'halo' | 'neon' | 'aurore' | 'faisceaux' | 'damier' | 'zellige' | 'losanges';
export type Palette = { background: string; backgroundEnd: string; accent: string; text: string; pattern: Pattern; motif?: Trade; effect?: Effect };
const PALETTES: Record<string, Palette> = {
  'pass-kelyani': { background: '#2B1A12', backgroundEnd: '#5A3624', accent: '#D9A066', text: '#FBF7F0', pattern: 'rings' },
  'pass-onyx': { background: '#0B0B0C', backgroundEnd: '#26262A', accent: '#F4F4F5', text: '#FFFFFF', pattern: 'grid' },
  'pass-ivoire': { background: '#F6F1E7', backgroundEnd: '#E9DFCB', accent: '#A9864E', text: '#2A2420', pattern: 'waves' },
  'pass-bordeaux': { background: '#3A0F17', backgroundEnd: '#6E1F2B', accent: '#F2C46D', text: '#FFF6EC', pattern: 'rays' },
  'pass-foret': { background: '#0F2E22', backgroundEnd: '#1E4A35', accent: '#CFE8A9', text: '#F3FAEE', pattern: 'waves' },
  'pass-terracotta': { background: '#9E4524', backgroundEnd: '#C8693C', accent: '#FFE3C7', text: '#FFF8F1', pattern: 'rings' },
  'pass-lagon': { background: '#0E4A4F', backgroundEnd: '#16706F', accent: '#8BE7D8', text: '#F1FFFC', pattern: 'dots' },
  'pass-poudre': { background: '#F7E4E4', backgroundEnd: '#EBC9CC', accent: '#B94E68', text: '#4A2630', pattern: 'dots' },
  'pass-sable': { background: '#EADFCF', backgroundEnd: '#D6C0A2', accent: '#8F5F4F', text: '#3D2E24', pattern: 'waves' },
  'pass-prune': { background: '#3B1E3F', backgroundEnd: '#5E2F63', accent: '#F2BDE3', text: '#FFF2FB', pattern: 'waves' },
  'pass-moutarde': { background: '#E3A92B', backgroundEnd: '#F0C455', accent: '#1F1A12', text: '#1F1A12', pattern: 'rays' },
  'pass-carbone': { background: '#1C1C1E', backgroundEnd: '#34343A', accent: '#FF6A2B', text: '#FFFFFF', pattern: 'grid' },
  'pass-passion': { background: '#A9111D', backgroundEnd: '#D6362A', accent: '#FFD9A8', text: '#FFFFFF', pattern: 'rays' },
  'pass-neon': { background: '#121417', backgroundEnd: '#1F2A1A', accent: '#B8F23F', text: '#FFFFFF', pattern: 'grid' },
  'pass-or-noir': { background: '#141110', backgroundEnd: '#2C2420', accent: '#E8C57E', text: '#FFF8EA', pattern: 'rings' },
  'pass-aurore': { background: '#0B1026', backgroundEnd: '#151B3D', accent: '#6FF3DC', text: '#FFFFFF', pattern: 'none', effect: 'aurore' },
  'pass-neon-rose': { background: '#12081A', backgroundEnd: '#241032', accent: '#FF4FB8', text: '#FFF4FB', pattern: 'none', effect: 'neon' },
  'pass-braise': { background: '#160B08', backgroundEnd: '#2A140D', accent: '#FF8A3D', text: '#FFF5EE', pattern: 'none', effect: 'halo' },
  'pass-damier': { background: '#101418', backgroundEnd: '#1D242B', accent: '#F4C84A', text: '#FFFFFF', pattern: 'none', effect: 'damier' },
  'pass-zellige-nuit': { background: '#0C2340', backgroundEnd: '#143560', accent: '#E9B955', text: '#FFF9EC', pattern: 'none', effect: 'zellige' },
  'pass-scene': { background: '#0E0E12', backgroundEnd: '#1C1B24', accent: '#FFD66B', text: '#FFFFFF', pattern: 'none', effect: 'faisceaux' },
  'pass-losanges': { background: '#2A0A2E', backgroundEnd: '#43154A', accent: '#F3C98B', text: '#FFF6FD', pattern: 'none', effect: 'losanges' },
  'pass-lagune': { background: '#04222B', backgroundEnd: '#073A47', accent: '#37E0FF', text: '#F0FDFF', pattern: 'waves', effect: 'neon' },
};
const LEGACY: Record<string, string> = {"onyx-black":"pass-onyx","royal-gold":"pass-or-noir","deep-ocean":"pass-lagon","minimal-white":"pass-ivoire","emerald-luxe":"pass-kelyani","burgundy":"pass-bordeaux","midnight-blue":"pass-prune","sandstone":"pass-sable"};

export function resolvePalette(id: string): Palette {
  return PALETTES[id] ?? PALETTES[LEGACY[id]] ?? PALETTES['pass-kelyani'];
}

/** Colours of a card: those of its "Par métier" design when chosen, else those of its theme. */
export function lookFor(templateId: string, config: unknown): Palette {
  const metier = metierLook(config);
  return metier ? { ...metier.colors, pattern: 'none', motif: metier.trade } : resolvePalette(templateId);
}

const HEX = /^#[0-9a-f]{6}$/i;
const lighten = (hex: string) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.85 + 255 * 0.15).toString(16).padStart(2, '0')).join('');

/** Colours chosen by the business for its iPhone card, over those of the theme. */
export function appleLook(palette: Palette, config: unknown): Palette {
  const wallet = ((config as { wallet_design?: unknown } | null)?.wallet_design ?? {}) as Record<string, unknown>;
  const pick = (value: unknown) => typeof value === 'string' && HEX.test(value) ? value : null;
  const background = pick(wallet.appleBackgroundColor);
  return {
    ...palette,
    ...(background ? { background, backgroundEnd: lighten(background) } : {}),
    text: pick(wallet.appleTextColor) ?? palette.text,
    accent: pick(wallet.appleAccentColor) ?? palette.accent,
  };
}
