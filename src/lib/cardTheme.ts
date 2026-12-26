import type { CSSProperties } from 'react';
// Same colour rules as the customer's iPhone card.
import { appleLook, lookFor } from '../../supabase/functions/apple-wallet-create-pass/templates.ts';

type Rgb = [number, number, number];

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, share: number) => a.map((v, i) => Math.round(v + (b[i] - v) * share)) as Rgb;
const luminance = (color: Rgb) => {
  const [r, g, b] = color.map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};
const readableOn = (color: Rgb): Rgb =>
  contrast(color, [255, 255, 255]) >= contrast(color, [17, 17, 17]) ? [255, 255, 255] : [17, 17, 17];

/** CSS variables of a public page, taken from the business's published card. */
export function cardTheme(templateId: string, config: unknown): CSSProperties {
  const look = appleLook(lookFor(templateId, config), config);
  const background = rgb(look.background);
  // Colours chosen by the business may be unreadable on their own background.
  const ink = contrast(rgb(look.text), background) >= 4.5 ? rgb(look.text) : readableOn(background);
  const surface = mix(background, ink, 0.06);
  const accent = contrast(rgb(look.accent), surface) >= 3 ? rgb(look.accent) : ink;
  const variables = {
    '--sc-bg': background,
    '--sc-bg-end': rgb(look.backgroundEnd),
    '--sc-surface': surface,
    '--sc-line': mix(background, ink, 0.18),
    '--sc-ink': ink,
    '--sc-accent': accent,
    '--sc-on-accent': readableOn(accent),
  };
  const color = (value: Rgb, alpha = 1) => `rgb(${value.join(' ')} / ${alpha})`;
  return {
    ...Object.fromEntries(Object.entries(variables).map(([name, value]) => [name, value.join(' ')])),
    // The site-wide stylesheet colours titles, labels and fields from these.
    '--ky-ink': color(ink),
    '--ky-ink-2': color(ink, 0.78),
    '--ky-ink-3': color(ink, 0.62),
    '--ky-emerald': color(accent),
    '--ky-line': color(ink, 0.24),
    '--ky-line-strong': color(ink, 0.22),
    '--ky-panel': color(background),
    '--ky-panel-raised': color(surface),
    '--fl-void': color(ink),
    '--sc-error': luminance(background) < 0.2 ? '252 165 165' : '185 28 28',
    '--sc-field': color(ink, 0.07),
    '--sc-field-line': color(ink, 0.3),
    '--ky-emerald-focus': color(accent),
    '--sc-scheme': luminance(background) < 0.2 ? 'dark' : 'light',
    colorScheme: luminance(background) < 0.2 ? 'dark' : 'light',
  } as CSSProperties;
}
