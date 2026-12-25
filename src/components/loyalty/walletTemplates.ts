import type { CardCategoryTemplate, PassEffect, PassLayout, PassPattern } from './cardTemplates.ts';

export type WalletBannerPattern = 'rings' | 'grid' | 'waves' | 'rays' | 'dots' | 'zellige';

export type GoogleWalletTemplate = {
  id: string;
  name: string;
  description: string;
  layout: 'balance' | 'stamps' | 'member' | 'barcode' | 'reward' | 'tier' | 'location' | 'offer';
  rows: GoogleWalletFieldKey[][];
  background: string;
  accent: string;
  text: string;
  /** Motif of the generated cover banner used when the business adds no photo. */
  pattern?: WalletBannerPattern;
};

export type GoogleWalletFieldKey = 'balance' | 'accountName' | 'accountId' | 'reward' | 'tier' | 'venue' | 'offer' | 'program';

export const GOOGLE_WALLET_FIELD_OPTIONS: { id: GoogleWalletFieldKey; label: string; path: string }[] = [
  { id: 'balance', label: 'Solde / progression', path: "object.textModulesData['wallet-balance']" },
  { id: 'accountName', label: 'Nom du membre', path: 'object.accountName' },
  { id: 'accountId', label: 'Numéro membre', path: 'object.accountId' },
  { id: 'reward', label: 'Prochaine récompense', path: "object.textModulesData['wallet-reward']" },
  { id: 'tier', label: 'Niveau fidélité', path: "object.textModulesData['wallet-tier']" },
  { id: 'venue', label: 'Établissement', path: "object.textModulesData['wallet-venue']" },
  { id: 'offer', label: 'Avantage actif', path: "object.textModulesData['wallet-offer']" },
  { id: 'program', label: 'Programme', path: "object.textModulesData['wallet-program']" },
];

// Ten passes that follow the KELYANI web card palettes. Google Wallet allows one solid
// background colour, a round logo, rows of fields and a cover banner; the banner carries
// the template's motif when the business has no photo. The first id is kept from the
// former catalogue so classes already published keep their entry.
export const GOOGLE_WALLET_TEMPLATES: GoogleWalletTemplate[] = [
  { id: 'google-balance-ledger', name: 'Signature', description: 'Couleurs KELYANI · solde en vedette, membre et récompense.', layout: 'balance', rows: [['balance'], ['accountName', 'accountId'], ['reward']], background: '#2B1A12', accent: '#D9A066', text: '#FFFFFF', pattern: 'rings' },
  { id: 'google-pass-onyx', name: 'Onyx', description: 'Noir élégant · nom du membre en premier.', layout: 'member', rows: [['accountName'], ['accountId', 'balance']], background: '#0B0B0C', accent: '#E8E8EA', text: '#FFFFFF', pattern: 'grid' },
  { id: 'google-pass-ivoire', name: 'Ivoire', description: 'Clair et chic · prochaine récompense en avant.', layout: 'reward', rows: [['reward'], ['balance', 'accountName']], background: '#F6F1E7', accent: '#A9864E', text: '#1F1F1F', pattern: 'waves' },
  { id: 'google-pass-bordeaux', name: 'Bordeaux', description: 'Chaleureux · tampons et récompense côte à côte.', layout: 'stamps', rows: [['balance', 'reward'], ['accountName', 'accountId']], background: '#5A1622', accent: '#F2C46D', text: '#FFFFFF', pattern: 'rays' },
  { id: 'google-pass-foret', name: 'Forêt', description: 'Naturel · solde, membre et récompense.', layout: 'balance', rows: [['balance'], ['accountName', 'accountId'], ['reward']], background: '#1E4A35', accent: '#CFE8A9', text: '#FFFFFF', pattern: 'waves' },
  { id: 'google-pass-terracotta', name: 'Terracotta', description: 'Marrakech · motif zellige, tampons et récompense.', layout: 'stamps', rows: [['balance', 'reward'], ['accountName', 'accountId']], background: '#A8492A', accent: '#FFE3C7', text: '#FFFFFF', pattern: 'zellige' },
  { id: 'google-pass-lagon', name: 'Lagon', description: 'Frais · récompense en avant, solde et membre.', layout: 'reward', rows: [['reward'], ['balance', 'accountName']], background: '#16706F', accent: '#8BE7D8', text: '#FFFFFF', pattern: 'dots' },
  { id: 'google-pass-poudre', name: 'Rose poudré', description: 'Doux · nom du membre en premier.', layout: 'member', rows: [['accountName'], ['accountId', 'balance']], background: '#EBC9CC', accent: '#B94E68', text: '#1F1F1F', pattern: 'dots' },
  { id: 'google-pass-moutarde', name: 'Moutarde', description: 'Énergique · tampons et récompense côte à côte.', layout: 'stamps', rows: [['balance', 'reward'], ['accountName', 'accountId']], background: '#E3A92B', accent: '#1F1A12', text: '#1F1F1F', pattern: 'rays' },
  { id: 'google-pass-or-noir', name: 'Or noir', description: 'Prestige · niveau fidélité et points.', layout: 'tier', rows: [['tier', 'balance'], ['accountName', 'accountId']], background: '#141110', accent: '#E8C57E', text: '#FFFFFF', pattern: 'rings' },
];

export type AppleWalletField = 'accountName' | 'accountId' | 'points' | 'visits' | 'reward' | 'tier' | 'establishment' | 'offer';

export type AppleWalletPalette = {
  background: string;
  foreground: string;
  label: string;
  accent: string;
};

export type AppleWalletTemplate = {
  id: string;
  name: string;
  description: string;
  /** Types of business the style is designed for, shown on the template card. */
  sectors: string;
  /**
   * Full-size card look, shared with the KELYANI web cards. Apple Wallet Store Cards only
   * carry a photo as the strip band, so the layouts stay 'band' or 'top' (no full-bleed photo).
   */
  layout: Extract<PassLayout, 'band' | 'top'>;
  pattern: PassPattern;
  /** Light effect drawn at the bottom of the card and on the iPhone banner. */
  effect?: PassEffect;
  /** Second gradient stop for the preview; pass.json itself takes the solid background. */
  backgroundEnd: string;
  /**
   * Ready-made PassKit colours (backgroundColor / foregroundColor / labelColor) plus the
   * strip accent.
   */
  palette: AppleWalletPalette;
  fields: {
    header: AppleWalletField[];
    primary: AppleWalletField[];
    secondary: AppleWalletField[];
    auxiliary: AppleWalletField[];
    back: AppleWalletField[];
  };
};

// Ready-to-use Store Card passes, each with its own PassKit colours, photo band layout
// and field hierarchy, chosen for a family of businesses. A business can pick one today and
// the same colours are reused once the Apple Pass Type ID certificate is live.
export const APPLE_WALLET_TEMPLATES: AppleWalletTemplate[] = [
  { id: 'apple-theme-signature', name: 'Signature', sectors: 'Café · salon de thé', description: 'Chocolat et cuivre, solde en vedette.', layout: 'band', pattern: 'rings', backgroundEnd: '#5A3624', palette: { background: '#2B1A12', foreground: '#FFFFFF', label: '#D9A066', accent: '#D9A066' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['tier'], back: ['establishment', 'reward', 'accountId'] } },
  { id: 'apple-theme-terracotta', name: 'Terracotta', sectors: 'Riad · restaurant marocain', description: 'Motif zellige, carnet de visites et cadeau.', layout: 'band', pattern: 'zellige', backgroundEnd: '#C8693C', palette: { background: '#A8492A', foreground: '#FFFFFF', label: '#FFE3C7', accent: '#FFE3C7' }, fields: { header: ['visits'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['accountId'], back: ['establishment', 'visits', 'reward'] } },
  { id: 'apple-theme-bordeaux', name: 'Bordeaux', sectors: 'Restaurant · cave · gastronomie', description: 'Ruban doré, niveau fidélité en tête.', layout: 'band', pattern: 'rays', backgroundEnd: '#6E1F2B', palette: { background: '#5A1622', foreground: '#FFFFFF', label: '#F2C46D', accent: '#F2C46D' }, fields: { header: ['tier'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['accountId'], back: ['establishment', 'tier', 'reward'] } },
  { id: 'apple-theme-fournil', name: 'Fournil', sectors: 'Boulangerie · pâtisserie', description: 'Tons blé et crème, tampons jusqu’au cadeau.', layout: 'top', pattern: 'waves', backgroundEnd: '#E6C998', palette: { background: '#F3E2C3', foreground: '#3B2410', label: '#9A5B1E', accent: '#C98A3C' }, fields: { header: ['visits'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['accountId'], back: ['establishment', 'visits', 'reward'] } },
  { id: 'apple-theme-ivoire', name: 'Ivoire', sectors: 'Spa · hammam · institut', description: 'Clair et apaisant, récompense en avant.', layout: 'top', pattern: 'waves', backgroundEnd: '#E9DFCB', palette: { background: '#F6F1E7', foreground: '#1F1F1F', label: '#A9864E', accent: '#A9864E' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'visits'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'points'] } },
  { id: 'apple-theme-poudre', name: 'Rose poudré', sectors: 'Coiffure · ongles · beauté', description: 'Doux, nom de la cliente en grand.', layout: 'band', pattern: 'dots', backgroundEnd: '#F7E4E4', palette: { background: '#EBC9CC', foreground: '#1F1F1F', label: '#B94E68', accent: '#B94E68' }, fields: { header: ['tier'], primary: ['accountName'], secondary: ['points', 'accountId'], auxiliary: ['reward'], back: ['establishment', 'accountId', 'tier'] } },
  { id: 'apple-theme-onyx', name: 'Onyx', sectors: 'Barbier · lounge · club', description: 'Noir profond, rayures fines et membre en vedette.', layout: 'band', pattern: 'grid', backgroundEnd: '#26262A', palette: { background: '#0B0B0C', foreground: '#FFFFFF', label: '#A1A1A6', accent: '#E8E8EA' }, fields: { header: ['tier'], primary: ['accountName'], secondary: ['points', 'visits'], auxiliary: ['accountId'], back: ['establishment', 'accountId', 'tier'] } },
  { id: 'apple-theme-or-noir', name: 'Or noir', sectors: 'Hôtel · bijouterie · luxe', description: 'Prestige, grille dorée et niveau de statut.', layout: 'band', pattern: 'rings', backgroundEnd: '#2C2420', palette: { background: '#141110', foreground: '#FFFFFF', label: '#E8C57E', accent: '#E8C57E' }, fields: { header: ['establishment'], primary: ['tier'], secondary: ['accountName', 'points'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'accountId'] } },
  { id: 'apple-theme-atelier', name: 'Atelier', sectors: 'Boutique mode · concept store', description: 'Graphique noir et blanc, avantage membre affiché.', layout: 'top', pattern: 'grid', backgroundEnd: '#E4E4E0', palette: { background: '#F4F4F2', foreground: '#111111', label: '#6B6B6B', accent: '#111111' }, fields: { header: ['offer'], primary: ['accountName'], secondary: ['points', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer', 'reward'] } },
  { id: 'apple-theme-foret', name: 'Forêt', sectors: 'Épicerie fine · bio · primeur', description: 'Vert naturel, vagues et solde de points.', layout: 'band', pattern: 'waves', backgroundEnd: '#0F2E22', palette: { background: '#1E4A35', foreground: '#FFFFFF', label: '#CFE8A9', accent: '#CFE8A9' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['visits'], back: ['establishment', 'reward', 'accountId'] } },
  { id: 'apple-theme-marche', name: 'Marché', sectors: 'Supérette · supermarché · pressing', description: 'Scan express en caisse, points et avantage.', layout: 'top', pattern: 'dots', backgroundEnd: '#167A4E', palette: { background: '#0F5C3A', foreground: '#FFFFFF', label: '#FFD166', accent: '#FFD166' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['offer', 'reward'], auxiliary: ['accountName'], back: ['establishment', 'accountId', 'offer'] } },
  { id: 'apple-theme-moutarde', name: 'Moutarde', sectors: 'Fast-food · snack · pizzeria', description: 'Énergique, rayons et tampons vers le repas offert.', layout: 'top', pattern: 'rays', backgroundEnd: '#F0C455', palette: { background: '#E3A92B', foreground: '#1F1A12', label: '#5A3A0A', accent: '#1F1A12' }, fields: { header: ['visits'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['accountId'], back: ['establishment', 'visits', 'reward'] } },
  { id: 'apple-theme-lagon', name: 'Lagon', sectors: 'Bar à jus · glacier · piscine', description: 'Frais, pois légers et offre du moment.', layout: 'top', pattern: 'dots', backgroundEnd: '#0E4A4F', palette: { background: '#16706F', foreground: '#FFFFFF', label: '#8BE7D8', accent: '#8BE7D8' }, fields: { header: ['offer'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['visits'], back: ['establishment', 'offer', 'reward'] } },
  { id: 'apple-theme-energie', name: 'Énergie', sectors: 'Salle de sport · yoga · padel', description: 'Contraste fort, séances comptées et niveau.', layout: 'top', pattern: 'grid', backgroundEnd: '#1F2A1A', palette: { background: '#121417', foreground: '#FFFFFF', label: '#C6F432', accent: '#C6F432' }, fields: { header: ['tier'], primary: ['visits'], secondary: ['accountName', 'reward'], auxiliary: ['accountId'], back: ['establishment', 'visits', 'tier'] } },
  { id: 'apple-theme-clinique', name: 'Clinique', sectors: 'Pharmacie · opticien · santé', description: 'Bleu net et rassurant, numéro client en tête.', layout: 'top', pattern: 'dots', backgroundEnd: '#D6E6F7', palette: { background: '#EAF2FB', foreground: '#10243E', label: '#2F6FB2', accent: '#2F6FB2' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['accountName', 'offer'], auxiliary: ['reward'], back: ['establishment', 'accountId', 'offer'] } },
  { id: 'apple-theme-garage', name: 'Garage', sectors: 'Lavage auto · garage · station', description: 'Ardoise et orange, lavages jusqu’au gratuit.', layout: 'band', pattern: 'grid', backgroundEnd: '#434C5E', palette: { background: '#2E3440', foreground: '#FFFFFF', label: '#FF8A3D', accent: '#FF8A3D' }, fields: { header: ['accountId'], primary: ['visits'], secondary: ['accountName', 'reward'], auxiliary: ['points'], back: ['establishment', 'visits', 'reward'] } },
  { id: 'apple-theme-bonbon', name: 'Bonbon', sectors: 'Jouets · enfants · animalerie', description: 'Ludique et coloré, récompense en vedette.', layout: 'band', pattern: 'dots', backgroundEnd: '#9B6FE0', palette: { background: '#6C4AB6', foreground: '#FFFFFF', label: '#FFD6F5', accent: '#FFB3E6' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'visits'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'points'] } },
  { id: 'apple-theme-flora', name: 'Flora', sectors: 'Fleuriste · décoration · librairie', description: 'Sauge douce, vagues et carte membre.', layout: 'top', pattern: 'waves', backgroundEnd: '#C9D6BC', palette: { background: '#DDE5D3', foreground: '#22301F', label: '#5E7B4F', accent: '#7E9C6B' }, fields: { header: ['tier'], primary: ['accountName'], secondary: ['points', 'reward'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'tier'] } },
  { id: 'apple-theme-aurore', name: 'Aurore', sectors: 'Spa · institut · bien-être', description: 'Lueurs boréales en bas de carte.', layout: 'top', pattern: 'none', effect: 'aurore', backgroundEnd: '#151B3D', palette: { background: '#0B1026', foreground: '#FFFFFF', label: '#6FF3DC', accent: '#6FF3DC' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-neon-rose', name: 'Néon rose', sectors: 'Beauté · ongles · bar', description: 'Ligne de néon rose lumineuse.', layout: 'top', pattern: 'none', effect: 'neon', backgroundEnd: '#241032', palette: { background: '#12081A', foreground: '#FFF4FB', label: '#FF4FB8', accent: '#FF4FB8' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-braise', name: 'Braise', sectors: 'Grill · pizzeria · restaurant', description: 'Lueur chaude qui monte du bas.', layout: 'top', pattern: 'none', effect: 'halo', backgroundEnd: '#2A140D', palette: { background: '#160B08', foreground: '#FFF5EE', label: '#FF8A3D', accent: '#FF8A3D' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-damier', name: 'Damier', sectors: 'Barbier · garage · snack', description: 'Carreaux dorés en bas de carte.', layout: 'top', pattern: 'none', effect: 'damier', backgroundEnd: '#1D242B', palette: { background: '#101418', foreground: '#FFFFFF', label: '#F4C84A', accent: '#F4C84A' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-zellige-nuit', name: 'Zellige de nuit', sectors: 'Riad · hammam · salon de thé', description: 'Carreaux marocains sur bleu nuit.', layout: 'top', pattern: 'none', effect: 'zellige', backgroundEnd: '#143560', palette: { background: '#0C2340', foreground: '#FFF9EC', label: '#E9B955', accent: '#E9B955' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-projecteurs', name: 'Projecteurs', sectors: 'Club · salle de sport · événement', description: 'Faisceaux de lumière dorés.', layout: 'top', pattern: 'none', effect: 'faisceaux', backgroundEnd: '#1C1B24', palette: { background: '#0E0E12', foreground: '#FFFFFF', label: '#FFD66B', accent: '#FFD66B' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-velours', name: 'Velours', sectors: 'Boutique · bijouterie · parfumerie', description: 'Losanges dorés sur prune.', layout: 'top', pattern: 'none', effect: 'losanges', backgroundEnd: '#43154A', palette: { background: '#2A0A2E', foreground: '#FFF6FD', label: '#F3C98B', accent: '#F3C98B' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
  { id: 'apple-theme-lagune', name: 'Lagune', sectors: 'Piscine · bar à jus · glacier', description: 'Néon bleu sur fond marin.', layout: 'top', pattern: 'waves', effect: 'neon', backgroundEnd: '#073A47', palette: { background: '#04222B', foreground: '#F0FDFF', label: '#37E0FF', accent: '#37E0FF' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'offer'] } },
];

/** Renders an Apple template with the full-size KELYANI pass card (WalletPassCard). */
export function appleTemplateAsPassTemplate(template: AppleWalletTemplate): CardCategoryTemplate {
  const { palette } = template;
  const light = googleWalletTextColor(palette.background) !== '#FFFFFF';
  return {
    id: template.id,
    name: template.name,
    category: template.sectors,
    background: palette.background,
    backgroundEnd: template.backgroundEnd,
    accent: palette.accent,
    text: palette.foreground,
    layout: template.layout,
    pattern: template.pattern,
    effect: template.effect,
    light,
  };
}

/** PassKit expects colours as `rgb(r, g, b)` strings in pass.json. */
export function toPassKitColor(hex: string): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#000000';
  const [r, g, b] = [1, 3, 5].map(offset => Number.parseInt(clean.slice(offset, offset + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Colours to write in pass.json for a template. */
export function getAppleWalletPassColors(template: AppleWalletTemplate) {
  const { palette } = template;
  return {
    backgroundColor: toPassKitColor(palette.background),
    foregroundColor: toPassKitColor(palette.foreground),
    labelColor: toPassKitColor(palette.label),
  };
}

export function getAppleWalletTemplate(id: string) {
  return APPLE_WALLET_TEMPLATES.find(template => template.id === id) ?? APPLE_WALLET_TEMPLATES[0];
}

export function getGoogleWalletTemplate(id: string) {
  return GOOGLE_WALLET_TEMPLATES.find(template => template.id === id) ?? GOOGLE_WALLET_TEMPLATES[0];
}

export const APPLE_WALLET_FIELD_LABELS: Record<AppleWalletField, string> = {
  accountName: 'Membre',
  accountId: 'Numéro membre',
  points: 'Points',
  visits: 'Visites',
  reward: 'Prochaine récompense',
  tier: 'Niveau',
  establishment: 'Établissement',
  offer: 'Avantage actif',
};


function hasChromaticColor(hexColor: string): boolean {
  const channels = [1, 3, 5].map(offset => Number.parseInt(hexColor.slice(offset, offset + 2), 16));
  const maximum = Math.max(...channels);
  const minimum = Math.min(...channels);
  return maximum > 0 && (maximum - minimum) / maximum >= 0.18;
}

/** Keep card copy and decorative accents neutral on dark surfaces. */
export function normalizeNardoCardColor(value: unknown, fallback = '#686D76'): string {
  const candidate = typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
    ? value.toUpperCase()
    : fallback;
  return hasChromaticColor(candidate) ? '#686D76' : candidate;
}

/** Card backgrounds stay neutral; the historic light surface becomes absolute black. */
export function normalizeNardoBackgroundColor(value: unknown, fallback = '#686D76'): string {
  const candidate = typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
    ? value.toUpperCase()
    : fallback;
  if (candidate === '#F7F7F3') return '#050505';
  return hasChromaticColor(candidate) ? '#686D76' : candidate;
}

/** Google Wallet background rule: any colour except blue-dominant ones (same as the publisher). */
export function normalizeGoogleWalletBackgroundColor(value: unknown, fallback = '#2B1A12'): string {
  const candidate = typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : fallback;
  const red = Number.parseInt(candidate.slice(1, 3), 16);
  const green = Number.parseInt(candidate.slice(3, 5), 16);
  const blue = Number.parseInt(candidate.slice(5, 7), 16);
  return blue - red >= 35 && blue - green >= 35 ? '#686D76' : candidate;
}

/** Text colour Google Wallet picks on a given background: dark on light colours, white otherwise. */
export function googleWalletTextColor(background: string): string {
  const channel = (index: number) => {
    const value = Number.parseInt(background.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.36 ? '#1F1F1F' : '#FFFFFF';
}
