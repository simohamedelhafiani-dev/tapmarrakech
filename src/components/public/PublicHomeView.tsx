import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { ArrowRight, ChevronRight, ExternalLink, Gift, Instagram, MapPin, MessageCircle, Phone, Sparkles, Star } from 'lucide-react';
import LegalLinks from '@/components/LegalLinks';
import { PUBLIC_MENU_FONTS_URL } from '@/components/menu/publicMenuStyle';
import { PAGE_THEME_FONTS, pageThemeVars, type PageTheme } from '@/lib/pageThemes';

export type PublicHomePromotion = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  normal_price: number | null;
  promo_price: number | null;
};

type Props = {
  theme: PageTheme;
  name: string;
  logoUrl?: string | null;
  tagline?: string;
  rating?: number | null;
  reviewCount?: number | null;
  showMenu: boolean;
  onOpenMenu?: () => void;
  showReviews: boolean;
  onOpenReviews?: () => void;
  whatsapp?: string;
  phone?: string;
  directionsUrl?: string;
  city?: string;
  wifiSlot?: ReactNode;
  promotions?: PublicHomePromotion[];
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  website?: string;
  /** Dashboard preview: links do nothing. */
  preview?: boolean;
};

const FONT_LINK_ID = 'kelyani-public-menu-fonts';

function useThemeFonts(theme: PageTheme) {
  useEffect(() => {
    if (theme.font === 'display' || theme.font === 'sans') return;
    if (document.getElementById(FONT_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = PUBLIC_MENU_FONTS_URL;
    document.head.appendChild(link);
  }, [theme.font]);
}

export function titleStyle(theme: PageTheme): { className: string; style: CSSProperties } {
  const family = PAGE_THEME_FONTS[theme.font];
  if (!family) return { className: 'font-display font-semibold', style: {} };
  if (theme.font === 'bold') return { className: 'uppercase', style: { fontFamily: family, letterSpacing: '0.01em' } };
  if (theme.font === 'sans') return { className: 'font-extrabold', style: { fontFamily: family, letterSpacing: '-0.02em' } };
  return { className: 'font-semibold', style: { fontFamily: family } };
}

function Tile({ theme, icon, title, subtitle, onClick, href, preview }: { theme: PageTheme; icon: ReactNode; title: string; subtitle: string; onClick?: () => void; href?: string; preview?: boolean }) {
  const list = theme.tiles === 'list';
  const className = list
    ? 'flex min-h-[64px] w-full items-center gap-3.5 border border-[var(--pt-border)] bg-[var(--pt-surface)] px-4 py-3 text-left text-[var(--pt-text)] transition active:scale-[0.99]'
    : 'flex min-h-[112px] flex-col gap-2 border border-[var(--pt-border)] bg-[var(--pt-surface)] p-4 text-left text-[var(--pt-text)] transition active:scale-[0.98]';
  const content = list ? (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--pt-field)] text-[var(--pt-accent)]" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{title}</span>
        <span className="block truncate text-xs text-[var(--pt-muted)]">{subtitle}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-[var(--pt-muted)]" aria-hidden="true" />
    </>
  ) : (
    <>
      <span className="text-[var(--pt-accent)]" aria-hidden="true">{icon}</span>
      <span className="text-[15px] font-bold">{title}</span>
      <span className="truncate text-xs text-[var(--pt-muted)]">{subtitle}</span>
    </>
  );
  const style = { borderRadius: 'var(--pt-radius)' };
  if (href && !preview) {
    const external = href.startsWith('http');
    return <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined} className={className} style={style}>{content}</a>;
  }
  return <button type="button" onClick={preview ? undefined : onClick} className={className} style={style}>{content}</button>;
}

export default function PublicHomeView(props: Props) {
  const { theme, name, logoUrl, tagline, rating, reviewCount, preview } = props;
  useThemeFonts(theme);
  const title = titleStyle(theme);
  const centered = theme.header === 'centered';
  const promotions = props.promotions ?? [];
  const socials = [
    props.instagram && { key: 'ig', label: 'Instagram', href: props.instagram, icon: <Instagram size={19} /> },
    props.facebook && { key: 'fb', label: 'Facebook', href: props.facebook, icon: <span className="text-sm font-bold">f</span> },
    props.tiktok && { key: 'tt', label: 'TikTok', href: props.tiktok, icon: <span className="text-sm font-bold">♪</span> },
    props.website && { key: 'web', label: 'Site internet', href: props.website.startsWith('http') ? props.website : `https://${props.website}`, icon: <ExternalLink size={18} /> },
  ].filter(Boolean) as { key: string; label: string; href: string; icon: ReactNode }[];

  const logo = (size: 'lg' | 'sm') => {
    const box = size === 'lg' ? 'h-24 w-24 rounded-[26px] border-4' : 'h-14 w-14 rounded-[16px] border';
    return logoUrl ? (
      <div className={`flex ${box} items-center justify-center border-[var(--pt-bg)] bg-[var(--pt-surface)] p-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.16)]`}>
        <img src={logoUrl} alt={name} className="h-full w-full rounded-[12px] object-contain" />
      </div>
    ) : (
      <div className={`grid ${box} place-items-center border-[var(--pt-bg)] bg-[var(--pt-surface)] text-[var(--pt-accent)] shadow-[0_10px_24px_rgba(0,0,0,0.16)] ${size === 'lg' ? 'text-4xl' : 'text-2xl'} ${title.className}`} style={title.style}>
        {name?.[0] || 'E'}
      </div>
    );
  };

  const ratingChip = (rating || reviewCount) ? (
    <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--pt-border)] bg-[var(--pt-surface)] px-3 py-1.5 text-xs font-semibold">
      <Star size={13} fill="#E0A82E" className="text-[#E0A82E]" aria-hidden="true" />
      {rating ? Number(rating).toFixed(1).replace('.', ',') : 'Google'}
      {reviewCount ? <span className="font-normal text-[var(--pt-muted)]">· {reviewCount} avis Google</span> : null}
    </div>
  ) : null;

  return (
    <div className="min-h-full bg-[var(--pt-bg)] text-[var(--pt-text)]" style={pageThemeVars(theme)}>
      {theme.header === 'minimal' || !theme.cover ? (
        <section className="px-5 pt-8">
          <div className="flex items-center gap-3.5">
            {logo('sm')}
            <div className="min-w-0">
              <h1 className={`text-[28px] leading-tight ${title.className}`} style={title.style}>{name}</h1>
              {tagline && <p className="mt-0.5 text-sm leading-5 text-[var(--pt-muted)]">{tagline}</p>}
            </div>
          </div>
          {ratingChip}
        </section>
      ) : (
        <section className={centered ? 'text-center' : ''}>
          <div className={centered ? 'h-32' : 'h-36'} style={{ background: `linear-gradient(160deg, ${theme.cover[0]} 0%, ${theme.cover[1]} 100%)` }} aria-hidden="true" />
          <div className={`relative -mt-12 px-5 ${centered ? 'flex flex-col items-center' : ''}`}>
            {logo('lg')}
            <h1 className={`mt-4 text-[32px] leading-tight ${title.className}`} style={title.style}>{name}</h1>
            {tagline && <p className="mt-1 text-sm leading-5 text-[var(--pt-muted)]">{tagline}</p>}
            {ratingChip}
          </div>
        </section>
      )}

      <main className="space-y-3 px-5 pt-6">
        {props.showMenu && (
          <button
            type="button"
            onClick={preview ? undefined : props.onOpenMenu}
            className="flex w-full items-center justify-between gap-4 bg-[var(--pt-primary)] p-5 text-left text-[var(--pt-on-primary)] shadow-[0_18px_36px_rgba(0,0,0,0.18)] transition active:scale-[0.99]"
            style={{ borderRadius: `calc(var(--pt-radius) + 4px)` }}
          >
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] opacity-80">Bienvenue</span>
              <span className={`mt-1 block text-[26px] leading-tight ${title.className}`} style={title.style}>Voir le menu</span>
            </span>
            <ArrowRight size={26} aria-hidden="true" />
          </button>
        )}

        {props.wifiSlot}

        <div className={theme.tiles === 'list' ? 'space-y-2.5' : 'grid grid-cols-2 gap-2.5'}>
          {props.showReviews && <Tile theme={theme} preview={preview} icon={<Star size={21} />} title="Donner un avis" subtitle="30 secondes" onClick={props.onOpenReviews} />}
          {props.whatsapp && <Tile theme={theme} preview={preview} icon={<MessageCircle size={21} />} title="WhatsApp" subtitle="Réserver, commander" href={`https://wa.me/${props.whatsapp.replace(/\D/g, '')}`} />}
          {props.phone && <Tile theme={theme} preview={preview} icon={<Phone size={21} />} title="Appeler" subtitle={props.phone} href={`tel:${props.phone}`} />}
          {props.directionsUrl && <Tile theme={theme} preview={preview} icon={<MapPin size={21} />} title="Itinéraire" subtitle={props.city || 'Nous trouver'} href={props.directionsUrl} />}
        </div>

        {promotions.length > 0 && (
          <section className="pt-2">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-[var(--pt-accent)]">Offres du moment</p>
                <h2 className={`mt-1 text-2xl ${title.className}`} style={title.style}>Nos promotions</h2>
              </div>
              <Sparkles size={19} className="text-[var(--pt-accent)]" />
            </div>
            <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 scrollbar-hide">
              {promotions.map(promotion => (
                <article key={promotion.id} className="min-w-[290px] overflow-hidden border border-[var(--pt-border)] bg-[var(--pt-surface)] shadow-lg" style={{ borderRadius: `calc(var(--pt-radius) + 6px)` }}>
                  {promotion.image_url ? (
                    <img src={promotion.image_url} alt={promotion.name} className="h-44 w-full object-cover" />
                  ) : (
                    <div className="grid h-32 place-items-center bg-[var(--pt-field)] text-[var(--pt-muted)]"><Gift size={30} /></div>
                  )}
                  <div className="p-4">
                    <h3 className={`text-xl ${title.className}`} style={title.style}>{promotion.name}</h3>
                    {promotion.description && <p className="mt-1 text-xs leading-5 text-[var(--pt-muted)]">{promotion.description}</p>}
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <span className="inline-flex rounded-full bg-[var(--pt-primary)] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-[var(--pt-on-primary)]">Offre exclusive</span>
                      {promotion.promo_price !== null && (
                        <div className="text-right">
                          {promotion.normal_price !== null && <p className="text-[10px] text-[var(--pt-muted)] line-through">{Number(promotion.normal_price).toLocaleString('fr-FR')} MAD</p>}
                          <p className="text-lg font-bold text-[var(--pt-accent)]">{Number(promotion.promo_price).toLocaleString('fr-FR')} MAD</p>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {socials.length > 0 && (
          <section className="pt-7 text-center">
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--pt-border)]" />
              <span className="text-xs font-semibold text-[var(--pt-muted)]">Suivez-nous</span>
              <div className="h-px flex-1 bg-[var(--pt-border)]" />
            </div>
            <div className="mt-4 flex justify-center gap-3">
              {socials.map(social => (
                <a
                  key={social.key}
                  href={preview ? undefined : social.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={social.label}
                  className="grid h-11 w-11 place-items-center rounded-full bg-[var(--pt-primary)] text-[var(--pt-on-primary)]"
                >
                  {social.icon}
                </a>
              ))}
            </div>
          </section>
        )}

        <footer className="pb-4 pt-6 text-center">
          <div className="flex items-center justify-center gap-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--pt-muted)] opacity-70">
            <div className="h-px w-12 bg-[var(--pt-border)]" />
            <span>Propulsé par <strong>Kelyani</strong></span>
            <div className="h-px w-12 bg-[var(--pt-border)]" />
          </div>
          {!preview && <LegalLinks className="mt-3 text-[var(--pt-muted)]" />}
        </footer>
      </main>
    </div>
  );
}
