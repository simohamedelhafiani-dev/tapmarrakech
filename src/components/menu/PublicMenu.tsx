import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Search, UtensilsCrossed } from 'lucide-react';
import { onAccent, PUBLIC_MENU_FONTS_URL, type PublicMenuStyle } from './publicMenuStyle';

export type PublicMenuCategory = { id: string; name: string; description: string | null };
export type PublicMenuItem = { id: string; name: string; description: string | null; price: number; image_url: string | null };

type Props = {
  style: PublicMenuStyle;
  placeName: string;
  categories: PublicMenuCategory[];
  itemsByCategory: Record<string, PublicMenuItem[]>;
  navigation?: 'scroll' | 'book' | 'app';
  photoMode?: 'with_photos' | 'without_photos';
};

const FONT_LINK_ID = 'kelyani-public-menu-fonts';
const SERIF_RIAD = "'Cormorant Garamond', Georgia, serif";
const SERIF_CAFE = "'DM Serif Display', Georgia, serif";
const STREET = "Anton, Impact, 'Arial Narrow', sans-serif";
const SANS = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";
const FONTS = { street: STREET, riad: SERIF_RIAD, cafe: SERIF_CAFE, sans: SANS } as const;

function useMenuFonts() {
  useEffect(() => {
    if (document.getElementById(FONT_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = PUBLIC_MENU_FONTS_URL;
    document.head.appendChild(link);
  }, []);
}

const price = (value: number) => `${Number(value).toLocaleString('fr-FR')} MAD`;
const anchorId = (categoryId: string) => `menu-cat-${categoryId}`;

export default function PublicMenu({ style, placeName, categories, itemsByCategory, navigation = 'scroll', photoMode = 'with_photos' }: Props) {
  useMenuFonts();
  const showPhotos = photoMode === 'with_photos';
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const visible = useMemo(
    () => categories.filter(category => (itemsByCategory[category.id] ?? []).length > 0),
    [categories, itemsByCategory],
  );
  const [activeId, setActiveId] = useState(visible[0]?.id ?? '');

  useEffect(() => {
    if (!visible.length) return;
    setPage(current => Math.min(current, visible.length - 1));
    setActiveId(current => (visible.some(category => category.id === current) ? current : visible[0].id));
  }, [visible]);

  const search = query.trim().toLowerCase();
  const itemsFor = (categoryId: string) => {
    const items = itemsByCategory[categoryId] ?? [];
    if (!search) return items;
    return items.filter(item => `${item.name} ${item.description ?? ''}`.toLowerCase().includes(search));
  };

  const shown = search
    ? visible.filter(category => itemsFor(category.id).length > 0)
    : navigation === 'book'
      ? visible.slice(page, page + 1)
      : navigation === 'app'
        ? visible.filter(category => category.id === activeId)
        : visible;

  const pickCategory = (id: string) => {
    setActiveId(id);
    if (navigation === 'scroll') document.getElementById(anchorId(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const root: CSSProperties = { background: style.background, color: style.text };
  const display: CSSProperties = { fontFamily: FONTS[style.font] ?? SERIF_CAFE, fontWeight: style.font === 'sans' ? 800 : style.font === 'riad' ? 600 : undefined, letterSpacing: style.font === 'sans' ? '-0.02em' : undefined };

  if (!visible.length) {
    return (
      <div className="-mx-5 mt-6 px-5 py-16 text-center" style={root}>
        <UtensilsCrossed className="mx-auto" size={26} style={{ color: style.muted }} aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-semibold">Menu bientôt disponible</h1>
        <p className="mt-2 text-sm" style={{ color: style.muted }}>Le contenu apparaîtra ici dès qu’il sera ajouté.</p>
      </div>
    );
  }

  const chips = (
    <nav aria-label="Catégories du menu" className="sticky top-0 z-20 -mx-5 flex gap-2 overflow-x-auto px-5 py-3 scrollbar-hide" style={{ background: style.background }}>
      {visible.map(category => {
        const active = navigation !== 'book' && category.id === activeId;
        return (
          <button
            key={category.id}
            type="button"
            onClick={() => pickCategory(category.id)}
            className="min-h-[40px] shrink-0 rounded-full px-4 text-[13px] font-semibold transition"
            style={
              active
                ? { background: style.accent, color: onAccent(style.accent) }
                : { border: `1px solid ${style.line}`, color: style.text }
            }
          >
            {category.name}
          </button>
        );
      })}
    </nav>
  );

  const pager = navigation === 'book' && !search && (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button type="button" disabled={page === 0} onClick={() => setPage(p => Math.max(0, p - 1))} className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-4 text-xs font-semibold disabled:opacity-30" style={{ border: `1px solid ${style.muted}55` }}>
        <ChevronLeft size={14} aria-hidden="true" /> Précédent
      </button>
      <span className="text-xs font-bold" style={{ color: style.accent }}>Page {page + 1}/{visible.length}</span>
      <button type="button" disabled={page >= visible.length - 1} onClick={() => setPage(p => Math.min(visible.length - 1, p + 1))} className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-4 text-xs font-semibold disabled:opacity-30" style={{ border: `1px solid ${style.muted}55` }}>
        Suivant <ChevronRight size={14} aria-hidden="true" />
      </button>
    </div>
  );

  const searchBox = (
    <label className="mt-5 flex min-h-[48px] items-center gap-3 rounded-2xl px-4" style={{ background: style.field }}>
      <Search size={17} aria-hidden="true" style={{ color: style.muted }} />
      <input
        value={query}
        onChange={event => setQuery(event.target.value)}
        placeholder="Chercher un plat, une boisson…"
        aria-label="Rechercher dans le menu"
        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
        style={{ color: style.text }}
      />
    </label>
  );

  const empty = search && shown.length === 0 && (
    <p className="mt-10 text-center text-sm" style={{ color: style.muted }}>Aucun résultat pour « {query.trim()} ».</p>
  );

  /* ---------------------------------------------------------------- STREET */
  if (style.family === 'street') {
    const hero = !search && navigation === 'scroll' ? shown[0] && itemsFor(shown[0].id)[0] : undefined;
    return (
      <div className="-mx-5 mt-4 min-h-screen px-5 pb-12" style={root}>
        <header className="pt-6">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: style.accent }}>{placeName}</p>
          <h1 className="mt-1 text-[52px] uppercase leading-[0.95]" style={display}>Le menu</h1>
        </header>
        {searchBox}
        {chips}
        {pager}
        {empty}
        <div className="mt-4 space-y-9">
          {shown.map(category => {
            const items = itemsFor(category.id).filter(item => item !== hero);
            return (
              <section key={category.id} id={anchorId(category.id)} className="scroll-mt-20">
                <h2 className="text-[28px] uppercase leading-none" style={display}>{category.name}</h2>
                {category.description && <p className="mt-1 text-xs" style={{ color: style.muted }}>{category.description}</p>}
                {hero && category.id === shown[0]?.id && (
                  <article className="relative mt-4 overflow-hidden rounded-[22px]" style={{ background: style.surface }}>
                    {showPhotos && hero.image_url && <img src={hero.image_url} alt="" className="h-48 w-full object-cover" loading="lazy" />}
                    <div className="flex items-end justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <h3 className="text-2xl uppercase leading-tight" style={display}>{hero.name}</h3>
                        {hero.description && <p className="mt-1 text-xs leading-5" style={{ color: style.muted }}>{hero.description}</p>}
                      </div>
                      <span className="shrink-0 text-2xl" style={{ ...display, color: style.accent }}>{price(hero.price)}</span>
                    </div>
                  </article>
                )}
                <div className={showPhotos ? 'mt-4 grid grid-cols-2 gap-3' : 'mt-4 space-y-2'}>
                  {items.map(item =>
                    showPhotos ? (
                      <article key={item.id} className="overflow-hidden rounded-[18px]" style={{ background: style.surface }}>
                        {item.image_url ? (
                          <img src={item.image_url} alt="" className="aspect-[1.15] w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="grid aspect-[1.15] place-items-center" style={{ color: style.muted }}><UtensilsCrossed size={22} aria-hidden="true" /></div>
                        )}
                        <div className="p-3">
                          <h3 className="line-clamp-2 text-sm font-extrabold">{item.name}</h3>
                          {item.description && <p className="mt-1 line-clamp-2 text-[11px] leading-4" style={{ color: style.muted }}>{item.description}</p>}
                          <p className="mt-2 text-lg" style={{ ...display, color: style.accent }}>{price(item.price)}</p>
                        </div>
                      </article>
                    ) : (
                      <article key={item.id} className="flex items-start justify-between gap-4 rounded-2xl p-4" style={{ background: style.surface }}>
                        <div className="min-w-0">
                          <h3 className="font-extrabold">{item.name}</h3>
                          {item.description && <p className="mt-1 text-xs leading-5" style={{ color: style.muted }}>{item.description}</p>}
                        </div>
                        <span className="shrink-0 text-lg" style={{ ...display, color: style.accent }}>{price(item.price)}</span>
                      </article>
                    ),
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------- MINIMAL */
  if (style.family === 'minimal') {
    return (
      <div className="-mx-5 mt-4 min-h-screen px-6 pb-12" style={root}>
        <header className="pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: style.accent }}>{placeName}</p>
          <h1 className="mt-1 text-[40px] leading-none" style={display}>Nos tarifs</h1>
        </header>
        {searchBox}
        {chips}
        {pager}
        {empty}
        <div className="mt-4 space-y-9">
          {shown.map(category => (
            <section key={category.id} id={anchorId(category.id)} className="scroll-mt-20">
              <div className="flex items-center gap-3">
                <h2 className="shrink-0 text-[13px] font-bold uppercase tracking-[0.2em]" style={{ color: style.accent }}>{category.name}</h2>
                <span className="h-px flex-1" style={{ background: style.line }} aria-hidden="true" />
              </div>
              {category.description && <p className="mt-2 text-xs" style={{ color: style.muted }}>{category.description}</p>}
              <div className="mt-2">
                {itemsFor(category.id).map(item => (
                  <article key={item.id} className="flex items-center gap-3 border-b py-4 last:border-b-0" style={{ borderColor: style.line }}>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[16px] font-semibold leading-snug">{item.name}</h3>
                      {item.description && <p className="mt-0.5 line-clamp-2 text-[13px] leading-5" style={{ color: style.muted }}>{item.description}</p>}
                    </div>
                    {showPhotos && item.image_url && <img src={item.image_url} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" loading="lazy" />}
                    <span className="shrink-0 text-[15px] font-bold tabular-nums">{price(item.price)}</span>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------ GRID */
  if (style.family === 'grid') {
    return (
      <div className="-mx-5 mt-4 min-h-screen px-5 pb-12" style={root}>
        <header className="pt-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em]" style={{ color: style.muted }}>{placeName}</p>
          <h1 className="mt-1 text-[38px] leading-none" style={display}>Collection</h1>
        </header>
        {searchBox}
        {chips}
        {pager}
        {empty}
        <div className="mt-4 space-y-9">
          {shown.map(category => (
            <section key={category.id} id={anchorId(category.id)} className="scroll-mt-20">
              <div className="mb-3 flex items-end justify-between gap-3">
                <h2 className="text-[24px] leading-tight" style={display}>{category.name}</h2>
                <span className="text-[11px] font-semibold" style={{ color: style.muted }}>{itemsFor(category.id).length} article{itemsFor(category.id).length > 1 ? 's' : ''}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-5">
                {itemsFor(category.id).map(item => (
                  <article key={item.id}>
                    {showPhotos && item.image_url ? (
                      <img src={item.image_url} alt="" className="aspect-[4/5] w-full rounded-[14px] object-cover" loading="lazy" />
                    ) : (
                      <div className="grid aspect-[4/5] w-full place-items-center rounded-[14px] text-3xl" style={{ background: style.surface, color: style.muted, ...display }} aria-hidden="true">{item.name.trim().charAt(0).toUpperCase()}</div>
                    )}
                    <h3 className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug">{item.name}</h3>
                    {item.description && <p className="mt-0.5 line-clamp-1 text-[12px]" style={{ color: style.muted }}>{item.description}</p>}
                    <p className="mt-1 text-[14px] font-bold" style={{ color: style.accent }}>{price(item.price)}</p>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------ RIAD */
  if (style.family === 'riad') {
    return (
      <div className="-mx-5 mt-4 min-h-screen px-7 pb-12" style={root}>
        <header className="flex flex-col items-center gap-2 border-b pb-7 pt-8 text-center" style={{ borderColor: style.line }}>
          <svg width="40" height="40" viewBox="0 0 48 48" fill="none" stroke={style.accent} strokeWidth="1.4" aria-hidden="true"><path d="M24 4l5.9 14.1L44 24l-14.1 5.9L24 44l-5.9-14.1L4 24l14.1-5.9z" /><circle cx="24" cy="24" r="6" /></svg>
          <p className="text-[11px] font-semibold uppercase tracking-[0.34em]" style={{ color: style.accent }}>{placeName}</p>
          <h1 className="text-5xl leading-none" style={{ ...display, fontWeight: style.font === 'sans' ? 800 : 500 }}>La Carte</h1>
        </header>
        {visible.length > 1 && chips}
        {pager}
        <div className="mt-6 space-y-10">
          {shown.map(category => (
            <section key={category.id} id={anchorId(category.id)} className="scroll-mt-20">
              <div className="mb-5 flex flex-col items-center gap-1.5 text-center">
                <h2 className="text-[30px] leading-tight" style={display}>{category.name}</h2>
                <span className="h-px w-9" style={{ background: style.accent }} />
                {category.description && <p className="text-sm italic" style={{ fontFamily: display.fontFamily, color: style.muted }}>{category.description}</p>}
              </div>
              <div className="space-y-5">
                {itemsFor(category.id).map(item => (
                  <article key={item.id}>
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-[21px] leading-tight" style={display}>{item.name}</h3>
                      <span className="flex-1 -translate-y-1 border-b-[1.5px] border-dotted" style={{ borderColor: style.line }} aria-hidden="true" />
                      <span className="shrink-0 text-[15px] font-semibold" style={{ color: style.accent }}>{Number(item.price).toLocaleString('fr-FR')}</span>
                    </div>
                    {item.description && <p className="mt-1 max-w-[88%] text-[13px] leading-5" style={{ color: style.muted }}>{item.description}</p>}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
        <p className="mt-12 text-center text-[11px] uppercase tracking-[0.2em]" style={{ color: style.muted }}>Prix en dirhams</p>
      </div>
    );
  }

  /* ------------------------------------------------------------------ CAFÉ */
  const featured = !search && navigation === 'scroll'
    ? visible.flatMap(category => itemsByCategory[category.id] ?? []).find(item => item.image_url) ?? undefined
    : undefined;
  return (
    <div className="-mx-5 mt-4 min-h-screen px-5 pb-12" style={root}>
      <header className="pt-5">
        <p className="text-xs" style={{ color: style.muted }}>Le menu</p>
        <h1 className="text-[32px] leading-tight" style={display}>{placeName}</h1>
      </header>
      {searchBox}
      {featured && showPhotos && (
        <article className="mt-5 flex min-h-[150px] overflow-hidden rounded-[24px]" style={{ background: style.accent, color: onAccent(style.accent) }}>
          <div className="flex flex-1 flex-col justify-between gap-2 p-5">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] opacity-85">À découvrir</span>
            <span className="text-[24px] leading-tight" style={display}>{featured.name}</span>
            <span className="text-base font-bold">{price(featured.price)}</span>
          </div>
          <img src={featured.image_url ?? ''} alt="" className="w-[132px] object-cover" loading="lazy" />
        </article>
      )}
      {chips}
      {pager}
      {empty}
      <div className="mt-3 space-y-8">
        {shown.map(category => (
          <section key={category.id} id={anchorId(category.id)} className="scroll-mt-20">
            <h2 className="text-2xl" style={display}>{category.name}</h2>
            {category.description && <p className="mt-1 text-xs" style={{ color: style.muted }}>{category.description}</p>}
            <div className="mt-3 space-y-3">
              {itemsFor(category.id).map(item => (
                <article key={item.id} className="flex items-center gap-3.5 rounded-[20px] p-2.5" style={{ background: style.surface, boxShadow: style.dark ? undefined : '0 4px 14px rgba(42,28,18,0.06)' }}>
                  {showPhotos && item.image_url && <img src={item.image_url} alt="" className="h-[76px] w-[76px] shrink-0 rounded-2xl object-cover" loading="lazy" />}
                  <div className={`min-w-0 flex-1 ${showPhotos && item.image_url ? '' : 'px-2 py-1.5'}`}>
                    <h3 className="text-[15px] font-bold">{item.name}</h3>
                    {item.description && <p className="mt-0.5 line-clamp-2 text-xs leading-5" style={{ color: style.muted }}>{item.description}</p>}
                    <p className="mt-1 text-sm font-bold" style={{ color: style.accent }}>{price(item.price)}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
