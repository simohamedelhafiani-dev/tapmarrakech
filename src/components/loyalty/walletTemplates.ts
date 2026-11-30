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
  artwork: 'ribbon' | 'stack' | 'grid' | 'barcode' | 'reward' | 'monogram' | 'arch' | 'editorial' | 'zellige';
  /**
   * Ready-made PassKit colours (backgroundColor / foregroundColor / labelColor) plus the
   * strip accent. Templates without a palette use the establishment's wallet colours.
   */
  palette?: AppleWalletPalette;
  fields: {
    header: AppleWalletField[];
    primary: AppleWalletField[];
    secondary: AppleWalletField[];
    auxiliary: AppleWalletField[];
    back: AppleWalletField[];
  };
};

// Each preset maps to the native PassKit storeCard field groups. The artwork key
// selects the strip composition in the editor preview; these are not color-only skins.
export const APPLE_WALLET_TEMPLATES: AppleWalletTemplate[] = [
  { id: 'apple-ledger', name: 'Solde éditorial', description: 'Solde en champ principal, récompense et identifiant sur la face.', artwork: 'editorial', fields: { header: ['accountId'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['tier'], back: ['establishment', 'reward', 'accountId'] } },
  { id: 'apple-visit-stamps', name: 'Carnet de visites', description: 'Progression de visites au premier plan avec objectif et cadeau.', artwork: 'stack', fields: { header: ['visits'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['accountId'], back: ['establishment', 'visits', 'reward'] } },
  { id: 'apple-member-pass', name: 'Membre signature', description: 'Nom du membre en grand, solde et niveau en champs de soutien.', artwork: 'monogram', fields: { header: ['tier'], primary: ['accountName'], secondary: ['points', 'accountId'], auxiliary: ['reward'], back: ['establishment', 'accountId', 'tier'] } },
  { id: 'apple-scan-card', name: 'Scan express', description: 'Identifiant compact et champs caisse alignés pour une lecture rapide.', artwork: 'barcode', fields: { header: ['accountId'], primary: ['points'], secondary: ['tier', 'reward'], auxiliary: ['visits'], back: ['establishment', 'accountId', 'reward'] } },
  { id: 'apple-reward-card', name: 'Récompense proche', description: 'Récompense prioritaire, solde et seuil de progression sur la face.', artwork: 'reward', fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'visits'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'points'] } },
  { id: 'apple-tier-card', name: 'Niveau fidélité', description: 'Niveau dans l’en-tête, nom au centre et statut dans les champs secondaires.', artwork: 'ribbon', fields: { header: ['tier'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['accountId'], back: ['establishment', 'tier', 'reward'] } },
  { id: 'apple-offer-card', name: 'Avantage membre', description: 'Offre active mise en avant et solde visible sans ouvrir le verso.', artwork: 'arch', fields: { header: ['offer'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['tier'], back: ['establishment', 'offer', 'reward'] } },
  { id: 'apple-venue-card', name: 'Établissement', description: 'Nom du commerce en tête, solde principal et coordonnées au verso.', artwork: 'grid', fields: { header: ['establishment'], primary: ['points'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'accountId'] } },
  // Ready-to-use themed passes: colours are set by the template, so a business can pick one
  // today and the same PassKit colours are reused once the Pass Type ID certificate is live.
  { id: 'apple-theme-signature', name: 'Signature KELYANI', description: 'Chocolat et cuivre · solde en vedette, idéal café et pâtisserie.', artwork: 'editorial', palette: { background: '#2B1A12', foreground: '#FFFFFF', label: '#D9A066', accent: '#D9A066' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['tier'], back: ['establishment', 'reward', 'accountId'] } },
  { id: 'apple-theme-onyx', name: 'Onyx', description: 'Noir profond · nom du membre en grand, style lounge et barbier.', artwork: 'monogram', palette: { background: '#0B0B0C', foreground: '#FFFFFF', label: '#A1A1A6', accent: '#E8E8EA' }, fields: { header: ['tier'], primary: ['accountName'], secondary: ['points', 'accountId'], auxiliary: ['reward'], back: ['establishment', 'accountId', 'tier'] } },
  { id: 'apple-theme-ivoire', name: 'Ivoire', description: 'Clair et chic · récompense en avant, parfait pour spa et beauté.', artwork: 'arch', palette: { background: '#F6F1E7', foreground: '#1F1F1F', label: '#A9864E', accent: '#A9864E' }, fields: { header: ['points'], primary: ['reward'], secondary: ['accountName', 'visits'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'points'] } },
  { id: 'apple-theme-terracotta', name: 'Terracotta', description: 'Marrakech · motif zellige et carnet de visites, riads et restaurants.', artwork: 'zellige', palette: { background: '#A8492A', foreground: '#FFFFFF', label: '#FFE3C7', accent: '#FFE3C7' }, fields: { header: ['visits'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['accountId'], back: ['establishment', 'visits', 'reward'] } },
  { id: 'apple-theme-bordeaux', name: 'Bordeaux', description: 'Chaleureux · solde et niveau, pour restaurants gastronomiques.', artwork: 'ribbon', palette: { background: '#5A1622', foreground: '#FFFFFF', label: '#F2C46D', accent: '#F2C46D' }, fields: { header: ['tier'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['accountId'], back: ['establishment', 'tier', 'reward'] } },
  { id: 'apple-theme-foret', name: 'Forêt', description: 'Naturel · solde éditorial, épiceries fines et concept stores.', artwork: 'editorial', palette: { background: '#1E4A35', foreground: '#FFFFFF', label: '#CFE8A9', accent: '#CFE8A9' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['accountName', 'reward'], auxiliary: ['tier'], back: ['establishment', 'reward', 'accountId'] } },
  { id: 'apple-theme-lagon', name: 'Lagon', description: 'Frais · offre active mise en avant, bars à jus et piscines.', artwork: 'arch', palette: { background: '#16706F', foreground: '#FFFFFF', label: '#8BE7D8', accent: '#8BE7D8' }, fields: { header: ['offer'], primary: ['reward'], secondary: ['accountName', 'points'], auxiliary: ['tier'], back: ['establishment', 'offer', 'reward'] } },
  { id: 'apple-theme-poudre', name: 'Rose poudré', description: 'Doux · membre en premier, salons et boutiques mode.', artwork: 'monogram', palette: { background: '#EBC9CC', foreground: '#1F1F1F', label: '#B94E68', accent: '#B94E68' }, fields: { header: ['tier'], primary: ['accountName'], secondary: ['points', 'accountId'], auxiliary: ['reward'], back: ['establishment', 'accountId', 'tier'] } },
  { id: 'apple-theme-moutarde', name: 'Moutarde', description: 'Énergique · scan express en caisse, fast-food et snacks.', artwork: 'barcode', palette: { background: '#E3A92B', foreground: '#1F1A12', label: '#5A3A0A', accent: '#1F1A12' }, fields: { header: ['accountId'], primary: ['points'], secondary: ['tier', 'reward'], auxiliary: ['visits'], back: ['establishment', 'accountId', 'reward'] } },
  { id: 'apple-theme-or-noir', name: 'Or noir', description: 'Prestige · niveau fidélité et établissement, hôtels et clubs.', artwork: 'grid', palette: { background: '#141110', foreground: '#FFFFFF', label: '#E8C57E', accent: '#E8C57E' }, fields: { header: ['establishment'], primary: ['points'], secondary: ['accountName', 'tier'], auxiliary: ['accountId'], back: ['establishment', 'reward', 'accountId'] } },
];

/** PassKit expects colours as `rgb(r, g, b)` strings in pass.json. */
export function toPassKitColor(hex: string): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#000000';
  const [r, g, b] = [1, 3, 5].map(offset => Number.parseInt(clean.slice(offset, offset + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Colours to write in pass.json for a template, falling back to the establishment's own colours. */
export function getAppleWalletPassColors(template: AppleWalletTemplate, fallback: { background: string; foreground: string; label: string }) {
  const palette = template.palette ?? { ...fallback, accent: fallback.label };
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
