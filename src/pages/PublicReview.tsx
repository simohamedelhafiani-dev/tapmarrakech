import LegalLinks from '@/components/LegalLinks';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gift,
  Heart,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  Star,
  UtensilsCrossed,
  Wifi,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import type { Establishment } from '@/lib/types';
import { Stars } from '@/components/Stars';
import PublicMenu from '@/components/menu/PublicMenu';
import { resolvePublicMenuStyle } from '@/components/menu/publicMenuStyle';
import { friendlyError } from '@/lib/userError';
import { isValidEmail, normalizePhone, phoneError, tidyName } from '@/lib/formValidation';

type Section = 'home' | 'menu' | 'reviews' | 'loyalty';

type MenuCategory = {
  id: string;
  name: string;
  description: string | null;
  display_order: number;
  active: boolean;
};

type MenuItem = {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  display_order: number;
  active: boolean;
};

type Promotion = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  normal_price: number | null;
  promo_price: number | null;
  start_at: string | null;
  end_at: string | null;
  active: boolean;
  display_order: number;
};

type LoyaltyReward = {
  id: string;
  name: string;
  description: string | null;
  points_required: number;
  active: boolean;
};

export default function PublicReview() {
  const { slug, section: routeSection } = useParams<{ slug: string; section?: string }>();

  const [place, setPlace] = useState<Establishment | null>(null);
  const [section, setSection] = useState<Section>(() => {
    const requested = routeSection || new URLSearchParams(window.location.search).get('section');
    return requested === 'menu' || requested === 'reviews' || requested === 'loyalty'
      ? requested
      : 'home';
  });

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [menuTemplateConfig, setMenuTemplateConfig] = useState<Record<string, any> | null>(null);

  const [rating, setRating] = useState(0);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(true);

  const [showLoyaltyForm, setShowLoyaltyForm] = useState(false);
  const [loyaltyCreated, setLoyaltyCreated] = useState<any>(null);
  const [loyaltyCardUrl, setLoyaltyCardUrl] = useState('');
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [loyaltyError, setLoyaltyError] = useState('');

  const [loyaltyForm, setLoyaltyForm] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    birth_date: '',
    email: '',
  });

  const [reviewError, setReviewError] = useState('');

  const [reviewForm, setReviewForm] = useState({
    comment: '',
    name: '',
    phone: '',
    email: '',
    website: '',
  });

  useEffect(() => {
    const load = async () => {
      if (!slug) return;

      setLoading(true);

      const { data: establishment } = await supabase
        .from('establishments')
        .select(
          'id,name,slug,logo_url,google_review_url,redirect_threshold,phone,email,address,city,description,website_url,instagram_url,facebook_url,tiktok_url,whatsapp_number,page_template_id,menu_template_id,menu_display_mode,menu_pdf_url,menu_ai_design,menu_ai_photo_mode'
        )
        .eq('slug', slug)
        .maybeSingle();

      if (!establishment) {
        setPlace(null);
        setLoading(false);
        return;
      }

      setPlace(establishment as unknown as Establishment);

      await supabase.from('analytics_events').insert({
        establishment_id: establishment.id,
        event_type: 'page_view',
      });

      const [
        { data: menuCategories },
        { data: menuItems },
        { data: promotionRows },
        { data: rewardRows },
        { data: loyaltySettings },
        { data: selectedMenuTemplate },
      ] = await Promise.all([
        supabase
          .from('menu_categories')
          .select('*')
          .eq('establishment_id', establishment.id)
          .eq('active', true)
          .order('display_order'),

        supabase
          .from('menu_items')
          .select('*')
          .eq('establishment_id', establishment.id)
          .eq('active', true)
          .order('display_order'),

        supabase
          .from('promotions')
          .select('*')
          .eq('establishment_id', establishment.id)
          .eq('active', true)
          .order('display_order'),

        supabase
          .from('loyalty_rewards')
          .select('id,name,description,points_required,active')
          .eq('establishment_id', establishment.id)
          .eq('active', true)
          .order('points_required'),

        supabase
          .from('loyalty_settings')
          .select('enabled')
          .eq('establishment_id', establishment.id)
          .maybeSingle(),

        establishment.menu_template_id
          ? supabase
              .from('templates')
              .select('id,kind,config,active')
              .eq('kind', 'menu')
              .eq('active', true)
              .or(`id.eq.${establishment.menu_template_id},config->>key.eq.${establishment.menu_template_id}`)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      setCategories(menuCategories ?? []);
      setItems(menuItems ?? []);
      setPromotions(promotionRows ?? []);
      setRewards(rewardRows ?? []);
      setLoyaltyEnabled(loyaltySettings?.enabled ?? true);
      setMenuTemplateConfig(selectedMenuTemplate?.config ?? null);

      setLoading(false);
    };

    load();
  }, [slug]);

  const itemsByCategory = useMemo(() => {
    const grouped: Record<string, MenuItem[]> = {};

    items.forEach((item) => {
      if (!grouped[item.category_id]) {
        grouped[item.category_id] = [];
      }

      grouped[item.category_id].push(item);
    });

    return grouped;
  }, [items]);

  const navigate = (next: Section) => {
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getPublicReviewSessionId = () => {
    const key = `tapmarrakech_public_review_session:${slug || 'unknown'}`;

    try {
      const existing = window.sessionStorage.getItem(key);

      if (existing) {
        return existing;
      }

      const sessionId = crypto.randomUUID();
      window.sessionStorage.setItem(key, sessionId);
      return sessionId;
    } catch {
      return crypto.randomUUID();
    }
  };

  const submitPublicReview = async (payload: {
    rating: number;
    type: 'positive' | 'negative';
    comment?: string;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    honeypot?: string;
  }) => {
    const { data, error } = await supabase.functions.invoke(
      'submit-public-review',
      {
        body: {
          establishment_id: place?.id,
          session_id: getPublicReviewSessionId(),
          ...payload,
        },
      }
    );

    if (error) {
      return {
        data: null,
        error: friendlyError(error, 'Impossible d’envoyer votre avis.'),
      };
    }

    if (!data?.success) {
      return {
        data: null,
        error: data?.error || 'Impossible d’envoyer votre avis.',
      };
    }

    return { data, error: null };
  };

  const chooseRating = async (value: number) => {
    if (!place || rating) return;

    setReviewError('');
    setRating(value);

    await supabase.from('analytics_events').insert({
      establishment_id: place.id,
      event_type: 'rating_selected',
      rating: value,
    });

    if (value >= 4) {
      const { error } = await submitPublicReview({
        rating: value,
        type: 'positive',
      });

      if (error) {
        setRating(0);
        setReviewError(error);
        return;
      }

      await supabase.from('analytics_events').insert({
        establishment_id: place.id,
        event_type: 'google_redirect',
        rating: value,
      });

      if (place.google_review_url) {
        window.open(
          place.google_review_url,
          '_blank',
          'noopener,noreferrer'
        );
      }
    } else {
      await supabase.from('analytics_events').insert({
        establishment_id: place.id,
        event_type: 'negative_feedback',
        rating: value,
      });
    }
  };

  const submitPrivateReview = async (
    event: React.FormEvent
  ) => {
    event.preventDefault();

    if (!place || !rating || !reviewForm.comment.trim()) return;

    setReviewError('');

    const { error } = await submitPublicReview({
      rating,
      type: 'negative',
      comment: reviewForm.comment.trim(),
      name: reviewForm.name.trim() || null,
      phone: reviewForm.phone.trim() || null,
      email: reviewForm.email.trim() || null,
      honeypot: reviewForm.website,
    });

    if (error) {
      setReviewError(
        error === 'Trop de tentatives. Veuillez réessayer plus tard.'
          ? error
          : 'Impossible d’envoyer votre message. Veuillez réessayer.'
      );
      return;
    }

    await supabase.from('analytics_events').insert({
      establishment_id: place.id,
      event_type: 'review_submitted',
      rating,
    });

    setSent(true);
  };

  const registerLoyalty = async (
    event: React.FormEvent
  ) => {
    event.preventDefault();

    if (!place) return;

    setLoyaltyError('');

    if (!loyaltyForm.first_name.trim()) {
      setLoyaltyError('Veuillez saisir votre prénom.');
      return;
    }

    if (!loyaltyForm.last_name.trim()) {
      setLoyaltyError('Veuillez saisir votre nom.');
      return;
    }

    const loyaltyPhoneProblem = phoneError(loyaltyForm.phone);
    if (loyaltyPhoneProblem) {
      setLoyaltyError(loyaltyPhoneProblem);
      return;
    }

    if (loyaltyForm.email.trim() && !isValidEmail(loyaltyForm.email)) {
      setLoyaltyError('Adresse e-mail invalide. Exemple : vous@exemple.com');
      return;
    }

    setLoyaltyLoading(true);

    const { data, error } = await supabase.rpc(
      'register_public_loyalty_customer_for_enrollment_v3',
      {
        p_establishment_id: place.id,
        p_first_name: tidyName(loyaltyForm.first_name),
        p_last_name: tidyName(loyaltyForm.last_name),
        p_phone: normalizePhone(loyaltyForm.phone),
        p_birth_date: loyaltyForm.birth_date || null,
        p_email: loyaltyForm.email.trim().toLowerCase() || null,
        p_interests: [],
        p_marketing_consent: false,
        p_notification_consent: false,
        p_preferred_channel: 'NONE',
        p_visit_frequency: null,
      }
    );

    setLoyaltyLoading(false);

    if (error) {
      if (
        /already_registered|duplicate key|23505/i.test(`${error.message ?? ''} ${error.code ?? ''}`)
      ) {
        setLoyaltyError(
          'Ce numéro a déjà une carte fidélité ici. Demandez au comptoir de vous la renvoyer sur WhatsApp.'
        );
      } else {
        setLoyaltyError(friendlyError(error, 'Impossible de créer votre carte fidélité.'));
      }

      return;
    }

    const result = Array.isArray(data) ? data[0] : data;
    const loyaltyLink = typeof result?.access_token === 'string'
      ? result.access_token
      : '';

    if (!result || !loyaltyLink || !result.loyalty_number) {
      setLoyaltyError('La carte a été créée, mais son lien n’a pas pu être confirmé. Contactez l’établissement pour récupérer votre carte.');
      return;
    }

    const customer = {
      first_name: String(result.first_name ?? loyaltyForm.first_name.trim()),
      loyalty_number: String(result.loyalty_number),
      points_balance: Number(result.points_balance ?? 0),
      visit_count: Number(result.visit_count ?? 0),
    };
    const url = new URL('/loyalty/' + loyaltyLink, window.location.origin).toString();
    setLoyaltyCreated(customer);
    setLoyaltyCardUrl(url);
    try {
      window.localStorage.setItem('tapmarrakech:customer-card-token', loyaltyLink);
    } catch {
      // Ignore storage restrictions; the permanent link remains available.
    }

    setShowLoyaltyForm(false);

    await supabase.from('analytics_events').insert({
      establishment_id: place.id,
      event_type: 'loyalty_registration',
    });
  };

  if (loading) {
    return (
      <div className="ky-fluid-public grid min-h-dvh place-items-center bg-[#2B1A12]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#D9A066] border-t-transparent" />
      </div>
    );
  }

  if (!place) {
    return (
      <div className="ky-fluid-public grid min-h-dvh place-items-center bg-[#2B1A12] px-6 text-center">
        <div className="w-full max-w-sm rounded-[32px] bg-[#D9A066] px-6 py-10">
          <p className="font-display text-3xl text-[#2B1A12]">
            Établissement introuvable
          </p>
          <p className="mt-2 text-sm text-[#2B1A12]/75">
            Ce lien n’est plus disponible.
          </p>
        </div>
      </div>
    );
  }

  const p = place as any;

  const phone = p.phone || '';
  const whatsapp = p.whatsapp_number || '';
  const address = p.address || '';
  const city = p.city || '';
  const description = p.description || '';
  const website = p.website_url || '';
  const instagram = p.instagram_url || '';
  const googleRating =
    p.google_rating ?? p.rating ?? null;
  const googleReviewCount =
    p.google_review_count ?? p.review_count ?? null;
  const menuTemplate =
    p.menu_template_id === 'dark' || p.menu_template_id === 'cards' || p.menu_template_id === 'luxury'
      ? p.menu_template_id
      : menuTemplateConfig?.layout === 'dark' || menuTemplateConfig?.layout === 'cards' || menuTemplateConfig?.layout === 'luxury'
        ? menuTemplateConfig.layout
        : 'editorial';
  const menuDisplayMode = p.menu_display_mode || 'digital';
  const menuPdfUrl = p.menu_pdf_url || '';
  const menuAiDesign = p.menu_ai_design || null;
  const menuNavigation =
    menuAiDesign?.navigation_mode === 'book' || menuAiDesign?.navigation_mode === 'app'
      ? menuAiDesign.navigation_mode
      : 'scroll';
  const menuTemplateKey =
    typeof p.menu_template_id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(p.menu_template_id)
      ? menuTemplateConfig?.key || menuTemplateConfig?.layout
      : p.menu_template_id;
  const publicMenuStyle = resolvePublicMenuStyle(menuTemplateKey, menuAiDesign?.theme_colors?.accent);
  const menuWallpaper =
    menuAiDesign?.background_image_url
      ? menuAiDesign.background_image_url
      : Array.isArray(menuAiDesign?.wallpaper_library) && menuAiDesign.wallpaper_library[0]
        ? menuAiDesign.wallpaper_library[0]
        : '';
  const menuOverlayOpacity =
    typeof menuAiDesign?.overlay_opacity === 'number'
      ? Math.min(0.7, Math.max(0, menuAiDesign.overlay_opacity))
      : 0.18;

  const directionsUrl =
    address || city
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          [address, city].filter(Boolean).join(', ')
        )}`
      : '';

  return (
    <div className="ky-site-bg ky-fluid-public min-h-dvh bg-[#F4EBDD] text-ink">
      <div
        className="mx-auto min-h-dvh w-full max-w-[520px] overflow-hidden bg-[#F4EBDD] pb-24 shadow-2xl"
        style={section === 'menu' ? { backgroundColor: publicMenuStyle.background } : undefined}
      >

        {/* =====================================================
            HOME
        ===================================================== */}
        {section === 'home' && (
          <>
            {/* TABLE PAGE HEADER (QR / NFC on the tables) */}
            <section className="ky-fluid-public-hero text-[#2B1A12]">
              <div className="ky-fluid-public-banner h-36 bg-[linear-gradient(160deg,#6B4A36_0%,#2B1A12_100%)]" aria-hidden="true" />
              <div className="relative -mt-12 px-5">
                {p.logo_url ? (
                  <div className="flex h-24 w-24 items-center justify-center rounded-[26px] border-4 border-[#F4EBDD] bg-[#FBF7F0] p-2 shadow-[0_10px_24px_rgba(43,26,18,0.18)]">
                    <img src={p.logo_url} alt={p.name} className="h-full w-full rounded-[16px] object-contain" />
                  </div>
                ) : (
                  <div className="grid h-24 w-24 place-items-center rounded-[26px] border-4 border-[#F4EBDD] bg-[#FBF7F0] font-display text-4xl font-semibold text-[#4A2C1D] shadow-[0_10px_24px_rgba(43,26,18,0.18)]">
                    {p.name?.[0] || 'E'}
                  </div>
                )}
                <h1 className="mt-4 font-display text-[32px] font-semibold leading-tight">{p.name}</h1>
                {(city || description) && (
                  <p className="mt-1 text-sm leading-5 text-[#6B5444]">{description || city}</p>
                )}
                {(googleRating || googleReviewCount) && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#E6D9C4] bg-[#FBF7F0] px-3 py-1.5 text-xs font-semibold">
                    <Star size={13} fill="#C9902B" className="text-[#C9902B]" aria-hidden="true" />
                    {googleRating ? Number(googleRating).toFixed(1).replace('.', ',') : 'Google'}
                    {googleReviewCount ? <span className="font-normal text-[#6B5444]">· {googleReviewCount} avis Google</span> : null}
                  </div>
                )}
              </div>
            </section>

            <main className="space-y-3 px-5 pt-6">
              {(menuPdfUrl || categories.length > 0 || items.length > 0) && (
                <button
                  type="button"
                  onClick={() => navigate('menu')}
                  className="flex w-full items-center justify-between gap-4 rounded-[24px] bg-[#4A2C1D] p-5 text-left text-[#FBF7F0] shadow-[0_18px_36px_rgba(43,26,18,0.22)] transition active:scale-[0.99]"
                >
                  <span>
                    <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#FBF7F0]/80">Bienvenue à table</span>
                    <span className="mt-1 block font-display text-[26px] font-semibold leading-tight">Voir le menu</span>
                  </span>
                  <ArrowRight size={26} aria-hidden="true" />
                </button>
              )}

              <WifiActionRow establishmentId={p.id} />

              <div className="grid grid-cols-2 gap-2.5">
                {place.google_review_url && (
                  <TableTile icon={<Star size={21} />} title="Donner un avis" subtitle="30 secondes" onClick={() => navigate('reviews')} />
                )}
                {whatsapp && (
                  <TableTile icon={<MessageCircle size={21} />} title="WhatsApp" subtitle="Réserver, commander" href={`https://wa.me/${whatsapp.replace(/\D/g, '')}`} />
                )}
                {phone && (
                  <TableTile icon={<Phone size={21} />} title="Appeler" subtitle={phone} href={`tel:${phone}`} />
                )}
                {directionsUrl && (
                  <TableTile icon={<MapPin size={21} />} title="Itinéraire" subtitle={city || 'Nous trouver'} href={directionsUrl} />
                )}
              </div>

              {promotions.length > 0 && (
                <section className="pt-2">
                  <div className="mb-4 flex items-end justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.28em] text-electric">Offres du moment</p>
                      <h2 className="mt-1 font-display text-2xl text-forest">Nos promotions</h2>
                    </div>
                    <Sparkles size={19} className="text-electric" />
                  </div>
                  <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 scrollbar-hide">
                    {promotions.map((promotion) => (
                      <article key={promotion.id} className="min-w-[290px] overflow-hidden rounded-[26px] bg-[#FBF7F0] border border-[#E6D9C4] shadow-lg">
                        {promotion.image_url ? (
                          <img src={promotion.image_url} alt={promotion.name} className="h-44 w-full object-cover" />
                        ) : (
                          <div className="grid h-32 place-items-center bg-[#FBF7F0] border border-[#E6D9C4] text-[#2B1A12]/70"><Gift size={30} /></div>
                        )}
                        <div className="p-4 text-[#2B1A12]">
                          <h3 className="font-display text-xl">{promotion.name}</h3>
                          {promotion.description && <p className="mt-1 text-xs leading-5 text-[#2B1A12]/70">{promotion.description}</p>}
                          <div className="mt-3 flex items-end justify-between gap-3">
                            <span className="inline-flex rounded-full bg-forest px-3 py-1 text-xs font-bold uppercase tracking-wider text-forest">Offre exclusive</span>
                            {promotion.promo_price !== null && (
                              <div className="text-right">
                                {promotion.normal_price !== null && <p className="text-xs text-[#2B1A12]/70 line-through">{Number(promotion.normal_price).toLocaleString('fr-FR')} MAD</p>}
                                <p className="text-lg font-bold text-electric">{Number(promotion.promo_price).toLocaleString('fr-FR')} MAD</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {(website || instagram || p.facebook_url || p.tiktok_url) && (
                <section className="pt-7 text-center">
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-ink/10" />
                    <span className="text-xs font-semibold text-ink/45">Suivez-nous</span>
                    <div className="h-px flex-1 bg-ink/10" />
                  </div>

                  <div className="mt-4 flex justify-center gap-3">
                    {instagram && (
                      <a
                        href={instagram}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Instagram"
                        className="grid h-11 w-11 place-items-center rounded-full bg-forest text-[#FBF7F0]"
                      >
                        <Instagram size={19} />
                      </a>
                    )}
                    {p.facebook_url && (
                      <a
                        href={p.facebook_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Facebook"
                        className="grid h-11 w-11 place-items-center rounded-full bg-forest text-sm font-bold text-[#FBF7F0]"
                      >
                        f
                      </a>
                    )}
                    {p.tiktok_url && (
                      <a
                        href={p.tiktok_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="TikTok"
                        className="grid h-11 w-11 place-items-center rounded-full bg-forest text-sm font-bold text-[#FBF7F0]"
                      >
                        ♪
                      </a>
                    )}
                    {website && (
                      <a
                        href={website.startsWith('http') ? website : `https://${website}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Site internet"
                        className="grid h-11 w-11 place-items-center rounded-full bg-forest text-[#FBF7F0]"
                      >
                        <ExternalLink size={18} />
                      </a>
                    )}
                  </div>
                </section>
              )}

              <footer className="pb-4 pt-6 text-center">
                <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-ink/25">
                  <div className="h-px w-12 bg-ink/10" />
                  <span>Propulsé par <strong className="text-ink/45">Kelyani</strong></span>
                  <div className="h-px w-12 bg-ink/10" />
                </div>
                <LegalLinks className="mt-3 text-ink/40" />
              </footer>
            </main>
          </>
        )}

        {/* =====================================================
            MENU
        ===================================================== */}
        {section === 'menu' && (
          <main
            className="relative min-h-dvh overflow-hidden px-5 pb-16 pt-4 text-[#2B1A12]"
            style={{
              backgroundColor: publicMenuStyle.background,
              backgroundImage: menuWallpaper ? `url("${menuWallpaper}")` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center top',
              backgroundRepeat: 'no-repeat',
              backgroundAttachment: 'fixed',
            }}
          >
            {menuWallpaper && (
              <div
                className="pointer-events-none absolute inset-0 bg-black"
                style={{ opacity: menuOverlayOpacity }}
              />
            )}

            <div className="relative z-10">
              <div className="flex items-center justify-between">
                {p.logo_url ? (
                  <div className="flex h-20 w-[150px] items-center justify-start">
                    <img
                      src={p.logo_url}
                      alt={p.name}
                      className="h-full w-full object-contain object-left drop-shadow-[0_6px_18px_rgba(74,44,29,0.122)]"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 items-center font-display text-3xl text-electric">
                    {p.name?.[0] || 'E'}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => navigate('home')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#2B1A12]/15 bg-white/70 px-3.5 py-2 text-xs font-semibold text-[#2B1A12]/85"
                >
                  <ArrowLeft size={15} />
                  Accueil
                </button>
              </div>

              {menuDisplayMode === 'pdf' && menuPdfUrl ? (
                <section className="mt-6">
                  <div className="mb-4">
                    <p className="text-xs font-bold uppercase tracking-[0.28em] text-electric">Menu</p>
                    <h1 className="mt-1 font-display text-4xl text-[#2B1A12]">Notre menu</h1>
                    <p className="mt-2 text-sm text-[#2B1A12]/85">Le menu original de l’établissement.</p>
                  </div>
                  <div className="overflow-hidden rounded-[24px] bg-white/70 shadow-xl ring-1 ring-[#2B1A12]/15 backdrop-blur-md">
                    <iframe
                      src={menuPdfUrl}
                      title={`Menu PDF de ${p.name}`}
                      className="h-[75dvh] min-h-[620px] w-full"
                    />
                  </div>
                  <a href={menuPdfUrl} target="_blank" rel="noreferrer" className="mt-4 flex items-center justify-center gap-2 rounded-full bg-forest px-5 py-3.5 text-sm font-semibold text-forest">
                    Ouvrir le menu en plein écran
                    <ExternalLink size={15} />
                  </a>
                </section>
              ) : menuAiDesign?.sections?.length ? (
                <AIPremiumMenu
                  design={menuAiDesign}
                  place={p}
                  categories={categories}
                  items={items}
                  itemsByCategory={itemsByCategory}
                  template={menuTemplate}
                  navigation={menuNavigation}
                  photoMode={(p as any).menu_ai_photo_mode === 'without_photos' ? 'without_photos' : 'with_photos'}
                />
              ) : (
                <PublicMenu
                  style={publicMenuStyle}
                  placeName={p.name || 'Notre carte'}
                  categories={categories}
                  itemsByCategory={itemsByCategory}
                  navigation={menuNavigation}
                  photoMode={(p as any).menu_ai_photo_mode === 'without_photos' || (menuAiDesign as any)?.photo_mode === 'without_photos' ? 'without_photos' : 'with_photos'}
                />
              )}
            </div>
          </main>
        )}

        {/* =====================================================
            REVIEWS
        ===================================================== */}
        {section === 'reviews' && (
          <main className="px-5 pt-6">
            <BackButton onClick={() => navigate('home')} />

            <div className="mt-7">
              <p className="text-xs font-bold uppercase tracking-[0.28em] text-electric">
                Votre expérience
              </p>

              <h1 className="mt-1 font-display text-4xl text-forest">
                Votre avis compte.
              </h1>
            </div>

            {!rating && !sent && (
              <section className="mt-8 rounded-[30px] bg-[#FBF7F0] border border-[#E6D9C4] p-7 text-center text-[#2B1A12] shadow-xl">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#2B1A12]/10 text-electric">
                  <Heart size={25} fill="currentColor" />
                </div>

                <h2 className="mt-5 font-display text-2xl">
                  Comment était votre expérience ?
                </h2>

                <p className="mt-2 text-sm leading-6 text-[#2B1A12]/70">
                  Votre retour nous aide à vous offrir une
                  meilleure expérience.
                </p>

                <div className="mt-8 flex justify-center">
                  <Stars
                    rating={rating}
                    size={40}
                    interactive
                    onSelect={chooseRating}
                  />
                </div>

                <p className="mt-5 text-xs uppercase tracking-wider text-[#2B1A12]/70">
                  Touchez une étoile
                </p>
              </section>
            )}

            {rating >= place.redirect_threshold &&
              !sent && (
                <section className="mt-8 rounded-[30px] bg-[#F4EBDD] border border-[#2B1A12]/[0.08] p-7 text-center shadow-sm ring-1 ring-ink/5">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-forest/10 text-electric">
                    <Check size={26} />
                  </div>

                  <h2 className="mt-5 font-display text-2xl text-forest">
                    Merci beaucoup.
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-ink/50">
                    Votre satisfaction nous fait vraiment plaisir.
                  </p>

                  {place.google_review_url && (
                    <a
                      href={place.google_review_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-6 flex items-center justify-center gap-2 rounded-full bg-forest px-5 py-3.5 text-sm font-semibold text-[#FBF7F0]"
                    >
                      Partager sur Google
                      <ExternalLink size={15} />
                    </a>
                  )}
                </section>
              )}

            {rating > 0 &&
              rating < place.redirect_threshold &&
              !sent && (
                <section className="mt-8 rounded-[30px] bg-[#F4EBDD] border border-[#2B1A12]/[0.08] p-7 shadow-sm ring-1 ring-ink/5">
                  <h2 className="font-display text-2xl text-forest">
                    Parlons-en.
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-ink/50">
                    Votre message reste privé et sera transmis
                    directement à notre équipe.
                  </p>

                  <form
                    onSubmit={submitPrivateReview}
                    className="mt-6 space-y-3"
                  >
                    <textarea
                      required
                      rows={4}
                      value={reviewForm.comment}
                      onChange={(e) =>
                        setReviewForm({
                          ...reviewForm,
                          comment: e.target.value,
                        })
                      }
                      placeholder="Que pouvons-nous améliorer ?"
                      className="w-full resize-none rounded-2xl border border-ink/10 bg-[#F4EBDD] p-4 text-sm outline-none focus:border-forest"
                    />

                    <div
                      aria-hidden="true"
                      className="absolute -left-[10000px] h-px w-px overflow-hidden"
                    >
                      <label htmlFor="review-website">
                        Site web
                      </label>
                      <input
                        id="review-website"
                        tabIndex={-1}
                        autoComplete="off"
                        value={reviewForm.website}
                        onChange={(e) =>
                          setReviewForm({
                            ...reviewForm,
                            website: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <input
                        value={reviewForm.name}
                        onChange={(e) =>
                          setReviewForm({
                            ...reviewForm,
                            name: e.target.value,
                          })
                        }
                        placeholder="Nom"
                        className="rounded-2xl border border-ink/10 bg-[#F4EBDD] p-3.5 text-sm outline-none focus:border-forest"
                      />

                      <input
                        value={reviewForm.phone}
                        onChange={(e) =>
                          setReviewForm({
                            ...reviewForm,
                            phone: e.target.value,
                          })
                        }
                        placeholder="Téléphone"
                        className="rounded-2xl border border-ink/10 bg-[#F4EBDD] p-3.5 text-sm outline-none focus:border-forest"
                      />
                    </div>

                    {reviewError && (
                      <p className="text-xs text-red-600">
                        {reviewError}
                      </p>
                    )}

                    <button className="flex w-full items-center justify-center gap-2 rounded-full bg-forest px-5 py-3.5 text-sm font-semibold text-[#FBF7F0]">
                      <Send size={15} />
                      Envoyer
                    </button>
                  </form>
                </section>
              )}

            {sent && (
              <section className="mt-8 rounded-[30px] bg-[#F4EBDD] border border-[#2B1A12]/[0.08] p-8 text-center shadow-sm ring-1 ring-ink/5">
                <CheckCircle2
                  size={42}
                  className="mx-auto text-forest"
                />

                <h2 className="mt-5 font-display text-2xl text-forest">
                  Merci pour votre retour.
                </h2>

                <p className="mt-2 text-sm text-ink/50">
                  Notre équipe va prendre connaissance de votre
                  message.
                </p>
              </section>
            )}
          </main>
        )}

        {/* =====================================================
            LOYALTY
        ===================================================== */}        {section === 'loyalty' && (
          <main className="px-5 pt-6">
            <BackButton onClick={() => navigate('home')} />

            <div className="mt-7">
              <p className="text-xs font-bold uppercase tracking-[0.28em] text-electric">
                Programme exclusif
              </p>

              <h1 className="mt-1 font-display text-4xl text-forest">
                Fidélité
              </h1>
            </div>

            {loyaltyCreated ? (
              <section className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[#F4EBDD]/90 px-4 py-6 backdrop-blur-sm">
                <div className="my-auto w-full max-w-[420px]">
                  <div className="relative overflow-hidden rounded-[32px] bg-[#FBF7F0] border border-[#E6D9C4] p-7 text-[#2B1A12] shadow-2xl">
                    <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-forest/10 blur-2xl" />

                    <div className="relative">
                      <CheckCircle2 size={34} className="text-electric" />

                      <p className="mt-6 text-xs font-bold uppercase tracking-[0.25em] text-electric">
                        Bienvenue dans le programme
                      </p>

                      <h2 className="mt-2 font-display text-3xl">
                        {loyaltyCreated.first_name}
                      </h2>

                      <div className="mt-7 rounded-[22px] border border-[#2B1A12]/10 bg-[#2B1A12]/5 p-5">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="text-xs uppercase tracking-[0.18em] text-[#2B1A12]/70">
                              Carte fidélité
                            </p>
                            <p className="mt-2 text-sm font-semibold text-[#2B1A12]">
                              Votre carte est prête
                            </p>
                            <p className="mt-1 text-xs leading-4 text-[#2B1A12]/70">
                              Gardez-la sur votre téléphone pour la présenter à chaque visite.
                            </p>
                          </div>
                          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-forest/15 text-electric">
                            <Gift size={21} />
                          </div>
                        </div>

                        <div className="mt-4 rounded-xl bg-[#2B1A12]/10 px-3 py-2.5">
                          <p className="text-xs uppercase tracking-[0.16em] text-[#2B1A12]/70">
                            N° carte
                          </p>
                          <p className="mt-1 text-xs font-semibold tracking-[0.08em] text-[#2B1A12]/90">
                            {loyaltyCreated.loyalty_number}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <div className="rounded-2xl bg-[#2B1A12]/5 p-4">
                          <p className="text-xs uppercase text-[#2B1A12]/70">Points</p>
                          <p className="mt-1 text-xl font-bold">{loyaltyCreated.points_balance ?? 0}</p>
                        </div>
                        <div className="rounded-2xl bg-[#2B1A12]/5 p-4">
                          <p className="text-xs uppercase text-[#2B1A12]/70">Visites</p>
                          <p className="mt-1 text-xl font-bold">{loyaltyCreated.visit_count ?? 0}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {loyaltyCardUrl && (
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <a
                        href={loyaltyCardUrl}
                        className="flex items-center justify-center rounded-full bg-forest px-4 py-3 text-sm font-semibold text-[#FBF7F0]"
                      >
                        Ouvrir ma carte
                      </a>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(loyaltyCardUrl)}
                        className="rounded-full border border-ink/10 bg-[#F4EBDD] px-4 py-3 text-sm font-semibold text-forest"
                      >
                        Copier le lien
                      </button>
                    </div>
                  )}

                  {loyaltyCardUrl && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (navigator.share) {
                          await navigator.share({
                            title: 'Ma carte fidélité',
                            text: 'Voici ma carte fidélité.',
                            url: loyaltyCardUrl,
                          });
                          return;
                        }
                        await navigator.clipboard.writeText(loyaltyCardUrl);
                      }}
                      className="mt-3 w-full rounded-full bg-forest px-5 py-3.5 text-sm font-bold text-[#FBF7F0]"
                    >
                      Partager / enregistrer ma carte
                    </button>
                  )}

                  <button
                    onClick={() => setLoyaltyCreated(null)}
                    className="mt-3 w-full rounded-full border border-ink/10 bg-[#F4EBDD] py-3 text-sm font-semibold text-forest"
                  >
                    Retour au programme
                  </button>
                </div>
              </section>
            ) : (
              <>
                <section className="relative mt-8 overflow-hidden rounded-[32px] bg-[#FBF7F0] border border-[#E6D9C4] p-7 text-[#2B1A12] shadow-2xl">
                  <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-forest/10 blur-3xl" />

                  <div className="relative">
                    <div className="grid h-14 w-14 place-items-center rounded-2xl bg-forest/15 text-electric">
                      <Gift size={26} />
                    </div>

                    <h2 className="mt-6 max-w-[330px] font-display text-3xl leading-tight">
                      Des avantages réservés à nos clients fidèles.
                    </h2>

                    <p className="mt-3 text-sm leading-6 text-[#2B1A12]/70">
                      Cumulez des points à chaque visite et
                      profitez de récompenses exclusives.
                    </p>

                    <button
                      onClick={() => setShowLoyaltyForm(true)}
                      className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-forest px-5 py-3.5 text-sm font-bold text-[#FBF7F0]"
                    >
                      Rejoindre gratuitement
                      <ArrowRight size={16} />
                    </button>
                  </div>
                </section>

                {rewards.length > 0 && (
                  <section className="mt-8">
                    <p className="text-xs font-bold uppercase tracking-[0.25em] text-electric">
                      Vos futures récompenses
                    </p>

                    <div className="mt-4 space-y-3">
                      {rewards.map((reward) => (
                        <div
                          key={reward.id}
                          className="flex items-center justify-between gap-4 rounded-[22px] bg-[#F4EBDD] border border-[#2B1A12]/[0.08] p-4 shadow-sm ring-1 ring-ink/5"
                        >
                          <div>
                            <h3 className="font-semibold text-forest">
                              {reward.name}
                            </h3>

                            {reward.description && (
                              <p className="mt-1 text-xs leading-5 text-ink/45">
                                {reward.description}
                              </p>
                            )}
                          </div>

                          <span className="shrink-0 rounded-full bg-forest/10 px-3 py-1.5 text-xs font-bold text-electric">
                            {reward.points_required} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="mt-8 rounded-[28px] bg-[#F4EBDD] border border-[#2B1A12]/[0.08] p-6 ring-1 ring-ink/5">
                  <h3 className="font-display text-xl text-forest">
                    Comment ça marche ?
                  </h3>

                  <div className="mt-5 space-y-5">
                    <Step
                      number="01"
                      title="Inscrivez-vous"
                      text="Créez gratuitement votre carte fidélité."
                    />

                    <Step
                      number="02"
                      title="Cumulez"
                      text="À chaque achat ou visite, vous accumulez des points."
                    />

                    <Step
                      number="03"
                      title="Soyez récompensé"
                      text="Utilisez vos points pour profiter de vos avantages."
                    />
                  </div>
                </section>
              </>
            )}
          </main>
        )}
      </div>

      {/* =====================================================
          LOYALTY MODAL
      ===================================================== */}
      {showLoyaltyForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-sm">
          <div className="max-h-[92dvh] supports-[height:100dvh]:max-h-[92dvh] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#F4EBDD] px-5 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-electric">
                  Inscription gratuite
                </p>

                <h2 className="mt-1 font-display text-2xl text-forest">
                  Rejoindre la fidélité
                </h2>
              </div>

              <button
                onClick={() => setShowLoyaltyForm(false)}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink/5 text-ink/50"
              >
                <X size={17} />
              </button>
            </div>

            <form
              onSubmit={registerLoyalty}
              className="mt-6 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={loyaltyForm.first_name}
                  onChange={(e) =>
                    setLoyaltyForm({
                      ...loyaltyForm,
                      first_name: e.target.value,
                    })
                  }
                  placeholder="Prénom"
                  autoComplete="given-name"
                  autoCapitalize="words"
                  className="w-full min-w-0 rounded-2xl border border-ink/10 bg-[#F4EBDD] px-4 py-3.5 text-base outline-none focus:border-forest"
                />

                <input
                  required
                  value={loyaltyForm.last_name}
                  onChange={(e) =>
                    setLoyaltyForm({
                      ...loyaltyForm,
                      last_name: e.target.value,
                    })
                  }
                  placeholder="Nom"
                  autoComplete="family-name"
                  autoCapitalize="words"
                  className="w-full min-w-0 rounded-2xl border border-ink/10 bg-[#F4EBDD] px-4 py-3.5 text-base outline-none focus:border-forest"
                />
              </div>

              <input
                required
                type="tel"
                value={loyaltyForm.phone}
                onChange={(e) =>
                  setLoyaltyForm({
                    ...loyaltyForm,
                    phone: e.target.value,
                  })
                }
                placeholder="Téléphone WhatsApp (06 12 34 56 78)"
                autoComplete="tel"
                inputMode="tel"
                className="w-full rounded-2xl border border-ink/10 bg-[#F4EBDD] px-4 py-3.5 text-base outline-none focus:border-forest"
              />

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink/45">
                  Date de naissance
                  <span className="ml-1">(facultatif)</span>
                </label>

                <input
                  type="date"
                  value={loyaltyForm.birth_date}
                  onChange={(e) =>
                    setLoyaltyForm({
                      ...loyaltyForm,
                      birth_date: e.target.value,
                    })
                  }
                  className="w-full rounded-2xl border border-ink/10 bg-[#F4EBDD] px-4 py-3.5 text-base outline-none focus:border-forest"
                />
              </div>

              {loyaltyError && (
                <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs text-red-600">
                  {loyaltyError}
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-ink/60">
                <input type="checkbox" required className="mt-1 accent-forest" />
                <span>J’accepte les <Link to="/legal/cgu" target="_blank" rel="noopener" className="underline">conditions d’utilisation</Link> et la <Link to="/legal/confidentialite" target="_blank" rel="noopener" className="underline">politique de confidentialité</Link>, y compris l’hébergement de mes données hors du Maroc par les prestataires techniques de Kelyani.</span>
              </label>

              <button
                disabled={loyaltyLoading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-forest px-5 py-4 text-sm font-bold text-[#FBF7F0] disabled:opacity-50"
              >
                {loyaltyLoading
                  ? 'Création de votre carte...'
                  : 'Créer ma carte fidélité'}
                {!loyaltyLoading && <ArrowRight size={16} />}
              </button>

              <p className="text-center text-xs leading-4 text-ink/30">
                Vos informations sont utilisées uniquement pour
                gérer votre programme fidélité.
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   COMPONENTS
========================================================= */

function AIPremiumMenu({
  design,
  place,
  categories,
  items,
  itemsByCategory,
  template = 'editorial',
  navigation = 'scroll',
  photoMode,
}: {
  design: any;
  place: any;
  categories: MenuCategory[];
  items: MenuItem[];
  itemsByCategory: Record<string, MenuItem[]>;
  template?: 'editorial' | 'luxury' | 'cards' | 'dark';
  navigation?: 'scroll' | 'book' | 'app';
  photoMode: 'with_photos' | 'without_photos';
}) {
  const style =
    template === 'dark'
      ? 'dark'
      : template === 'cards'
        ? 'minimal'
        : template === 'luxury'
          ? 'luxury'
          : 'editorial';
  const sections = Array.isArray(design?.sections) ? design.sections : [];
  const itemMap = new Map(items.map((item) => [item.id, item]));
  const categoryMap = new Map(categories.map((category) => [category.id, category]));

  const visibleSections = sections.filter((section: any) => {
    if (section?.type === 'featured') {
      return Array.isArray(section.item_ids) && section.item_ids.some((id: string) => itemMap.has(id));
    }
    return Boolean(
      section?.category_id &&
      categoryMap.has(section.category_id) &&
      (itemsByCategory[section.category_id] ?? []).length
    );
  });

  const navSections = visibleSections.filter((section: any) => section?.title).slice(0, 12);
  const [bookPage, setBookPage] = useState(0);
  const [appSectionIndex, setAppSectionIndex] = useState(0);

  useEffect(() => {
    if (!visibleSections.length) {
      setBookPage(0);
      setAppSectionIndex(0);
      return;
    }
    setBookPage(current => Math.min(current, visibleSections.length - 1));
    setAppSectionIndex(current => Math.min(current, visibleSections.length - 1));
  }, [visibleSections.length]);

  const displaySections =
    navigation === 'book'
      ? visibleSections.slice(bookPage, bookPage + 1)
      : navigation === 'app'
        ? visibleSections.slice(appSectionIndex, appSectionIndex + 1)
        : visibleSections;

  const wallpaper =
    design?.background_image_url ||
    (Array.isArray(design?.wallpaper_library) ? design.wallpaper_library[0] : null) ||
    null;

  const palette = wallpaper
    ? {
        page: 'bg-[#F4EBDD] text-[#2B1A12]',
        body: 'bg-[#F4EBDD]',
        muted: 'text-[#2B1A12]/85',
        accent: 'text-electric',
        line: 'border-[#2B1A12]/15',
        card: 'bg-white/70 border-[#2B1A12]/15',
        product: 'text-[#2B1A12]',
      }
    : style === 'dark'
      ? {
          page: 'bg-[#EFE4D2] text-[#2B1A12]',
          body: 'bg-[#EFE4D2]',
          muted: 'text-[#2B1A12]/75',
          accent: 'text-electric',
          line: 'border-[#2B1A12]/10',
          card: 'bg-[#2B1A12]/[0.055] border-[#2B1A12]/10',
          product: 'text-[#2B1A12]',
        }
      : style === 'luxury'
        ? {
            page: 'bg-[#F4EBDD] text-forest',
            body: 'bg-[#F4EBDD]',
            muted: 'text-ink/55',
            accent: 'text-electric',
            line: 'border-electric/20',
            card: 'bg-[#F4EBDD] border-electric/15',
            product: 'text-forest',
          }
        : {
              page: 'bg-[#F4EBDD] text-forest',
              body: 'bg-[#F4EBDD]',
              muted: 'text-ink/55',
              accent: 'text-electric',
              line: 'border-forest/10',
              card: 'bg-[#F4EBDD] border-ink/10',
              product: 'text-forest',
            };

  const scrollToSection = (index: number) => {
    document.getElementById(`ai-menu-section-${index}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="relative mt-2 overflow-hidden">
      <section className="relative px-5 pb-10 pt-7">
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.34em] text-electric">
            {design.hero?.eyebrow || place.name || 'La carte'}
          </p>
          <h1 className="mt-2 max-w-[430px] font-display text-[42px] leading-[0.94] text-[#2B1A12]">
            {design.hero?.title || place.name || 'Notre menu'}
          </h1>
          {design.hero?.subtitle && (
            <p className="mt-4 max-w-[390px] text-sm leading-6 text-[#2B1A12]/85">
              {design.hero.subtitle}
            </p>
          )}
        </div>
      </section>

      {navigation === 'app' && navSections.length > 1 && (
        <>
          <style>{`
            .menu-category-scrollbar {
              scrollbar-width: none;
              -ms-overflow-style: none;
            }
            .menu-category-scrollbar::-webkit-scrollbar {
              display: none;
              width: 0;
              height: 0;
            }
          `}</style>
<div
          className="menu-category-scrollbar sticky top-0 z-20 overflow-x-auto border-b border-[#2B1A12]/10 px-5 py-3"
        >
          <div className="flex min-w-max gap-2">
            {navSections.map((section: any, index: number) => (
              <button
                key={`nav-${index}`}
                type="button"
                onClick={() => setAppSectionIndex(visibleSections.indexOf(section))}
                className={
                  'rounded-full border px-4 py-2 text-xs font-semibold shadow-sm ' +
                  (visibleSections.indexOf(section) === appSectionIndex
                    ? 'border-electric/60 bg-forest text-forest'
                    : 'border-[#2B1A12]/20 bg-white/70 text-[#2B1A12]')
                }
              >
                {section.title}
              </button>
            ))}
          </div>
        </div>
        </>
      )}

      <div className="relative px-5 pb-14 pt-8">

        {navigation === 'book' && visibleSections.length > 0 && (
          <div className="mb-7 flex items-center justify-between gap-3 rounded-2xl border border-[#2B1A12]/10 bg-white/70 px-3 py-2.5">
            <button
              type="button"
              disabled={bookPage === 0}
              onClick={() => setBookPage(page => Math.max(0, page - 1))}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B1A12]/15 px-3 py-2 text-xs font-semibold text-[#2B1A12] disabled:opacity-30"
            >
              <ChevronLeft size={13} /> Précédent
            </button>
            <span className="text-xs font-bold text-electric">
              Page {bookPage + 1}/{visibleSections.length}
            </span>
            <button
              type="button"
              disabled={bookPage >= visibleSections.length - 1}
              onClick={() => setBookPage(page => Math.min(visibleSections.length - 1, page + 1))}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B1A12]/15 px-3 py-2 text-xs font-semibold text-[#2B1A12] disabled:opacity-30"
            >
              Suivant <ChevronRight size={13} />
            </button>
          </div>
        )}

        <div className="relative z-10">
        {(design.intro?.title || design.intro?.text) && (
          <section
            className={
              wallpaper
                ? 'mb-8 px-1 py-2'
                : `mb-10 rounded-[28px] border p-5 shadow-xl ${palette.card}`
            }
          >
            {design.intro.title && (
              <h2 className={`font-display text-2xl ${wallpaper ? 'text-[#2B1A12]' : palette.product}`}>
                {design.intro.title}
              </h2>
            )}
            {design.intro.text && (
              <p className={`mt-2 text-sm leading-6 ${wallpaper ? 'text-[#2B1A12]/85' : palette.muted}`}>
                {design.intro.text}
              </p>
            )}
          </section>
        )}

        <div className="space-y-12">
          {displaySections.map((section: any, index: number) => {
            const sectionItems =
              section.type === 'featured'
                ? (section.item_ids ?? [])
                    .map((id: string) => itemMap.get(id))
                    .filter(Boolean) as MenuItem[]
                : (itemsByCategory[section.category_id] ?? []);

            if (!sectionItems.length) return null;

            const layout = wallpaper
              ? 'list'
              : section.type === 'featured'
                ? 'feature'
                : section.layout === 'list'
                  ? 'list'
                  : section.layout === 'feature'
                    ? 'feature'
                    : 'grid';

            return (
              <section
                id={`ai-menu-section-${index}`}
                key={`${section.type}-${section.category_id ?? index}-${index}`}
                className={`scroll-mt-20 ${wallpaper ? 'relative rounded-[30px] border border-[#2B1A12]/10 p-5' : ''}`}
              >
                <div className="relative">
                  <div className="mb-5">
                  <div className="flex items-center gap-3">
                    <span className={`h-px w-8 ${style === 'dark' ? 'bg-forest/50' : 'bg-forest'}`} />
                    <p className={`text-xs font-bold uppercase tracking-[0.3em] ${palette.accent}`}>
                      {section.type === 'featured' ? 'Les signatures' : 'La sélection'}
                    </p>
                  </div>
                  <h2 className={`mt-2 font-display text-[30px] leading-tight ${palette.product}`}>
                    {section.title}
                  </h2>
                  {section.subtitle && (
                    <p className={`mt-1.5 max-w-[390px] text-xs leading-5 ${palette.muted}`}>
                      {section.subtitle}
                    </p>
                  )}
                  </div>

                  {layout === 'feature' ? (
                  <div className="space-y-4">
                    {sectionItems.slice(0, 4).map((item) => (
                      <article
                        key={item.id}
                        className={`overflow-hidden rounded-[26px] border shadow-sm ${palette.card}`}
                      >
                        {photoMode === 'with_photos' && item.image_url && (
                          <img src={item.image_url} alt="" className="h-48 w-full object-cover" />
                        )}
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-4">
                            <h3 className={`text-[16px] font-bold leading-5 ${palette.product}`}>
                              {item.name}
                            </h3>
                            <span className={`shrink-0 text-sm font-bold ${palette.accent}`}>
                              {Number(item.price).toLocaleString('fr-FR')} MAD
                            </span>
                          </div>
                          {item.description && (
                            <p className={`mt-2 text-xs leading-5 ${palette.muted}`}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : layout === 'grid' ? (
                  <div className="grid grid-cols-2 gap-3">
                    {sectionItems.map((item) => (
                      <article
                        key={item.id}
                        className={`overflow-hidden rounded-[22px] border shadow-sm ${palette.card}`}
                      >
                        {photoMode === 'with_photos' && item.image_url ? (
                          <img src={item.image_url} alt="" className="aspect-[1.15] w-full object-cover" />
                        ) : null}
                        <div className="p-3.5">
                          <h3 className={`line-clamp-2 text-sm font-bold leading-5 ${palette.product}`}>
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className={`mt-1.5 line-clamp-3 text-xs leading-4 ${palette.muted}`}>
                              {item.description}
                            </p>
                          )}
                          <p className={`mt-3 text-sm font-bold ${palette.accent}`}>
                            {Number(item.price).toLocaleString('fr-FR')} MAD
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : wallpaper ? (
                  <div className="space-y-3">
                    {sectionItems.map((item) => (
                      <article
                        key={item.id}
                        className="flex items-center gap-3 overflow-hidden rounded-[22px] border border-[#2B1A12]/15 bg-white/70 p-2.5 shadow-lg"
                      >
                        {photoMode === 'with_photos' && item.image_url ? (
                          <img
                            src={item.image_url}
                            alt=""
                            className="h-[74px] w-[74px] shrink-0 rounded-[16px] object-cover"
                          />
                        ) : (
                          <div className="h-[74px] w-[74px] shrink-0 rounded-[16px] bg-[#2B1A12]/10" />
                        )}
                        <div className="min-w-0 flex-1 py-1">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-[14px] font-bold leading-5 text-[#2B1A12]">
                              {item.name}
                            </h3>
                            <span className="shrink-0 text-[13px] font-bold text-electric">
                              {Number(item.price).toLocaleString('fr-FR')} MAD
                            </span>
                          </div>
                          {item.description && (
                            <p className="mt-1 text-xs leading-4 text-[#2B1A12]/80">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className={`overflow-hidden rounded-[24px] border shadow-sm ${palette.card}`}>
                    {sectionItems.map((item) => (
                      <article
                        key={item.id}
                        className="flex items-start justify-between gap-4 border-b border-current/10 p-4 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <h3 className={`text-[15px] font-semibold leading-5 ${palette.product}`}>
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className={`mt-1 text-xs leading-5 ${palette.muted}`}>
                              {item.description}
                            </p>
                          )}
                        </div>
                        <span className={`shrink-0 text-sm font-bold ${palette.accent}`}>
                          {Number(item.price).toLocaleString('fr-FR')} MAD
                        </span>
                      </article>
                    ))}
                  </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}

function BackButton({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 text-xs font-semibold text-forest"
    >
      <ArrowLeft size={15} />
      Accueil
    </button>
  );
}

function Empty({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="mt-8 rounded-[28px] bg-[#F4EBDD] border border-[#2B1A12]/[0.08] p-8 text-center ring-1 ring-ink/5">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-forest/5 text-forest">
        {icon}
      </div>

      <h2 className="mt-4 font-display text-xl text-forest">
        {title}
      </h2>

      <p className="mt-2 text-sm leading-6 text-ink/45">
        {text}
      </p>
    </div>
  );
}

function Step({
  number,
  title,
  text,
}: {
  number: string;
  title: string;
  text: string;
}) {
  return (
    <div className="flex gap-4">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest/10 text-xs font-bold text-electric">
        {number}
      </div>

      <div>
        <h4 className="text-sm font-semibold text-forest">
          {title}
        </h4>

        <p className="mt-1 text-xs leading-5 text-ink/45">
          {text}
        </p>
      </div>
    </div>
  );
}

function TableTile({
  icon,
  title,
  subtitle,
  onClick,
  href,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick?: () => void;
  href?: string;
}) {
  const className = 'flex min-h-[112px] flex-col gap-2 rounded-[20px] border border-[#E6D9C4] bg-[#FBF7F0] p-4 text-left text-[#2B1A12] transition active:scale-[0.98]';
  const content = (
    <>
      <span className="text-[#4A2C1D]" aria-hidden="true">{icon}</span>
      <span className="text-[15px] font-bold">{title}</span>
      <span className="truncate text-xs text-[#6B5444]">{subtitle}</span>
    </>
  );
  if (href) {
    const external = href.startsWith('http');
    return (
      <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined} className={className}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function WifiActionRow({
  establishmentId,
}: {
  establishmentId: string;
}) {
  const [wifi, setWifi] = useState<{
    network_name: string;
    wifi_password: string;
  } | null>(null);
  const [copied, setCopied] = useState<'network' | 'password' | ''>('');

  useEffect(() => {
    let cancelled = false;

    const loadWifi = async () => {
      try {
        const { data, error } = await supabase.rpc('get_public_wifi', {
          p_establishment_id: establishmentId,
        });

        if (error) {
          console.error('Erreur lors du chargement du Wi-Fi:', error);
          return;
        }

        const wifiData = Array.isArray(data) ? data[0] : data;

        if (!cancelled && wifiData?.network_name) {
          setWifi({
            network_name: wifiData.network_name,
            wifi_password: wifiData.wifi_password || '',
          });
        }
      } catch (error) {
        console.error('Erreur inattendue lors du chargement du Wi-Fi:', error);
      }
    };

    void loadWifi();

    return () => {
      cancelled = true;
    };
  }, [establishmentId]);

  const copy = async (value: string, type: 'network' | 'password') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(type);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {
      // Clipboard may be unavailable in some browsers.
    }
  };

  if (!wifi) return null;

  return (
    <section className="rounded-[22px] border border-[#E6D9C4] bg-[#FBF7F0] p-4 text-[#2B1A12]" aria-label="Wi-Fi">
      <div className="flex items-center gap-2.5">
        <Wifi size={21} className="text-[#4A2C1D]" aria-hidden="true" />
        <h2 className="text-[15px] font-bold">Wi-Fi gratuit</h2>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#6B5444]">Réseau</p>
          <p className="break-all text-sm font-semibold">{wifi.network_name}</p>
        </div>
        <button
          type="button"
          onClick={() => copy(wifi.network_name, 'network')}
          className="min-h-[44px] shrink-0 rounded-[14px] bg-[#EFE4D2] px-4 text-sm font-semibold text-[#2B1A12]"
        >
          {copied === 'network' ? 'Copié' : 'Copier'}
        </button>
      </div>
      <div className="my-3 h-px bg-[#E6D9C4]" />
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#6B5444]">Mot de passe</p>
          <p className="break-all text-base font-bold tracking-wide">{wifi.wifi_password || 'Aucun mot de passe'}</p>
        </div>
        {wifi.wifi_password && (
          <button
            type="button"
            onClick={() => copy(wifi.wifi_password, 'password')}
            className="min-h-[44px] shrink-0 rounded-[14px] bg-[#4A2C1D] px-4 text-sm font-bold text-[#FBF7F0]"
          >
            {copied === 'password' ? 'Copié' : 'Copier'}
          </button>
        )}
      </div>
    </section>
  );
}
