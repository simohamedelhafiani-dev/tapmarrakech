import { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, LayoutTemplate, Loader2, UtensilsCrossed } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';
import { showToast } from '@/components/AppToaster';
import PublicHomeView from '@/components/public/PublicHomeView';
import PublicMenu, { type PublicMenuCategory, type PublicMenuItem } from '@/components/menu/PublicMenu';
import { MENU_THEMES, menuThemeIdFor } from '@/components/menu/publicMenuStyle';
import { PAGE_THEMES, resolvePageTheme, type PageTheme } from '@/lib/pageThemes';

type EstablishmentRow = {
  id: string;
  name: string;
  slug: string | null;
  logo_url: string | null;
  description: string | null;
  city: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  address: string | null;
  google_review_url: string | null;
  theme_config: Record<string, unknown> | null;
  menu_template_id: string | null;
};

type Tab = 'page' | 'menu';

const SAMPLE_CATEGORIES: PublicMenuCategory[] = [
  { id: 'sample-1', name: 'Nos incontournables', description: null },
  { id: 'sample-2', name: 'Boissons', description: null },
];
const SAMPLE_ITEMS: Record<string, PublicMenuItem[]> = {
  'sample-1': [
    { id: 's1', name: 'Plat signature', description: 'Notre recette maison, servie généreusement.', price: 95, image_url: null },
    { id: 's2', name: 'Assiette du chef', description: 'Produits frais du marché.', price: 80, image_url: null },
    { id: 's3', name: 'Dessert maison', description: 'Fait chaque matin.', price: 45, image_url: null },
  ],
  'sample-2': [
    { id: 's4', name: 'Thé à la menthe', description: null, price: 20, image_url: null },
    { id: 's5', name: 'Jus d’orange pressé', description: null, price: 25, image_url: null },
  ],
};

const PREVIEW_WIDTH = 390;

function MiniFrame({ width, height, children }: { width: number; height: number; children: React.ReactNode }) {
  const scale = width / PREVIEW_WIDTH;
  return (
    <div className="relative overflow-hidden" style={{ width: '100%', height }} aria-hidden="true">
      <div ref={el => el?.setAttribute('inert', '')} className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ width: PREVIEW_WIDTH, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

function useCardWidth() {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 170 : Math.min(220, Math.max(150, (window.innerWidth - 56) / 2))));
  useEffect(() => {
    const onResize = () => setWidth(Math.min(220, Math.max(150, (window.innerWidth - 56) / 2)));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
}

export default function Appearance() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'menu' ? 'menu' : 'page';
  const [establishments, setEstablishments] = useState<{ id: string; name: string }[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [row, setRow] = useState<EstablishmentRow | null>(null);
  const [categories, setCategories] = useState<PublicMenuCategory[]>([]);
  const [itemsByCategory, setItemsByCategory] = useState<Record<string, PublicMenuItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');
  const cardWidth = useCardWidth();

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error: rpcError } = await supabase.rpc('get_my_establishments');
      if (!active) return;
      if (rpcError) {
        setError(friendlyError(rpcError, 'Impossible de charger votre établissement.'));
        setLoading(false);
        return;
      }
      const list = ((data ?? []) as { id: string; name: string }[]).map(e => ({ id: e.id, name: e.name }));
      setEstablishments(list);
      if (list[0]) setEstablishmentId(current => current || list[0].id);
      else setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!establishmentId) return;
    let active = true;
    setLoading(true);
    setError('');
    void (async () => {
      const [establishment, cats, items] = await Promise.all([
        supabase
          .from('establishments')
          .select('id,name,slug,logo_url,description,city,phone,whatsapp_number,address,google_review_url,theme_config,menu_template_id')
          .eq('id', establishmentId)
          .maybeSingle(),
        supabase.from('menu_categories').select('id,name,description').eq('establishment_id', establishmentId).order('display_order', { ascending: true }).limit(3),
        supabase.from('menu_items').select('id,name,description,price,image_url,category_id').eq('establishment_id', establishmentId).order('display_order', { ascending: true }).limit(40),
      ]);
      if (!active) return;
      if (establishment.error || !establishment.data) {
        setError(friendlyError(establishment.error, 'Impossible de charger votre établissement.'));
        setLoading(false);
        return;
      }
      setRow(establishment.data as EstablishmentRow);
      const map: Record<string, PublicMenuItem[]> = {};
      for (const item of (items.data ?? []) as (PublicMenuItem & { category_id: string })[]) {
        if (!map[item.category_id]) map[item.category_id] = [];
        if (map[item.category_id].length < 4) map[item.category_id].push({ ...item, price: Number(item.price) });
      }
      const realCategories = ((cats.data ?? []) as PublicMenuCategory[]).filter(category => map[category.id]?.length);
      setCategories(realCategories);
      setItemsByCategory(map);
      setLoading(false);
    })();
    return () => { active = false; };
  }, [establishmentId]);

  const currentPageTheme = resolvePageTheme(row?.theme_config).id;
  const currentMenuTheme = menuThemeIdFor(row?.menu_template_id);
  const menuCategories = categories.length ? categories : SAMPLE_CATEGORIES;
  const menuItems = categories.length ? itemsByCategory : SAMPLE_ITEMS;
  const publicUrl = row?.slug ? `/p/${row.slug}` : '';

  const directionsUrl = useMemo(() => (row?.address || row?.city ? 'https://maps.google.com' : ''), [row?.address, row?.city]);

  async function choosePageTheme(theme: PageTheme) {
    if (!row || savingId) return;
    const previous = row.theme_config;
    const next = { ...(row.theme_config ?? {}), page_theme: theme.id };
    setSavingId(theme.id);
    setRow({ ...row, theme_config: next });
    const { error: updateError } = await supabase.from('establishments').update({ theme_config: next }).eq('id', row.id);
    setSavingId('');
    if (updateError) {
      setRow(current => (current ? { ...current, theme_config: previous } : current));
      showToast(friendlyError(updateError, 'Impossible d’enregistrer ce style. Réessayez.'), 'error');
      return;
    }
    showToast(`Style « ${theme.name} » appliqué à votre page.`, 'success');
  }

  async function chooseMenuTheme(id: string, name: string) {
    if (!row || savingId) return;
    const previous = row.menu_template_id;
    setSavingId(id);
    setRow({ ...row, menu_template_id: id });
    const { error: updateError } = await supabase.from('establishments').update({ menu_template_id: id }).eq('id', row.id);
    setSavingId('');
    if (updateError) {
      setRow(current => (current ? { ...current, menu_template_id: previous } : current));
      showToast(friendlyError(updateError, 'Impossible d’enregistrer ce style de menu. Réessayez.'), 'error');
      return;
    }
    showToast(`Style de menu « ${name} » appliqué.`, 'success');
  }

  const frameHeight = Math.round(cardWidth * 1.55);

  return (
    <div className="space-y-5 text-[#2B1A12]">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]">Apparence</p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Le style de votre page</h1>
          <p className="mt-1 text-sm text-[#6B5444]">Touchez un modèle : il s’applique tout de suite à ce que voient vos clients.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {establishments.length > 1 && (
            <select value={establishmentId} onChange={event => setEstablishmentId(event.target.value)} className="min-h-[44px] rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] px-3 text-sm">
              {establishments.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
          {publicUrl && (
            <a href={tab === 'menu' ? `${publicUrl}?section=menu` : publicUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#4A2C1D] px-4 text-sm font-semibold text-[#FBF7F0]">
              Voir en vrai <ExternalLink size={15} />
            </a>
          )}
        </div>
      </header>

      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-[#EFE4D2] p-1">
        {([['page', 'Page d’accueil', LayoutTemplate], ['menu', 'Menu', UtensilsCrossed]] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setSearchParams(key === 'menu' ? { tab: 'menu' } : {}, { replace: true })}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${tab === key ? 'bg-[#FBF7F0] text-[#4A2C1D] shadow-sm' : 'text-[#6B5444]'}`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <div className="grid place-items-center py-16 text-[#6B5444]"><Loader2 className="animate-spin" /></div>
      ) : !row ? (
        !error && <p className="py-10 text-center text-sm text-[#6B5444]">Créez d’abord votre établissement pour choisir un style.</p>
      ) : tab === 'page' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {PAGE_THEMES.map(theme => {
            const selected = currentPageTheme === theme.id;
            return (
              <div
                key={theme.id}
                role="button"
                tabIndex={0}
                onClick={() => void choosePageTheme(theme)}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void choosePageTheme(theme); } }}
                aria-pressed={selected}
                className={`cursor-pointer overflow-hidden rounded-[20px] border-2 bg-[#FBF7F0] text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#4A2C1D]/40 active:scale-[0.98] ${selected ? 'border-[#4A2C1D] shadow-[0_10px_24px_rgba(43,26,18,0.18)]' : 'border-transparent'}`}
              >
                <MiniFrame width={cardWidth} height={frameHeight}>
                  <PublicHomeView
                    preview
                    theme={theme}
                    name={row.name}
                    logoUrl={row.logo_url}
                    tagline={row.description || row.city || ''}
                    showMenu
                    showReviews
                    whatsapp={row.whatsapp_number || '0600000000'}
                    phone={row.phone || ''}
                    directionsUrl={directionsUrl}
                    city={row.city || ''}
                  />
                </MiniFrame>
                <div className="flex items-start justify-between gap-2 border-t border-[#E6D9C4] p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{theme.name}</p>
                    <p className="truncate text-[11px] text-[#6B5444]">{theme.sector}</p>
                  </div>
                  {savingId === theme.id ? <Loader2 size={18} className="shrink-0 animate-spin text-[#4A2C1D]" /> : selected && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#4A2C1D] text-[#FBF7F0]"><Check size={14} strokeWidth={3} /></span>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {!categories.length && <p className="rounded-xl bg-[#FBF7F0] px-4 py-3 text-xs text-[#6B5444]">Aperçu avec des plats d’exemple : ajoutez vos produits dans « Menu » pour les voir ici.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {MENU_THEMES.map(option => {
              const selected = currentMenuTheme === option.id;
              return (
                <div
                  key={option.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void chooseMenuTheme(option.id, option.name)}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void chooseMenuTheme(option.id, option.name); } }}
                  aria-pressed={selected}
                  className={`cursor-pointer overflow-hidden rounded-[20px] border-2 bg-[#FBF7F0] text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#4A2C1D]/40 active:scale-[0.98] ${selected ? 'border-[#4A2C1D] shadow-[0_10px_24px_rgba(43,26,18,0.18)]' : 'border-transparent'}`}
                >
                  <MiniFrame width={cardWidth} height={frameHeight}>
                    <div className="flow-root px-5" style={{ background: option.style.background }}>
                      <PublicMenu style={option.style} placeName={row.name} categories={menuCategories} itemsByCategory={menuItems} />
                    </div>
                  </MiniFrame>
                  <div className="flex items-start justify-between gap-2 border-t border-[#E6D9C4] p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{option.name}</p>
                      <p className="truncate text-[11px] text-[#6B5444]">{option.sector}</p>
                    </div>
                    {savingId === option.id ? <Loader2 size={18} className="shrink-0 animate-spin text-[#4A2C1D]" /> : selected && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#4A2C1D] text-[#FBF7F0]"><Check size={14} strokeWidth={3} /></span>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
