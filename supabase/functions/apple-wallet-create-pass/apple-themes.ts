// Colours of the Apple Wallet cards offered in the Studio (mirrors APPLE_WALLET_TEMPLATES in
// src/components/loyalty/walletTemplates.ts): the pass takes the one the business chose.
import type { Palette } from './templates.ts';

const THEMES: Record<string, Palette> = {
  'apple-theme-signature': { background: '#2B1A12', backgroundEnd: '#5A3624', accent: '#D9A066', text: '#FFFFFF', pattern: 'rings' },
  'apple-theme-terracotta': { background: '#A8492A', backgroundEnd: '#C8693C', accent: '#FFE3C7', text: '#FFFFFF', pattern: 'zellige' },
  'apple-theme-bordeaux': { background: '#5A1622', backgroundEnd: '#6E1F2B', accent: '#F2C46D', text: '#FFFFFF', pattern: 'rays' },
  'apple-theme-fournil': { background: '#F3E2C3', backgroundEnd: '#E6C998', accent: '#C98A3C', text: '#3B2410', pattern: 'waves' },
  'apple-theme-ivoire': { background: '#F6F1E7', backgroundEnd: '#E9DFCB', accent: '#A9864E', text: '#1F1F1F', pattern: 'waves' },
  'apple-theme-poudre': { background: '#EBC9CC', backgroundEnd: '#F7E4E4', accent: '#B94E68', text: '#1F1F1F', pattern: 'dots' },
  'apple-theme-onyx': { background: '#0B0B0C', backgroundEnd: '#26262A', accent: '#E8E8EA', text: '#FFFFFF', pattern: 'grid' },
  'apple-theme-or-noir': { background: '#141110', backgroundEnd: '#2C2420', accent: '#E8C57E', text: '#FFFFFF', pattern: 'rings' },
  'apple-theme-atelier': { background: '#F4F4F2', backgroundEnd: '#E4E4E0', accent: '#111111', text: '#111111', pattern: 'grid' },
  'apple-theme-foret': { background: '#1E4A35', backgroundEnd: '#0F2E22', accent: '#CFE8A9', text: '#FFFFFF', pattern: 'waves' },
  'apple-theme-marche': { background: '#0F5C3A', backgroundEnd: '#167A4E', accent: '#FFD166', text: '#FFFFFF', pattern: 'dots' },
  'apple-theme-moutarde': { background: '#E3A92B', backgroundEnd: '#F0C455', accent: '#1F1A12', text: '#1F1A12', pattern: 'rays' },
  'apple-theme-lagon': { background: '#16706F', backgroundEnd: '#0E4A4F', accent: '#8BE7D8', text: '#FFFFFF', pattern: 'dots' },
  'apple-theme-energie': { background: '#121417', backgroundEnd: '#1F2A1A', accent: '#C6F432', text: '#FFFFFF', pattern: 'grid' },
  'apple-theme-clinique': { background: '#EAF2FB', backgroundEnd: '#D6E6F7', accent: '#2F6FB2', text: '#10243E', pattern: 'dots' },
  'apple-theme-garage': { background: '#2E3440', backgroundEnd: '#434C5E', accent: '#FF8A3D', text: '#FFFFFF', pattern: 'grid' },
  'apple-theme-bonbon': { background: '#6C4AB6', backgroundEnd: '#9B6FE0', accent: '#FFB3E6', text: '#FFFFFF', pattern: 'dots' },
  'apple-theme-flora': { background: '#DDE5D3', backgroundEnd: '#C9D6BC', accent: '#7E9C6B', text: '#22301F', pattern: 'waves' },
};

/**
 * The chosen Apple card, or null. "Signature" is what the Studio saves before any choice is made,
 * so it keeps following the colours of the card design instead of overriding them.
 */
export function appleThemeFor(wallet: unknown): Palette | null {
  const id = String(((wallet ?? {}) as Record<string, unknown>).appleTemplateId ?? '');
  return id === 'apple-theme-signature' ? null : THEMES[id] ?? null;
}
