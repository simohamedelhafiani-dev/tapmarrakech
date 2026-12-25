// Generic Wallet-style templates for the KELYANI web loyalty card (the card customers
// add to their home screen). Usable by any business: each one has its own palette and
// layout; the business photo goes in the image area. Chosen by the admin.

export type PassLayout = 'band' | 'immersive' | 'top';
export type PassPattern = 'waves' | 'dots' | 'grid' | 'rays' | 'rings' | 'zellige' | 'none';
/** Light or tile decoration rising from the bottom of the card. */
export type PassEffect = 'halo' | 'neon' | 'aurore' | 'faisceaux' | 'damier' | 'zellige' | 'losanges';

export type CardCategoryTemplate = {
  id: string;
  name: string;
  /** Short description shown in the picker. */
  category: string;
  background: string;
  backgroundEnd: string;
  accent: string;
  text: string;
  layout: PassLayout;
  pattern: PassPattern;
  light?: boolean;
  effect?: PassEffect;
};

export const CARD_CATEGORY_TEMPLATES: CardCategoryTemplate[] = [
  { id: 'pass-kelyani', name: 'Signature', category: 'Couleurs KELYANI', background: '#2B1A12', backgroundEnd: '#5A3624', accent: '#D9A066', text: '#FBF7F0', layout: 'band', pattern: 'rings' },
  { id: 'pass-onyx', name: 'Onyx', category: 'Noir élégant', background: '#0B0B0C', backgroundEnd: '#26262A', accent: '#F4F4F5', text: '#FFFFFF', layout: 'band', pattern: 'grid' },
  { id: 'pass-ivoire', name: 'Ivoire', category: 'Clair et chic', background: '#F6F1E7', backgroundEnd: '#E9DFCB', accent: '#A9864E', text: '#2A2420', layout: 'top', pattern: 'waves', light: true },
  { id: 'pass-bordeaux', name: 'Bordeaux', category: 'Chaleureux', background: '#3A0F17', backgroundEnd: '#6E1F2B', accent: '#F2C46D', text: '#FFF6EC', layout: 'band', pattern: 'rays' },
  { id: 'pass-foret', name: 'Forêt', category: 'Naturel', background: '#0F2E22', backgroundEnd: '#1E4A35', accent: '#CFE8A9', text: '#F3FAEE', layout: 'immersive', pattern: 'waves' },
  { id: 'pass-terracotta', name: 'Terracotta', category: 'Marrakech', background: '#9E4524', backgroundEnd: '#C8693C', accent: '#FFE3C7', text: '#FFF8F1', layout: 'band', pattern: 'rings' },
  { id: 'pass-lagon', name: 'Lagon', category: 'Frais', background: '#0E4A4F', backgroundEnd: '#16706F', accent: '#8BE7D8', text: '#F1FFFC', layout: 'top', pattern: 'dots' },
  { id: 'pass-poudre', name: 'Rose poudré', category: 'Doux', background: '#F7E4E4', backgroundEnd: '#EBC9CC', accent: '#B94E68', text: '#4A2630', layout: 'band', pattern: 'dots', light: true },
  { id: 'pass-sable', name: 'Sable', category: 'Apaisant', background: '#EADFCF', backgroundEnd: '#D6C0A2', accent: '#8F5F4F', text: '#3D2E24', layout: 'immersive', pattern: 'waves', light: true },
  { id: 'pass-prune', name: 'Prune', category: 'Raffiné', background: '#3B1E3F', backgroundEnd: '#5E2F63', accent: '#F2BDE3', text: '#FFF2FB', layout: 'band', pattern: 'waves' },
  { id: 'pass-moutarde', name: 'Moutarde', category: 'Énergique', background: '#E3A92B', backgroundEnd: '#F0C455', accent: '#1F1A12', text: '#1F1A12', layout: 'top', pattern: 'rays', light: true },
  { id: 'pass-carbone', name: 'Carbone', category: 'Technique', background: '#1C1C1E', backgroundEnd: '#34343A', accent: '#FF6A2B', text: '#FFFFFF', layout: 'band', pattern: 'grid' },
  { id: 'pass-passion', name: 'Passion', category: 'Gourmand', background: '#A9111D', backgroundEnd: '#D6362A', accent: '#FFD9A8', text: '#FFFFFF', layout: 'immersive', pattern: 'rays' },
  { id: 'pass-neon', name: 'Néon', category: 'Sportif', background: '#121417', backgroundEnd: '#1F2A1A', accent: '#B8F23F', text: '#FFFFFF', layout: 'top', pattern: 'grid' },
  { id: 'pass-or-noir', name: 'Or noir', category: 'Prestige', background: '#141110', backgroundEnd: '#2C2420', accent: '#E8C57E', text: '#FFF8EA', layout: 'immersive', pattern: 'rings' },
  { id: 'pass-aurore', name: 'Aurore', category: 'Lumières boréales', background: '#0B1026', backgroundEnd: '#151B3D', accent: '#6FF3DC', text: '#FFFFFF', layout: 'top', pattern: 'none', effect: 'aurore' },
  { id: 'pass-neon-rose', name: 'Néon rose', category: 'Ligne lumineuse', background: '#12081A', backgroundEnd: '#241032', accent: '#FF4FB8', text: '#FFF4FB', layout: 'top', pattern: 'none', effect: 'neon' },
  { id: 'pass-braise', name: 'Braise', category: 'Lueur chaude', background: '#160B08', backgroundEnd: '#2A140D', accent: '#FF8A3D', text: '#FFF5EE', layout: 'top', pattern: 'none', effect: 'halo' },
  { id: 'pass-damier', name: 'Damier', category: 'Carreaux en bas', background: '#101418', backgroundEnd: '#1D242B', accent: '#F4C84A', text: '#FFFFFF', layout: 'top', pattern: 'none', effect: 'damier' },
  { id: 'pass-zellige-nuit', name: 'Zellige de nuit', category: 'Carreaux marocains', background: '#0C2340', backgroundEnd: '#143560', accent: '#E9B955', text: '#FFF9EC', layout: 'top', pattern: 'none', effect: 'zellige' },
  { id: 'pass-scene', name: 'Projecteurs', category: 'Faisceaux de lumière', background: '#0E0E12', backgroundEnd: '#1C1B24', accent: '#FFD66B', text: '#FFFFFF', layout: 'top', pattern: 'none', effect: 'faisceaux' },
  { id: 'pass-losanges', name: 'Velours', category: 'Losanges dorés', background: '#2A0A2E', backgroundEnd: '#43154A', accent: '#F3C98B', text: '#FFF6FD', layout: 'top', pattern: 'none', effect: 'losanges' },
  { id: 'pass-lagune', name: 'Lagune', category: 'Néon bleu', background: '#04222B', backgroundEnd: '#073A47', accent: '#37E0FF', text: '#F0FDFF', layout: 'top', pattern: 'waves', effect: 'neon' },
  { id: 'classique-obsidian', name: 'Obsidian', category: 'Immersif et luxe', background: '#050807', backgroundEnd: '#12211C', accent: '#35C9A5', text: '#FFFFFF', layout: 'immersive', pattern: 'none', effect: 'halo' },
  { id: 'classique-editorial', name: 'Editorial', category: 'Magazine ivoire', background: '#F4EDE1', backgroundEnd: '#E8DCC8', accent: '#1F6F5C', text: '#201A15', layout: 'top', pattern: 'none', light: true },
  { id: 'classique-glass', name: 'Glass', category: 'Vitré et lumineux', background: '#22485A', backgroundEnd: '#6D9AA6', accent: '#E6FBFF', text: '#FFFFFF', layout: 'immersive', pattern: 'rings', effect: 'aurore' },
  { id: 'classique-titanium', name: 'Titanium', category: 'Métal brossé', background: '#111214', backgroundEnd: '#4A4E55', accent: '#5FD0C0', text: '#FFFFFF', layout: 'band', pattern: 'grid' },
  { id: 'classique-hospitality', name: 'Hospitality', category: 'Hôtel et restaurant', background: '#3B2417', backgroundEnd: '#7A4A2A', accent: '#F4C98B', text: '#FFF7EE', layout: 'immersive', pattern: 'waves', effect: 'halo' },
  { id: 'classique-apple-wallet', name: 'Apple Wallet', category: 'Minimaliste', background: '#F2F2F4', backgroundEnd: '#DCDDE2', accent: '#334155', text: '#111827', layout: 'top', pattern: 'none', light: true },
  { id: 'classique-wallet', name: 'Premium Wallet', category: 'Lumière diagonale', background: '#17171C', backgroundEnd: '#3A3A46', accent: '#C9B8FF', text: '#FFFFFF', layout: 'band', pattern: 'rays' },
  { id: 'classique-onyx-black', name: 'Onyx Black', category: 'Noir profond', background: '#000000', backgroundEnd: '#141414', accent: '#D7D7D7', text: '#FFFFFF', layout: 'band', pattern: 'none' },
  { id: 'classique-royal-gold', name: 'Nardo Signature', category: 'Gris Nardo', background: '#4B5058', backgroundEnd: '#686D76', accent: '#F2F2F2', text: '#FFFFFF', layout: 'band', pattern: 'rings' },
  { id: 'classique-deep-ocean', name: 'Deep Ocean', category: 'Bleu océan', background: '#041B33', backgroundEnd: '#0B4470', accent: '#5CC8FF', text: '#F2FAFF', layout: 'band', pattern: 'waves', effect: 'halo' },
  { id: 'classique-minimal-white', name: 'Minimal White', category: 'Blanc épuré', background: '#FFFFFF', backgroundEnd: '#EFEFEF', accent: '#111111', text: '#111111', layout: 'top', pattern: 'none', light: true },
  { id: 'classique-forest-green', name: 'Forest Green', category: 'Vert forêt', background: '#06261A', backgroundEnd: '#14553A', accent: '#7BE0A4', text: '#F1FFF6', layout: 'band', pattern: 'dots' },
  { id: 'classique-ruby-red', name: 'Ruby Red', category: 'Rouge rubis', background: '#3D0410', backgroundEnd: '#8E0F2A', accent: '#FFC2CC', text: '#FFF5F6', layout: 'band', pattern: 'rays', effect: 'halo' },
  { id: 'classique-silver-chrome', name: 'Silver Chrome', category: 'Argent chromé', background: '#D9DDE2', backgroundEnd: '#9EA5AF', accent: '#2F3742', text: '#14181F', layout: 'top', pattern: 'grid', light: true },
  { id: 'classique-midnight-blue', name: 'Midnight Blue', category: 'Bleu nuit', background: '#070B24', backgroundEnd: '#18245C', accent: '#8FA2FF', text: '#F4F6FF', layout: 'band', pattern: 'dots', effect: 'neon' },
];

const BY_ID = new Map(CARD_CATEGORY_TEMPLATES.map(template => [template.id, template]));

export function getCategoryTemplate(id: string | null | undefined): CardCategoryTemplate | null {
  return id ? BY_ID.get(id) ?? null : null;
}

// The former card templates are retired: each old id now opens its closest pass, and
// anything unknown (including 'custom') falls back to the KELYANI Signature pass.
const LEGACY_TEMPLATE_MAP: Record<string, string> = {
  'onyx-black': 'pass-onyx',
  'royal-gold': 'pass-or-noir',
  'deep-ocean': 'pass-lagon',
  'minimal-white': 'pass-ivoire',
  'emerald-luxe': 'pass-kelyani',
  burgundy: 'pass-bordeaux',
  'midnight-blue': 'pass-prune',
  sandstone: 'pass-sable',
};

export const DEFAULT_PASS_TEMPLATE_ID = 'pass-kelyani';

export function resolvePassTemplate(id: string | null | undefined): CardCategoryTemplate {
  return getCategoryTemplate(id)
    ?? getCategoryTemplate(id ? LEGACY_TEMPLATE_MAP[id] : null)
    ?? (BY_ID.get(DEFAULT_PASS_TEMPLATE_ID) as CardCategoryTemplate);
}

export function isCategoryTemplate(id: string | null | undefined): boolean {
  return Boolean(id && BY_ID.has(id));
}

export type QrSize = 'small' | 'medium' | 'large';
export type QrFrame = 'white' | 'accent' | 'glass';

export const QR_SIZES: { id: QrSize; label: string; width: number }[] = [
  { id: 'small', label: 'Petit', width: 22 },
  { id: 'medium', label: 'Moyen', width: 25 },
  { id: 'large', label: 'Grand', width: 31 },
];

export const QR_FRAMES: { id: QrFrame; label: string }[] = [
  { id: 'white', label: 'Cadre blanc' },
  { id: 'accent', label: 'Cadre couleur' },
  { id: 'glass', label: 'Verre' },
];
