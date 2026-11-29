// Maps any stored menu template id (studio ids like "02_burger_house", gallery ids like
// "01-burger-house", legacy keys like "dark") to one of the three public menu families
// and its accent colour. Pure functions: tested with node --experimental-strip-types.

export type PublicMenuFamily = 'street' | 'riad' | 'cafe';

export type PublicMenuStyle = {
  family: PublicMenuFamily;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
};

const FAMILY_BASE: Record<PublicMenuFamily, Omit<PublicMenuStyle, 'family' | 'accent'>> = {
  street: { background: '#141210', surface: '#221D19', text: '#F6EFE6', muted: '#B8AA9A' },
  riad: { background: '#F6EEE1', surface: '#FBF6EC', text: '#2E1D14', muted: '#6B5444' },
  cafe: { background: '#FFF8EF', surface: '#FFFFFF', text: '#2A1C12', muted: '#7A5E48' },
};

const DEFAULT_ACCENT: Record<PublicMenuFamily, string> = {
  street: '#FF7A1A',
  riad: '#9A4A2A',
  cafe: '#8A5226',
};

// Template number (01–40) → family + accent. Accents must stay readable:
// light accents on the dark street background, dark accents on cream backgrounds.
const BY_NUMBER: Record<number, [PublicMenuFamily, string]> = {
  1: ['cafe', '#8A5226'],
  2: ['street', '#FF7A1A'],
  3: ['cafe', '#B04A37'],
  4: ['riad', '#7D5F24'],
  5: ['cafe', '#3F6B4E'],
  6: ['riad', '#94504B'],
  7: ['street', '#E2D6C4'],
  8: ['cafe', '#2F2F2F'],
  9: ['cafe', '#2E7D72'],
  10: ['cafe', '#4A2C1D'],
  11: ['cafe', '#985A24'],
  12: ['street', '#64D9C5'],
  13: ['cafe', '#4F7A2E'],
  14: ['riad', '#985434'],
  15: ['cafe', '#C2456A'],
  16: ['street', '#F2B33D'],
  17: ['riad', '#7D5F24'],
  18: ['cafe', '#1F6C86'],
  19: ['riad', '#9A4A2A'],
  20: ['street', '#F05B3D'],
  21: ['riad', '#94545D'],
  22: ['riad', '#7D5F3D'],
  23: ['riad', '#2F6656'],
  24: ['riad', '#8E4A70'],
  25: ['riad', '#6B4A2A'],
  26: ['riad', '#7D5F24'],
  27: ['cafe', '#8A5440'],
  28: ['cafe', '#7A5E43'],
  29: ['street', '#5CB8FF'],
  30: ['cafe', '#5E7550'],
  31: ['cafe', '#2F6E6B'],
  32: ['cafe', '#A0612F'],
  33: ['street', '#E8564F'],
  34: ['cafe', '#567A54'],
  35: ['cafe', '#2F7C90'],
  36: ['street', '#F2B300'],
  37: ['riad', '#1E3A5F'],
  38: ['cafe', '#1F5A8A'],
  39: ['riad', '#7A3E68'],
  40: ['cafe', '#2F5F8A'],
};

const LEGACY: Record<string, PublicMenuFamily> = {
  dark: 'street',
  onyx: 'street',
  luxury: 'riad',
  'royal-gold': 'riad',
  editorial: 'cafe',
  cards: 'cafe',
  pearl: 'cafe',
  'deep-ocean': 'cafe',
};

const HEX = /^#[0-9a-fA-F]{6}$/;
// Accent the menu studio saves when the merchant never picked one.
const STUDIO_DEFAULT_ACCENT = '#4A2C1D';

function luminance(hex: string): number {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour to put on top of an accent-coloured button. */
export function onAccent(accent: string): string {
  return contrastRatio(accent, '#141210') >= contrastRatio(accent, '#FFFFFF') ? '#141210' : '#FFFFFF';
}

export function resolvePublicMenuStyle(templateId: unknown, merchantAccent?: unknown): PublicMenuStyle {
  const id = typeof templateId === 'string' ? templateId.trim().toLowerCase() : '';
  const number = /^(\d{2})_/.exec(id)?.[1];
  const mapped = number ? BY_NUMBER[Number(number)] : undefined;
  const family: PublicMenuFamily = mapped?.[0] ?? LEGACY[id] ?? 'cafe';
  const base = FAMILY_BASE[family];
  let accent = mapped?.[1] ?? DEFAULT_ACCENT[family];

  // A colour the merchant chose in the menu studio wins, if it stays readable.
  if (typeof merchantAccent === 'string' && HEX.test(merchantAccent) && merchantAccent.toUpperCase() !== STUDIO_DEFAULT_ACCENT) {
    if (contrastRatio(merchantAccent, base.background) >= 4.5) accent = merchantAccent;
  }
  return { family, accent, ...base };
}

export const PUBLIC_MENU_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Anton&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=DM+Serif+Display&display=swap';
