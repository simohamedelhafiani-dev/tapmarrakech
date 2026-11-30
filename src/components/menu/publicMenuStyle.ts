// Maps any stored menu template id (studio ids like "02_burger_house", gallery ids like
// "01-burger-house", legacy keys like "dark") to one of the three public menu families
// and its accent colour. Pure functions: tested with node --experimental-strip-types.

export type PublicMenuFamily = 'street' | 'riad' | 'cafe' | 'minimal' | 'grid';
export type PublicMenuFont = 'street' | 'riad' | 'cafe' | 'sans';

export type PublicMenuStyle = {
  family: PublicMenuFamily;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  /** Dark background: light borders and fields. */
  dark: boolean;
  /** Font used for titles. */
  font: PublicMenuFont;
  /** Thin lines, dotted leaders, chip borders. */
  line: string;
  /** Search field background. */
  field: string;
};

type Palette = Pick<PublicMenuStyle, 'background' | 'surface' | 'text' | 'muted' | 'dark' | 'line' | 'field'>;

const FAMILY_BASE: Record<'street' | 'riad' | 'cafe', Palette> = {
  street: { background: '#141210', surface: '#221D19', text: '#F6EFE6', muted: '#B8AA9A', dark: true, line: 'rgba(246,239,230,0.22)', field: '#221D19' },
  riad: { background: '#F6EEE1', surface: '#FBF6EC', text: '#2E1D14', muted: '#6B5444', dark: false, line: '#D9C6A8', field: '#F4E8D8' },
  cafe: { background: '#FFF8EF', surface: '#FFFFFF', text: '#2A1C12', muted: '#7A5E48', dark: false, line: 'rgba(42,28,18,0.14)', field: '#F4E8D8' },
};

const FAMILY_FONT: Record<'street' | 'riad' | 'cafe', PublicMenuFont> = { street: 'street', riad: 'riad', cafe: 'cafe' };

export type MenuThemeOption = {
  id: string;
  name: string;
  sector: string;
  description: string;
  style: PublicMenuStyle;
};

const theme = (
  id: string,
  name: string,
  sector: string,
  description: string,
  family: PublicMenuFamily,
  font: PublicMenuFont,
  accent: string,
  palette: Palette,
): MenuThemeOption => ({ id, name, sector, description, style: { family, font, accent, ...palette } });

const DARK = (background: string, surface: string, text = '#F6EFE6', muted = '#B8AA9A'): Palette => ({ background, surface, text, muted, dark: true, line: 'rgba(246,239,230,0.2)', field: surface });
const LIGHT = (background: string, surface: string, text: string, muted: string, line: string, field: string): Palette => ({ background, surface, text, muted, dark: false, line, field });

/** Menu looks a merchant can choose in the dashboard. Ids start with "t-". */
export const MENU_THEMES: MenuThemeOption[] = [
  theme('t-cafe-caramel', 'Café Caramel', 'Café & brunch', 'Chaleureux, photos arrondies, coup de cœur en tête.', 'cafe', 'cafe', '#8A5226', FAMILY_BASE.cafe),
  theme('t-riad-terracotta', 'Riad Terracotta', 'Restaurant marocain', 'Carte élégante à pointillés, esprit riad.', 'riad', 'riad', '#9A4A2A', FAMILY_BASE.riad),
  theme('t-street-orange', 'Street Orange', 'Burgers & street food', 'Fond noir, gros titres, plats en grand.', 'street', 'street', '#FF7A1A', FAMILY_BASE.street),
  theme('t-noir-or', 'Noir & Or', 'Gastronomie & lounge', 'Fond sombre et accents dorés, très chic.', 'riad', 'riad', '#D6B56D', { ...DARK('#14110D', '#1F1A14', '#F5EBDA', '#B9A88C'), line: 'rgba(214,181,109,0.35)' }),
  theme('t-pizzeria', 'Trattoria', 'Pizzeria & italien', 'Crème et rouge tomate, ambiance trattoria.', 'cafe', 'riad', '#B03A2E', LIGHT('#FFF7EC', '#FFFFFF', '#2A1A14', '#7A5A4A', 'rgba(176,58,46,0.18)', '#F7E6D6')),
  theme('t-burger-jaune', 'Smash Jaune', 'Fast food', 'Charbon et jaune vif, énergique.', 'street', 'street', '#F2B33D', DARK('#171513', '#26221E')),
  theme('t-sushi-menthe', 'Sushi Menthe', 'Sushi & asiatique', 'Bleu nuit et menthe, moderne et frais.', 'street', 'sans', '#64D9C5', DARK('#0F1A24', '#182736', '#EEF6F8', '#9DB3BF')),
  theme('t-the-sauge', 'Salon de thé', 'Thé & pâtisserie', 'Vert sauge et crème, calme et raffiné.', 'riad', 'riad', '#2F6656', LIGHT('#F1EDE3', '#F8F5EE', '#1E2A24', '#5E6B63', '#C9D2C4', '#E6E4D8')),
  theme('t-patisserie-rose', 'Pâtisserie Rose', 'Pâtisserie & glacier', 'Rose tendre, gourmand et doux.', 'cafe', 'cafe', '#B03A5E', LIGHT('#FFF2F3', '#FFFFFF', '#3A1D26', '#8A5C68', 'rgba(194,69,106,0.18)', '#FBE1E6')),
  theme('t-healthy', 'Green Bowl', 'Healthy & jus', 'Vert naturel, lumineux et léger.', 'cafe', 'sans', '#4F7A2E', LIGHT('#F4F7EE', '#FFFFFF', '#1F2A17', '#62704F', 'rgba(79,122,46,0.18)', '#E5EDD9')),
  theme('t-minimal-blanc', 'Minimal Blanc', 'Tous commerces', 'Blanc, noir, lignes fines. Simple et pro.', 'minimal', 'sans', '#111111', LIGHT('#FFFFFF', '#F5F5F4', '#111111', '#6B6B6B', '#E5E5E5', '#F2F2F2')),
  theme('t-beaute-nude', 'Beauté Nude', 'Beauté, ongles, cils', 'Nude et vieux rose, prestations chic.', 'minimal', 'riad', '#94545D', LIGHT('#F8EEEA', '#FFF9F7', '#3A2326', '#80636A', '#E8D3CE', '#F1E1DC')),
  theme('t-barber-noir', 'Barber Noir', 'Coiffeur & barbier', 'Noir profond, accents laiton.', 'minimal', 'street', '#D5B97F', DARK('#121212', '#1C1C1C', '#F3F0EA', '#A9A398')),
  theme('t-spa-zen', 'Spa Zen', 'Spa, massage, yoga', 'Vert d’eau apaisant, lecture douce.', 'minimal', 'riad', '#2F6656', LIGHT('#EEF3F0', '#F8FBF9', '#1D2B26', '#5C6E67', '#CFDDD6', '#E2ECE7')),
  theme('t-boutique', 'Boutique Catalogue', 'Boutique & mode', 'Grille de produits en photos, épurée.', 'grid', 'sans', '#111111', LIGHT('#FAFAF8', '#FFFFFF', '#141414', '#6E6E6E', '#E6E4DF', '#F0EFEA')),
  theme('t-concept-sable', 'Concept Store Sable', 'Déco, bijoux, cadeaux', 'Sable et brun, vitrine de produits.', 'grid', 'riad', '#8A5440', LIGHT('#F3ECE2', '#FBF7F1', '#2A1C14', '#7A6556', '#DECFBD', '#EADFD0')),
];

const MENU_THEME_BY_ID = new Map(MENU_THEMES.map(option => [option.id, option]));

export function findMenuTheme(id: unknown): MenuThemeOption | undefined {
  return typeof id === 'string' ? MENU_THEME_BY_ID.get(id.trim().toLowerCase()) : undefined;
}

/** Theme id shown as selected in the dashboard for any stored template id. */
export function menuThemeIdFor(storedId: unknown): string {
  const direct = findMenuTheme(storedId);
  if (direct) return direct.id;
  const family = resolvePublicMenuStyle(storedId).family;
  return family === 'street' ? 't-street-orange' : family === 'riad' ? 't-riad-terracotta' : 't-cafe-caramel';
}

const DEFAULT_ACCENT: Record<'street' | 'riad' | 'cafe', string> = {
  street: '#FF7A1A',
  riad: '#9A4A2A',
  cafe: '#8A5226',
};

// Template number (01–40) → family + accent. Accents must stay readable:
// light accents on the dark street background, dark accents on cream backgrounds.
const BY_NUMBER: Record<number, ['street' | 'riad' | 'cafe', string]> = {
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

const LEGACY: Record<string, 'street' | 'riad' | 'cafe'> = {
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
  const chosen = findMenuTheme(templateId);
  if (chosen) return { ...chosen.style };
  const id = typeof templateId === 'string' ? templateId.trim().toLowerCase() : '';
  const number = /^(\d{2})_/.exec(id)?.[1];
  const mapped = number ? BY_NUMBER[Number(number)] : undefined;
  const family = (mapped?.[0] ?? LEGACY[id] ?? 'cafe') as 'street' | 'riad' | 'cafe';
  const base = FAMILY_BASE[family];
  let accent = mapped?.[1] ?? DEFAULT_ACCENT[family];

  // A colour the merchant chose in the menu studio wins, if it stays readable.
  if (typeof merchantAccent === 'string' && HEX.test(merchantAccent) && merchantAccent.toUpperCase() !== STUDIO_DEFAULT_ACCENT) {
    if (contrastRatio(merchantAccent, base.background) >= 4.5) accent = merchantAccent;
  }
  return { family, font: FAMILY_FONT[family], accent, ...base };
}

export const PUBLIC_MENU_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Anton&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=DM+Serif+Display&display=swap';
