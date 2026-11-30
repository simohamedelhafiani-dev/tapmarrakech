// Looks for the public establishment page (/p/:slug home). Stored in
// establishments.theme_config.page_theme. Applied through CSS variables (--pt-*).

import type { CSSProperties } from 'react';

export type PageThemeHeader = 'cover' | 'centered' | 'minimal';
export type PageThemeFont = 'display' | 'serif' | 'sans' | 'bold';

export type PageTheme = {
  id: string;
  name: string;
  sector: string;
  description: string;
  dark: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  field: string;
  cover: [string, string] | null;
  header: PageThemeHeader;
  tiles: 'grid' | 'list';
  font: PageThemeFont;
  radius: number;
};

type Colors = Omit<PageTheme, 'id' | 'name' | 'sector' | 'description' | 'header' | 'tiles' | 'font' | 'radius'>;
type Layout = Pick<PageTheme, 'header' | 'tiles' | 'font' | 'radius'>;

const make = (id: string, name: string, sector: string, description: string, colors: Colors, layout: Layout): PageTheme => ({
  id, name, sector, description, ...colors, ...layout,
});

export const DEFAULT_PAGE_THEME_ID = 'kelyani';

export const PAGE_THEMES: PageTheme[] = [
  make('kelyani', 'Kelyani Chocolat', 'Tous commerces', 'Le style d’origine : crème et chocolat.', {
    dark: false, bg: '#F4EBDD', surface: '#FBF7F0', border: '#E6D9C4', text: '#2B1A12', muted: '#6B5444',
    primary: '#4A2C1D', onPrimary: '#FBF7F0', accent: '#4A2C1D', field: '#EFE4D2', cover: ['#6B4A36', '#2B1A12'],
  }, { header: 'cover', tiles: 'grid', font: 'display', radius: 20 }),
  make('riad', 'Riad Terracotta', 'Restaurant, riad, hôtel', 'Terre cuite et sable, chaleur marocaine.', {
    dark: false, bg: '#F6EEE1', surface: '#FCF7EF', border: '#E4D3BA', text: '#2E1D14', muted: '#6E5545',
    primary: '#9A4A2A', onPrimary: '#FFF8EF', accent: '#9A4A2A', field: '#F0E2CE', cover: ['#C07A4E', '#6E3420'],
  }, { header: 'centered', tiles: 'grid', font: 'serif', radius: 18 }),
  make('noir-or', 'Noir & Or', 'Lounge, gastronomie, bijoux', 'Fond noir et touches dorées, très haut de gamme.', {
    dark: true, bg: '#14110D', surface: '#1F1A14', border: '#3A3024', text: '#F5EBDA', muted: '#B9A88C',
    primary: '#D6B56D', onPrimary: '#14110D', accent: '#D6B56D', field: '#2A231A', cover: ['#3A2E1E', '#0C0A07'],
  }, { header: 'centered', tiles: 'list', font: 'serif', radius: 16 }),
  make('minimal', 'Minimal Blanc', 'Tous commerces', 'Blanc et noir, net et moderne.', {
    dark: false, bg: '#FFFFFF', surface: '#F6F6F5', border: '#E7E7E5', text: '#111111', muted: '#6B6B6B',
    primary: '#111111', onPrimary: '#FFFFFF', accent: '#111111', field: '#EFEFEE', cover: null,
  }, { header: 'minimal', tiles: 'list', font: 'sans', radius: 14 }),
  make('street', 'Street Orange', 'Burger, tacos, food truck', 'Noir et orange, gros titres percutants.', {
    dark: true, bg: '#141210', surface: '#211C18', border: '#332B24', text: '#F6EFE6', muted: '#B8AA9A',
    primary: '#FF7A1A', onPrimary: '#141210', accent: '#FF7A1A', field: '#2A241F', cover: ['#FF7A1A', '#8A2D00'],
  }, { header: 'cover', tiles: 'grid', font: 'bold', radius: 18 }),
  make('cafe', 'Café Crème', 'Café, brunch, boulangerie', 'Crème et caramel, doux et gourmand.', {
    dark: false, bg: '#FFF8EF', surface: '#FFFFFF', border: '#F0E1CD', text: '#2A1C12', muted: '#7A5E48',
    primary: '#8A5226', onPrimary: '#FFF8EF', accent: '#8A5226', field: '#F6E7D3', cover: ['#D9A066', '#7A4520'],
  }, { header: 'cover', tiles: 'grid', font: 'display', radius: 24 }),
  make('rose', 'Rose Poudré', 'Beauté, ongles, cils', 'Rose tendre et vieux rose, élégant.', {
    dark: false, bg: '#FBF0EE', surface: '#FFF9F8', border: '#EED6D2', text: '#3A2326', muted: '#80636A',
    primary: '#94545D', onPrimary: '#FFF9F8', accent: '#94545D', field: '#F4E0DC', cover: ['#E3B3AC', '#94545D'],
  }, { header: 'centered', tiles: 'grid', font: 'serif', radius: 22 }),
  make('spa', 'Sauge Zen', 'Spa, massage, yoga', 'Vert sauge apaisant, beaucoup d’air.', {
    dark: false, bg: '#EEF2EC', surface: '#F8FAF6', border: '#D5DFD3', text: '#1D2B26', muted: '#5C6E67',
    primary: '#2F5141', onPrimary: '#F3F7F2', accent: '#2F5141', field: '#E1E9DE', cover: ['#8FAA94', '#2F5141'],
  }, { header: 'centered', tiles: 'list', font: 'serif', radius: 20 }),
  make('barber', 'Barber Nuit', 'Coiffeur, barbier, tattoo', 'Bleu nuit et laiton, caractère affirmé.', {
    dark: true, bg: '#0F1620', surface: '#18212D', border: '#283445', text: '#EEF1F5', muted: '#9AA6B6',
    primary: '#C9A36A', onPrimary: '#0F1620', accent: '#C9A36A', field: '#1F2A38', cover: ['#2A3A50', '#070B10'],
  }, { header: 'cover', tiles: 'list', font: 'bold', radius: 14 }),
  make('ocean', 'Océan', 'Poisson, plage, surf', 'Bleu océan frais et lumineux.', {
    dark: false, bg: '#EEF5F8', surface: '#FAFDFE', border: '#D3E4EC', text: '#10283A', muted: '#55707F',
    primary: '#1F6C86', onPrimary: '#F2FAFD', accent: '#1F6C86', field: '#DEEDF3', cover: ['#4FA3C4', '#123B52'],
  }, { header: 'cover', tiles: 'grid', font: 'sans', radius: 22 }),
  make('olive', 'Olive Healthy', 'Healthy, jus, épicerie fine', 'Vert olive naturel et frais.', {
    dark: false, bg: '#F3F6EC', surface: '#FCFDF8', border: '#DCE4CB', text: '#1F2A17', muted: '#62704F',
    primary: '#4F7A2E', onPrimary: '#F8FBF3', accent: '#4F7A2E', field: '#E5ECD7', cover: ['#9DB86B', '#3F5A26'],
  }, { header: 'cover', tiles: 'grid', font: 'sans', radius: 24 }),
  make('lavande', 'Lavande Boutique', 'Boutique, parfum, cadeaux', 'Lavande et prune, chic et doux.', {
    dark: false, bg: '#F4F1F8', surface: '#FCFBFE', border: '#E0D9EC', text: '#251D38', muted: '#6C6283',
    primary: '#4B3A80', onPrimary: '#F8F6FD', accent: '#4B3A80', field: '#E9E3F3', cover: ['#A898CF', '#3E2F6B'],
  }, { header: 'centered', tiles: 'grid', font: 'display', radius: 20 }),
];

const BY_ID = new Map(PAGE_THEMES.map(theme => [theme.id, theme]));

export function resolvePageTheme(themeConfig: unknown): PageTheme {
  const id = themeConfig && typeof themeConfig === 'object' ? (themeConfig as { page_theme?: unknown }).page_theme : undefined;
  return (typeof id === 'string' && BY_ID.get(id)) || BY_ID.get(DEFAULT_PAGE_THEME_ID)!;
}

/** CSS variables consumed by the public page home (bg-[var(--pt-surface)] etc.). */
export function pageThemeVars(theme: PageTheme): CSSProperties {
  return {
    '--pt-bg': theme.bg,
    '--pt-surface': theme.surface,
    '--pt-border': theme.border,
    '--pt-text': theme.text,
    '--pt-muted': theme.muted,
    '--pt-primary': theme.primary,
    '--pt-on-primary': theme.onPrimary,
    '--pt-accent': theme.accent,
    '--pt-field': theme.field,
    '--pt-radius': `${theme.radius}px`,
  } as CSSProperties;
}

export const PAGE_THEME_FONTS: Record<PageThemeFont, string | undefined> = {
  display: undefined,
  serif: "'Cormorant Garamond', Georgia, serif",
  sans: "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
  bold: "Anton, Impact, 'Arial Narrow', sans-serif",
};
