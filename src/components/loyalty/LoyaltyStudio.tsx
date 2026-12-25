import { compressImage } from '@/lib/compressImage';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Gift,
  Bell,
  ImagePlus,
  Loader2,
  Percent,
  Rocket,
  Save,
  Trophy,
  Settings2,
  Sparkles,
  Stamp,
  Star,
  Trash2,
  UserPlus,
  UsersRound,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { WALLET_TEMPLATES as LOYALTY_CARD_TEMPLATES } from '@/components/LoyaltyCardVisual';
import { CARD_CATEGORY_TEMPLATES, DEFAULT_PASS_TEMPLATE_ID, QR_FRAMES, QR_SIZES, getCategoryTemplate, isCategoryTemplate, resolvePassTemplate, type QrFrame, type QrSize } from '@/components/loyalty/cardTemplates';
import { WalletPassCard } from '@/components/loyalty/WalletPassCard';
import {
  useLoyaltyManager,
  type LoyaltyProgramType,
  type LoyaltyReferralBonusType,
  type LoyaltyReferralConfig,
} from '@/hooks/useLoyaltyManager';
import LoyaltyPreview from './LoyaltyPreview';
import WalletImageCropEditor from './WalletImageCropEditor';
import AppleStripPreview from './AppleStripPreview';
import { toJpeg } from '@/lib/toJpeg';
import { lookFor, appleLook } from '../../../supabase/functions/apple-wallet-create-pass/templates.ts';
import LoyaltyRaffleStudio from './LoyaltyRaffleStudio';
import LoyaltyTierStudio from './LoyaltyTierStudio';
import LoyaltyCrmSegments from './LoyaltyCrmSegments';
import LoyaltyNotificationsPanel from '@/components/admin/LoyaltyNotificationsPanel';
import SmartMarketingCenter from '@/pages/SmartMarketingCenter';
import {
  APPLE_WALLET_FIELD_LABELS,
  APPLE_WALLET_TEMPLATES,
  GOOGLE_WALLET_FIELD_OPTIONS,
  GOOGLE_WALLET_TEMPLATES,
  appleTemplateAsPassTemplate,
  getAppleWalletTemplate,
  googleWalletTextColor,
  normalizeGoogleWalletBackgroundColor,
  normalizeNardoBackgroundColor,
  normalizeNardoCardColor,
  type GoogleWalletTemplate,
  type GoogleWalletFieldKey,
} from './walletTemplates';
import { walletBannerBlob, walletBannerDataUrl } from './walletBanner';
import type { LoyaltyExperienceConfig, LoyaltyExperienceReward } from './LoyaltyExperience';
import { friendlyError } from '@/lib/userError';

type Props = { establishmentId: string };
type TabId = 'settings' | 'rewards' | 'referral' | 'tiers' | 'raffle' | 'crm' | 'notifications' | 'design' | 'googleWallet' | 'appleWallet' | 'smart';
type RewardType = 'GIFT' | 'DISCOUNT';

type WalletCatalogEntry = {
  id: string;
  design_key: string;
  display_name: string;
  publication_status: 'draft' | 'pending_validation' | 'published' | 'error' | 'archived';
  google_review_status: string | null;
  google_class_id: string | null;
};

type Reward = {
  id: string;
  name: string;
  description: string | null;
  points_required: number;
  active: boolean;
  reward_type: RewardType;
  discount_percent: number | null;
  discount_max_amount: number | null;
};

type RewardDraft = {
  id: string | null;
  name: string;
  description: string;
  pointsRequired: number;
  rewardType: RewardType;
  discountPercent: number;
  discountMaxAmount: number | null;
};

type DesignState = {
  templateId: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  buttonColor: string;
  borderRadius: number;
  wallpaperUrl: string | null;
  wallpaperUrls: string[];
  logoUrl: string | null;
  stampStyle: 'circles' | 'squares' | 'stars' | 'hearts';
  qrSize: QrSize;
  qrFrame: QrFrame;
  published: boolean;
};

type WalletDesignState = {
  backgroundColor: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  logoUrl: string;
  heroImageSourceUrl: string;
  heroImageUrl: string;
  appleHeroImageUrl: string;
  appleHeroSourceUrl: string;
  appleBackgroundColor: string;
  appleTextColor: string;
  appleAccentColor: string;
  /** Light effect of the chosen iPhone card; absent on cards saved before it existed. */
  appleEffect?: string;
  cardTitle: string;
  headerText: string;
  footerText: string;
  showPoints: boolean;
  showQr: boolean;
  googleTemplateId: string;
  googleTemplateLayouts: Record<string, GoogleWalletFieldKey[][]>;
  googleCustomTemplates: GoogleWalletTemplate[];
  appleTemplateId: string;
  googleClassId?: string;
  googleClassStatus?: string;
};

const DEFAULT_WALLET_DESIGN: WalletDesignState = {
  backgroundColor: '#F4EBDD',
  primaryColor: '#686D76',
  accentColor: '#8A5226',
  textColor: '#FFFFFF',
  logoUrl: '',
  heroImageSourceUrl: '',
  heroImageUrl: '',
  appleHeroImageUrl: '',
  appleHeroSourceUrl: '',
  appleBackgroundColor: '',
  appleTextColor: '',
  appleAccentColor: '',
  cardTitle: 'KELYANI',
  headerText: 'Carte de fidélité',
  footerText: 'Présentez votre carte à chaque visite',
  showPoints: true,
  showQr: true,
  googleTemplateId: 'google-balance-ledger',
  googleTemplateLayouts: {},
  googleCustomTemplates: [],
  appleTemplateId: 'apple-theme-signature',
};

const DEFAULT_DESIGN: DesignState = {
  templateId: DEFAULT_PASS_TEMPLATE_ID,
  primaryColor: '#686D76',
  secondaryColor: '#686D76',
  backgroundColor: '#F4EBDD',
  textColor: '#FFFFFF',
  buttonColor: '#686D76',
  borderRadius: 34,
  wallpaperUrl: null,
  wallpaperUrls: [],
  logoUrl: null,
  stampStyle: 'circles',
  qrSize: 'medium',
  qrFrame: 'white',
  published: false,
};

const TABS: { id: TabId; label: string; caption: string; icon: typeof Settings2 }[] = [
  { id: 'settings', label: 'Paramètres', caption: 'Programme', icon: Settings2 },
  { id: 'rewards', label: 'Récompenses', caption: 'Catalogue', icon: Gift },
  { id: 'referral', label: 'Parrainage', caption: 'Acquisition', icon: Rocket },
  { id: 'tiers', label: 'Niveaux', caption: 'Clients', icon: Trophy },
  { id: 'raffle', label: 'Tombola', caption: 'Gagnants', icon: Trophy },
  { id: 'crm', label: 'Mes clients', caption: 'Clients & segments', icon: UsersRound },
  { id: 'notifications', label: 'Notifications', caption: 'Communication', icon: Bell },
  { id: 'smart', label: 'Smart Marketing', caption: '10 automations', icon: Sparkles },
  { id: 'googleWallet', label: 'Google Wallet', caption: 'Carte Android', icon: CreditCard },
  { id: 'appleWallet', label: 'Apple Wallet', caption: 'Carte iPhone', icon: CreditCard },
];

const TYPES: {
  id: LoyaltyProgramType;
  label: string;
  description: string;
  icon: typeof Stamp;
}[] = [
  { id: 'STAMP', label: 'Tampons', description: 'Un tampon par visite et une récompense à l’objectif.', icon: Stamp },
  { id: 'POINTS_REWARD', label: 'Points + cadeaux', description: 'X MAD = Y points, puis échange contre des cadeaux.', icon: Star },
  { id: 'POINTS_DISCOUNT', label: 'Points + réduction', description: 'Accumulez des points et débloquez une réduction.', icon: Percent },
];

const emptyReward: RewardDraft = {
  id: null,
  name: '',
  description: '',
  pointsRequired: 100,
  rewardType: 'GIFT',
  discountPercent: 10,
  discountMaxAmount: null,
};

function bonusLabel(type: LoyaltyReferralBonusType, value: number) {
  if (type === 'STAMP') return `${value} tampon(s)`;
  if (type === 'REDUCTION') return `${value}% de réduction`;
  return `${value} point(s)`;
}

function normalizeReward(row: Record<string, unknown>): Reward {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    description: row.description ? String(row.description) : null,
    points_required: Number(row.points_required ?? 0),
    active: row.active !== false,
    reward_type: row.reward_type === 'DISCOUNT' ? 'DISCOUNT' : 'GIFT',
    discount_percent: row.discount_percent == null ? null : Number(row.discount_percent),
    discount_max_amount: row.discount_max_amount == null ? null : Number(row.discount_max_amount),
  };
}

/** Same rule as the Google Wallet publisher: any color except blue-dominant ones. */
function normalizeWalletBackgroundColor(value: unknown, fallback = '#F4EBDD'): string {
  const candidate = typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : fallback;
  const red = Number.parseInt(candidate.slice(1, 3), 16);
  const green = Number.parseInt(candidate.slice(3, 5), 16);
  const blue = Number.parseInt(candidate.slice(5, 7), 16);
  return blue - red >= 35 && blue - green >= 35 ? '#686D76' : candidate;
}

export default function LoyaltyStudio({ establishmentId }: Props) {
  const manager = useLoyaltyManager(establishmentId);
  const { role } = useAuth();
  const isAdmin = role === 'admin';
  const [ownsEstablishment, setOwnsEstablishment] = useState(false);
  const canManageWallet = isAdmin || ownsEstablishment;
  const [tab, setTab] = useState<TabId>(() => (new URLSearchParams(window.location.search).get('tab') === 'crm' ? 'crm' : 'settings'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [referralStats, setReferralStats] = useState(0);
  const [program, setProgram] = useState({
    programType: 'POINTS_REWARD' as LoyaltyProgramType,
    stampGoal: 10,
    stampRewardName: 'Cadeau fidélité',
    stampRewardDescription: '',
    pointsPerCurrency: 1,
    discountPointsThreshold: 1000,
    discountPercent: 10,
    discountValidDays: 7,
    enabled: true,
  });
  const [referral, setReferral] = useState<LoyaltyReferralConfig>({
    enabled: false,
    referrer_bonus_type: 'POINTS',
    referrer_bonus_value: 50,
    referee_bonus_type: 'POINTS',
    referee_bonus_value: 0,
    max_referrals: null,
    referrer_bonus_points: 50,
    referee_bonus_points: 0,
  });
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [rewardDraft, setRewardDraft] = useState<RewardDraft>(emptyReward);
  const [rewardSaving, setRewardSaving] = useState(false);
  const [conversionMad, setConversionMad] = useState(1);
  const [conversionPoints, setConversionPoints] = useState(1);
  const [design, setDesign] = useState<DesignState>(DEFAULT_DESIGN);
  const [walletDesign, setWalletDesign] = useState<WalletDesignState>(DEFAULT_WALLET_DESIGN);
  const [walletCropPlatform, setWalletCropPlatform] = useState<'google' | 'apple' | null>(null);
  const [walletCatalog, setWalletCatalog] = useState<WalletCatalogEntry[]>([]);
  const [publishingWalletKey, setPublishingWalletKey] = useState<string | null>(null);
  const [creatingGoogleTemplate, setCreatingGoogleTemplate] = useState(false);
  const [newGoogleTemplateName, setNewGoogleTemplateName] = useState('');
  const [establishment, setEstablishment] = useState({
    name: 'Votre établissement',
    logoUrl: null as string | null,
  });
  const wallpaperInput = useRef<HTMLInputElement>(null);
  const walletHeroInput = useRef<HTMLInputElement>(null);
  const appleHeroInput = useRef<HTMLInputElement>(null);
  const appleCarouselRef = useRef<HTMLDivElement>(null);
  const [appleCarouselIndex, setAppleCarouselIndex] = useState(0);
  const scrollAppleCarousel = (direction: 1 | -1) => {
    const el = appleCarouselRef.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    el.scrollBy({ left: direction * (first.offsetWidth + 16), behavior: 'smooth' });
  };
  const designHydratedRef = useRef(false);
  const previewChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [previewChannelReady, setPreviewChannelReady] = useState(false);
  const liveDesignTimerRef = useRef<number | null>(null);
  const googleTemplates = [...GOOGLE_WALLET_TEMPLATES, ...(walletDesign.googleCustomTemplates ?? [])];
  const getGoogleTemplate = (id: string) => googleTemplates.find(template => template.id === id) ?? GOOGLE_WALLET_TEMPLATES[0];

  const load = async () => {
    if (!establishmentId) return;
    setLoading(true);
    setMessage('');

    try {
      const [{ data: place }, settings, referralState, referralStateStats, { data: designData }, { data: rewardData }] =
        await Promise.all([
          supabase.from('establishments').select('name,logo_url').eq('id', establishmentId).maybeSingle(),
          manager.getProgramSettings(),
          manager.getReferralConfig(),
          manager.getReferralStats(),
          supabase.rpc('get_loyalty_card_builder_config', { p_establishment_id: establishmentId }),
          supabase
            .from('loyalty_rewards')
            .select('id,name,description,points_required,active,reward_type,discount_percent,discount_max_amount')
            .eq('establishment_id', establishmentId)
            .order('points_required', { ascending: true }),
        ]);

      if (place) {
        setEstablishment({
          name: place.name || 'Votre établissement',
          logoUrl: place.logo_url || null,
        });
      }

      setProgram({
        programType: settings.programType,
        stampGoal: settings.stampGoal,
        stampRewardName: settings.stampRewardName || 'Cadeau fidélité',
        stampRewardDescription: settings.stampRewardDescription || '',
        pointsPerCurrency: settings.pointsPerCurrency,
        discountPointsThreshold: settings.discountPointsThreshold,
        discountPercent: settings.discountPercent ?? 10,
        discountValidDays: settings.discountValidDays,
        enabled: settings.enabled,
      });

      setConversionMad(1);
      setConversionPoints(settings.pointsPerCurrency);
      setReferral(referralState.draftConfig);
      setReferralStats(referralStateStats.acquiredCount);
      setRewards(
        ((rewardData ?? []) as unknown as Record<string, unknown>[]).map(normalizeReward),
      );

      const { data: walletRows, error: walletRowsError } = await supabase
        .from('loyalty_wallet_design_catalog')
        .select('id,design_key,display_name,publication_status,google_review_status,google_class_id')
        .eq('establishment_id', establishmentId)
        .order('created_at', { ascending: true });
      if (walletRowsError) throw walletRowsError;
      setWalletCatalog((walletRows ?? []) as WalletCatalogEntry[]);

      const row = Array.isArray(designData) ? designData[0] : designData;
      if (row) {
        const cfg = row.design_config ?? {};
        const categoryTemplate = isCategoryTemplate(resolvePassTemplate(row.template_id).id);
        setWalletDesign({ ...DEFAULT_WALLET_DESIGN, ...(cfg.wallet_design ?? {}), backgroundColor: categoryTemplate ? normalizeWalletBackgroundColor(cfg.wallet_design?.backgroundColor ?? DEFAULT_WALLET_DESIGN.backgroundColor) : normalizeGoogleWalletBackgroundColor(cfg.wallet_design?.backgroundColor ?? DEFAULT_WALLET_DESIGN.backgroundColor) });
        setDesign({
          ...DEFAULT_DESIGN,
          templateId: resolvePassTemplate(row.template_id).id,
          primaryColor: categoryTemplate ? (row.primary_color ?? DEFAULT_DESIGN.primaryColor) : normalizeNardoCardColor(row.primary_color, DEFAULT_DESIGN.primaryColor),
          secondaryColor: categoryTemplate ? (row.secondary_color ?? DEFAULT_DESIGN.secondaryColor) : normalizeNardoCardColor(row.secondary_color, DEFAULT_DESIGN.secondaryColor),
          backgroundColor: categoryTemplate ? (row.background_color ?? DEFAULT_DESIGN.backgroundColor) : normalizeNardoBackgroundColor(row.background_color ?? DEFAULT_DESIGN.backgroundColor, DEFAULT_DESIGN.backgroundColor),
          textColor: row.text_color ?? DEFAULT_DESIGN.textColor,
          buttonColor: categoryTemplate ? (row.button_color ?? DEFAULT_DESIGN.buttonColor) : normalizeNardoCardColor(row.button_color, DEFAULT_DESIGN.buttonColor),
          borderRadius: Number(row.border_radius ?? DEFAULT_DESIGN.borderRadius),
          wallpaperUrl: cfg.background_image_url ?? cfg.wallpaperUrl ?? null,
          wallpaperUrls: Array.isArray(cfg.wallpaper_urls)
            ? cfg.wallpaper_urls.filter((url: unknown): url is string => typeof url === 'string' && url.length > 0)
            : (cfg.background_image_url ?? cfg.wallpaperUrl ? [cfg.background_image_url ?? cfg.wallpaperUrl] : []),
          logoUrl: cfg.logo_url ?? place?.logo_url ?? null,
          stampStyle: cfg.stamp_style ?? 'circles',
          qrSize: cfg.qr_size ?? 'medium',
          qrFrame: cfg.qr_frame ?? 'white',
          published: Boolean(row.published),
        });
      }
    } catch (error) {
      setMessage(friendlyError(error, 'Impossible de charger le Loyalty Studio.'));
    } finally {
      setLoading(false);
      designHydratedRef.current = true;
    }
  };

  useEffect(() => {
    let active = true;
    if (isAdmin) {
      setOwnsEstablishment(true);
      return () => { active = false; };
    }
    void supabase.rpc('user_owns_establishment', { target_establishment_id: establishmentId })
      .then(({ data, error }) => {
        if (active) setOwnsEstablishment(!error && data === true);
      });
    return () => { active = false; };
  }, [isAdmin, establishmentId]);

  useEffect(() => {
    if (!canManageWallet && (tab === 'design' || tab === 'googleWallet' || tab === 'appleWallet')) setTab('settings');
  }, [canManageWallet, tab]);

  useEffect(() => {
    designHydratedRef.current = false;
    void load();
  }, [establishmentId]);

  useEffect(() => {
    if (!establishmentId) return;

    setPreviewChannelReady(false);
    const channel = supabase.channel(`loyalty-design-preview-${establishmentId}`);
    previewChannelRef.current = channel;

    void channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') setPreviewChannelReady(true);
    });

    return () => {
      previewChannelRef.current = null;
      setPreviewChannelReady(false);
      void supabase.removeChannel(channel);
    };
  }, [establishmentId]);

  const previewConfig = useMemo<LoyaltyExperienceConfig>(() => ({
    type: program.programType,
    establishmentName: establishment.name,
    logoUrl: design.logoUrl || establishment.logoUrl,
    coverImageUrl: design.wallpaperUrl,
    primaryColor: design.primaryColor,
    secondaryColor: design.secondaryColor,
    backgroundColor: design.backgroundColor,
    textColor: design.textColor,
    borderRadius: design.borderRadius,
    customerName: 'Votre client',
    pointsBalance: 720,
    pointsGoal: Math.max(1000, rewards[0]?.points_required ?? 1000),
    visits: Math.min(4, program.stampGoal),
    visitGoal: program.stampGoal,
    rewardName: program.stampRewardName || rewards[0]?.name || 'Cadeau fidélité',
    rewardDescription: program.stampRewardDescription,
    discountPercent: program.discountPercent,
    discountValidDays: program.discountValidDays,
    discountPointsThreshold: program.discountPointsThreshold,
    rewards: rewards.filter(r => r.active).map(r => ({
      id: r.id,
      name: r.name,
      description: r.description,
      points_required: r.points_required,
    })) as LoyaltyExperienceReward[],
    qrValue: 'https://tapmarrakech.vercel.app/',
    templateId: design.templateId,
    published: design.published,
    stampStyle: design.stampStyle,
    qrSize: design.qrSize,
    qrFrame: design.qrFrame,
  }), [program, design, establishment, rewards]);

  useEffect(() => {
    if (!canManageWallet || !establishmentId || !designHydratedRef.current) return;

    if (liveDesignTimerRef.current !== null) {
      window.clearTimeout(liveDesignTimerRef.current);
    }

    liveDesignTimerRef.current = window.setTimeout(async () => {
      liveDesignTimerRef.current = null;

      const designConfig = {
        background_image_url: design.wallpaperUrl,
        wallpaperUrl: design.wallpaperUrl,
        wallpaper_urls: design.wallpaperUrls,
        logo_url: design.logoUrl || establishment.logoUrl,
        loyaltyType: program.programType,
        card_mode: program.programType,
        stamp_style: design.stampStyle,
        qr_size: design.qrSize,
        qr_frame: design.qrFrame,
        rewardName: program.stampRewardName || rewards[0]?.name || 'Cadeau fidélité',
        rewardDescription: program.stampRewardDescription,
        pointsPerCurrency: program.pointsPerCurrency,
        discountPointsThreshold: program.discountPointsThreshold,
        discountPercent: program.discountPercent,
        discountValidDays: program.discountValidDays,
        wallet_design: walletDesign,
      };

      const { error } = await supabase.rpc('save_loyalty_card_builder_config', {
        p_establishment_id: establishmentId,
        p_design_config: designConfig,
        p_template_id: design.templateId,
        p_primary_color: design.primaryColor,
        p_secondary_color: design.secondaryColor,
        p_background_color: design.backgroundColor,
        p_text_color: design.textColor,
        p_button_color: design.buttonColor,
        p_border_radius: design.borderRadius,
        p_published: true,
      });

      if (!error) {
        setDesign(current => current.published ? current : { ...current, published: true });
      }
    }, 180);

    return () => {
      if (liveDesignTimerRef.current !== null) {
        window.clearTimeout(liveDesignTimerRef.current);
        liveDesignTimerRef.current = null;
      }
    };
  }, [
    establishmentId,
    design,
    walletDesign,
    establishment.logoUrl,
    program.programType,
    program.stampRewardName,
    program.stampRewardDescription,
    program.pointsPerCurrency,
    program.discountPointsThreshold,
    program.discountPercent,
    program.discountValidDays,
    rewards,
  ]);

  useEffect(() => {
    if (!establishmentId || !previewChannelRef.current || !previewChannelReady) return;

    void previewChannelRef.current.send({
      type: 'broadcast',
      event: 'loyalty-design-preview',
      payload: {
        establishmentId,
        design: {
          template_id: design.templateId,
          primary_color: design.primaryColor,
          secondary_color: design.secondaryColor,
          background_color: design.backgroundColor,
          text_color: design.textColor,
          button_color: design.buttonColor,
          border_radius: design.borderRadius,
        },
        designConfig: {
          background_image_url: design.wallpaperUrl,
          wallpaperUrl: design.wallpaperUrl,
          wallpaper_urls: design.wallpaperUrls,
          logo_url: design.logoUrl || establishment.logoUrl,
          loyaltyType: program.programType,
          card_mode: program.programType,
          stamp_style: design.stampStyle,
          qr_size: design.qrSize,
          qr_frame: design.qrFrame,
          rewardName: program.stampRewardName || rewards[0]?.name || 'Cadeau fidélité',
          rewardDescription: program.stampRewardDescription,
          pointsPerCurrency: program.pointsPerCurrency,
          discountPointsThreshold: program.discountPointsThreshold,
          discountPercent: program.discountPercent,
          discountValidDays: program.discountValidDays,
        },
      },
    });
  }, [establishmentId, design, walletDesign, establishment.logoUrl, program, rewards, previewChannelReady]);

  const selectTemplate = (id: string) => {
    const category = getCategoryTemplate(id);
    if (category) {
      setDesign(current => ({
        ...current,
        templateId: id,
        primaryColor: category.backgroundEnd,
        secondaryColor: category.accent,
        backgroundColor: category.background,
        textColor: category.text,
        buttonColor: category.accent,
        published: false,
      }));
      // Google Wallet follows the same color; the admin still publishes it from its tab.
      setWalletDesign(current => ({ ...current, backgroundColor: normalizeWalletBackgroundColor(category.background) }));
      return;
    }
    const template = LOYALTY_CARD_TEMPLATES[id as keyof typeof LOYALTY_CARD_TEMPLATES];
    if (!template) return;

    setDesign(current => ({
      ...current,
      templateId: id,
      primaryColor: template.primary,
      secondaryColor: template.accent,
      backgroundColor: template.background,
      textColor: template.text,
      buttonColor: template.primary,
    }));
  };

  const updateColor = (key: keyof Pick<DesignState, 'primaryColor' | 'secondaryColor' | 'backgroundColor' | 'textColor' | 'buttonColor'>, value: string) => {
    setDesign(current => ({ ...current, templateId: 'custom', [key]: key === 'backgroundColor' ? normalizeNardoBackgroundColor(value) : value }));
  };

  const uploadWallpaper = async (original: File) => {
    if (!original.type.startsWith('image/')) return;
    if (original.size > 8 * 1024 * 1024) {
      setMessage('Image trop lourde (8 Mo maximum).');
      return;
    }

    setSaving(true);
    try {
      const file = await compressImage(original, 'photo');
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `loyalty-cards/${establishmentId}/wallpaper-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('loyalty-assets')
        .upload(path, file, { upsert: true, contentType: file.type });

      if (error) throw error;

      const { data } = supabase.storage.from('loyalty-assets').getPublicUrl(path);
      setDesign(current => {
        const wallpaperUrl = data.publicUrl;
        const wallpaperUrls = current.wallpaperUrls.includes(wallpaperUrl)
          ? current.wallpaperUrls
          : [...current.wallpaperUrls, wallpaperUrl];
        return { ...current, wallpaperUrl, wallpaperUrls, published: false };
      });
      setMessage('Wallpaper ajouté à la bibliothèque.');
    } catch (error) {
      setMessage(friendlyError(error, 'Upload impossible.'));
    } finally {
      setSaving(false);
    }
  };

  const uploadWalletHeroSource = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setMessage('Formats acceptés : PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage('Image trop lourde (8 Mo maximum).');
      return;
    }

    setSaving(true);
    try {
      const photo = await toJpeg(file);
      const path = `loyalty-cards/${establishmentId}/wallet-source-${Date.now()}.jpg`;
      const { error } = await supabase.storage
        .from('loyalty-assets')
        .upload(path, photo, { upsert: true, contentType: 'image/jpeg' });
      if (error) throw error;

      const { data } = supabase.storage.from('loyalty-assets').getPublicUrl(path);
      setWalletDesign(current => ({ ...current, heroImageSourceUrl: data.publicUrl, heroImageUrl: data.publicUrl, appleHeroImageUrl: '', appleHeroSourceUrl: '' }));
      setMessage('Image Wallet ajoutée. Vous pouvez maintenant la recadrer pour chaque plateforme.');
    } catch (error) {
      setMessage(friendlyError(error, 'Upload de l’image Wallet impossible.'));
    } finally {
      setSaving(false);
    }
  };
  const uploadAppleHero = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setMessage('Formats acceptés : PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage('Image trop lourde (8 Mo maximum).');
      return;
    }
    setSaving(true);
    try {
      const photo = await toJpeg(file);
      const path = `loyalty-cards/${establishmentId}/apple-wallet-photo-${Date.now()}.jpg`;
      const { error } = await supabase.storage
        .from('loyalty-assets')
        .upload(path, photo, { upsert: true, contentType: 'image/jpeg' });
      if (error) throw error;
      const { data } = supabase.storage.from('loyalty-assets').getPublicUrl(path);
      setWalletDesign(current => ({ ...current, appleHeroImageUrl: data.publicUrl, appleHeroSourceUrl: data.publicUrl }));
      setWalletCropPlatform('apple');
      setMessage('Photo Apple Wallet ajoutée. Pensez à enregistrer.');
    } catch (error) {
      setMessage(friendlyError(error, 'Upload de la photo impossible.'));
    } finally {
      setSaving(false);
    }
  };


  const syncGoogleWalletDesign = async () => {
    if (!isAdmin || !establishmentId || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase.functions.invoke('google-wallet-admin-sync-class', {
        body: { establishment_id: establishmentId },
      });
      if (error) throw error;
      if (!data?.success || !data?.class_id) {
        throw new Error(data?.error || "Synchronisation Google Wallet impossible.");
      }
      setWalletDesign(current => ({
        ...current,
        googleClassId: data.class_id,
        googleClassStatus: data.review_status || 'UNDER_REVIEW',
      }));
      setMessage(data.message || "Design synchronisé avec Google Wallet.");
    } catch (error) {
      setMessage(friendlyError(error, "Synchronisation Google Wallet impossible."));
    } finally {
      setSaving(false);
    }
  };

  const publishWalletTemplate = async (templateKey: string) => {
    if (!canManageWallet || !establishmentId || publishingWalletKey) return;
    const template = getGoogleTemplate(templateKey);
    if (!template) return;
    setPublishingWalletKey(templateKey);
    setMessage('');
    const config = {
      ...walletDesign,
      googleTemplateId: template.id,
      googleTemplateLayouts: {
        ...walletDesign.googleTemplateLayouts,
        [template.id]: walletDesign.googleTemplateLayouts[template.id] ?? template.rows,
      },
      backgroundColor: normalizeGoogleWalletBackgroundColor(walletDesign.googleTemplateId === template.id ? walletDesign.backgroundColor : template.background),
      primaryColor: walletDesign.googleTemplateId === template.id ? walletDesign.primaryColor : template.accent,
      accentColor: template.accent,
      textColor: googleWalletTextColor(normalizeGoogleWalletBackgroundColor(walletDesign.googleTemplateId === template.id ? walletDesign.backgroundColor : template.background)),
      cardTitle: walletDesign.cardTitle || establishment.name,
      logoUrl: walletDesign.logoUrl || establishment.logoUrl || '',
    };
    try {
      // Without a business photo, the pass gets the template's motif as its cover banner.
      let heroImageUrl = config.heroImageUrl;
      if (!heroImageUrl) {
        const banner = await walletBannerBlob(template.pattern ?? 'rings', template.accent, config.backgroundColor);
        const path = `loyalty-cards/${establishmentId}/wallet-banner-${templateKey}-${Date.now()}.png`;
        const { error: uploadError } = await supabase.storage
          .from('loyalty-assets')
          .upload(path, banner, { upsert: true, contentType: 'image/png' });
        if (uploadError) throw uploadError;
        heroImageUrl = supabase.storage.from('loyalty-assets').getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await supabase.functions.invoke('google-wallet-publish-design', {
        body: {
          establishment_id: establishmentId,
          design_key: templateKey,
          display_name: template.name,
          design_config: { ...config, heroImageUrl },
        },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Publication Wallet impossible.');
      setWalletDesign(config);
      setMessage(data.message || 'Modèle traité.');
      const { data: rows, error: rowsError } = await supabase
        .from('loyalty_wallet_design_catalog')
        .select('id,design_key,display_name,publication_status,google_review_status,google_class_id')
        .eq('establishment_id', establishmentId)
        .order('created_at', { ascending: true });
      if (rowsError) throw rowsError;
      setWalletCatalog((rows ?? []) as WalletCatalogEntry[]);
    } catch (error) {
      setMessage(friendlyError(error, 'Publication Wallet impossible.'));
    } finally {
      setPublishingWalletKey(null);
    }
  };

  const createGoogleTemplate = () => {
    const name = newGoogleTemplateName.trim();
    if (!name) return;
    const base = getGoogleTemplate(walletDesign.googleTemplateId);
    const id = `google-custom-${Date.now().toString(36)}`;
    const rows = (walletDesign.googleTemplateLayouts?.[base.id] ?? base.rows).map(row => [...row]);
    const template: GoogleWalletTemplate = {
      ...base,
      id,
      name: name.slice(0, 40),
      description: 'Modèle personnalisé. Ajustez ses rangées et ses champs avant publication.',
      rows,
    };
    setWalletDesign(current => ({
      ...current,
      googleTemplateId: id,
      googleTemplateLayouts: { ...current.googleTemplateLayouts, [id]: rows },
      googleCustomTemplates: [...(current.googleCustomTemplates ?? []), template],
    }));
    setNewGoogleTemplateName('');
    setCreatingGoogleTemplate(false);
    setMessage(`Modèle « ${template.name} » créé. Personnalisez-le puis publiez sa classe Google.`);
  };

  const selectedGoogleRows = walletDesign.googleTemplateLayouts?.[walletDesign.googleTemplateId]
    ?? getGoogleTemplate(walletDesign.googleTemplateId).rows;

  const saveGoogleRows = (rows: GoogleWalletFieldKey[][]) => {
    setWalletDesign(current => ({
      ...current,
      googleTemplateLayouts: { ...current.googleTemplateLayouts, [current.googleTemplateId]: rows },
    }));
  };

  const updateGoogleField = (rowIndex: number, fieldIndex: number, value: GoogleWalletFieldKey) => {
    saveGoogleRows(selectedGoogleRows.map((row, index) => index === rowIndex
      ? row.map((field, position) => position === fieldIndex ? value : field)
      : row));
  };

  const addGoogleField = (rowIndex: number) => {
    if (selectedGoogleRows[rowIndex]?.length >= 3) return;
    saveGoogleRows(selectedGoogleRows.map((row, index) => index === rowIndex ? [...row, 'accountId'] : row));
  };

  const removeGoogleField = (rowIndex: number, fieldIndex: number) => {
    if (selectedGoogleRows[rowIndex]?.length === 1 && selectedGoogleRows.length === 1) return;
    const rows = selectedGoogleRows.map((row, index) => index === rowIndex
      ? row.filter((_, position) => position !== fieldIndex)
      : row).filter(row => row.length > 0);
    saveGoogleRows(rows);
  };

  const addGoogleRow = () => {
    if (selectedGoogleRows.length >= 3) return;
    saveGoogleRows([...selectedGoogleRows, ['balance']]);
  };

  const removeGoogleRow = (rowIndex: number) => {
    if (selectedGoogleRows.length <= 1) return;
    saveGoogleRows(selectedGoogleRows.filter((_, index) => index !== rowIndex));
  };

  const saveAll = async (publish: boolean) => {
    setSaving(true);
    setMessage('');

    try {
      await manager.saveProgramSettings({
        programType: program.programType,
        stampGoal: program.stampGoal,
        stampRewardName: program.stampRewardName,
        stampRewardDescription: program.stampRewardDescription,
        pointsPerCurrency: program.pointsPerCurrency,
        discountPointsThreshold: program.discountPointsThreshold,
        discountPercent: program.programType === 'POINTS_DISCOUNT' ? program.discountPercent : null,
        discountValidDays: program.discountValidDays,
        enabled: program.enabled,
      });

      await manager.saveReferralDraft(referral);
      if (publish) await manager.publishReferral();

      if (canManageWallet) {
        await saveDesign(publish);
        setDesign(current => ({ ...current, published: publish }));
      }
      setMessage(publish ? 'Configuration publiée.' : 'Brouillon enregistré.');
    } catch (error) {
      setMessage(friendlyError(error, 'Impossible d’enregistrer.'));
    } finally {
      setSaving(false);
    }
  };

  const saveDesign = async (publish: boolean) => {
    const designConfig = {
      background_image_url: design.wallpaperUrl,
      wallpaperUrl: design.wallpaperUrl,
      wallpaper_urls: design.wallpaperUrls,
      logo_url: design.logoUrl || establishment.logoUrl,
      loyaltyType: program.programType,
      card_mode: program.programType,
      stamp_style: design.stampStyle,
      qr_size: design.qrSize,
      qr_frame: design.qrFrame,
      rewardName: program.stampRewardName || rewards[0]?.name || 'Cadeau fidélité',
      rewardDescription: program.stampRewardDescription,
      pointsPerCurrency: program.pointsPerCurrency,
      discountPointsThreshold: program.discountPointsThreshold,
      discountPercent: program.discountPercent,
      discountValidDays: program.discountValidDays,
      wallet_design: walletDesign,
    };

    const { error } = await supabase.rpc('save_loyalty_card_builder_config', {
      p_establishment_id: establishmentId,
      p_design_config: designConfig,
      p_template_id: design.templateId,
      p_primary_color: design.primaryColor,
      p_secondary_color: design.secondaryColor,
      p_background_color: design.backgroundColor,
      p_text_color: design.textColor,
      p_button_color: design.buttonColor,
      p_border_radius: design.borderRadius,
      p_published: publish,
    });

    if (error) throw error;
  };

  const saveReward = async () => {
    if (!rewardDraft.name.trim() || rewardDraft.pointsRequired <= 0) {
      setMessage('Renseignez un nom et un seuil de points valide.');
      return;
    }

    if (rewardDraft.rewardType === 'DISCOUNT' && (rewardDraft.discountPercent <= 0 || rewardDraft.discountPercent > 20)) {
      setMessage('La réduction doit être comprise entre 1 et 20%.');
      return;
    }

    setRewardSaving(true);
    setMessage('');

    try {
      if (rewardDraft.id) {
        const { error } = await supabase.rpc('update_loyalty_reward', {
          p_reward_id: rewardDraft.id,
          p_name: rewardDraft.name.trim(),
          p_description: rewardDraft.description.trim() || null,
          p_points_required: Math.floor(rewardDraft.pointsRequired),
          p_reward_type: rewardDraft.rewardType,
          p_discount_percent: rewardDraft.rewardType === 'DISCOUNT' ? rewardDraft.discountPercent : null,
          p_discount_max_amount: rewardDraft.rewardType === 'DISCOUNT' ? rewardDraft.discountMaxAmount : null,
          p_active: true,
        });

        if (error) throw error;
        setMessage('Récompense mise à jour.');
      } else {
        const { error } = await supabase.rpc('create_loyalty_reward', {
          p_establishment_id: establishmentId,
          p_name: rewardDraft.name.trim(),
          p_description: rewardDraft.description.trim() || null,
          p_points_required: Math.floor(rewardDraft.pointsRequired),
          p_reward_type: rewardDraft.rewardType,
          p_discount_percent: rewardDraft.rewardType === 'DISCOUNT' ? rewardDraft.discountPercent : null,
          p_discount_max_amount: rewardDraft.rewardType === 'DISCOUNT' ? rewardDraft.discountMaxAmount : null,
        });

        if (error) throw error;
        setMessage('Récompense ajoutée.');
      }

      setRewardDraft(emptyReward);
      const { data, error } = await supabase
        .from('loyalty_rewards')
        .select('id,name,description,points_required,active,reward_type,discount_percent,discount_max_amount')
        .eq('establishment_id', establishmentId)
        .order('points_required', { ascending: true });

      if (error) throw error;
      setRewards(((data ?? []) as unknown as Record<string, unknown>[]).map(normalizeReward));
    } catch (error) {
      setMessage(friendlyError(error, 'Impossible d’enregistrer la récompense.'));
    } finally {
      setRewardSaving(false);
    }
  };

  const editReward = (reward: Reward) => {
    setRewardDraft({
      id: reward.id,
      name: reward.name,
      description: reward.description || '',
      pointsRequired: reward.points_required,
      rewardType: reward.reward_type,
      discountPercent: reward.discount_percent ?? 10,
      discountMaxAmount: reward.discount_max_amount,
    });
    setTab('rewards');
  };

  const deleteReward = async (id: string) => {
    const { error } = await supabase.rpc('delete_loyalty_reward', {
      p_reward_id: id,
    });

    if (error) {
      setMessage(friendlyError(error));
      return;
    }

    setRewards(current => current.filter(reward => reward.id !== id));
    if (rewardDraft.id === id) setRewardDraft(emptyReward);
    setMessage('Récompense supprimée.');
  };

  const toggleReward = async (reward: Reward) => {
    const { error } = await supabase.rpc('update_loyalty_reward', {
      p_reward_id: reward.id,
      p_name: reward.name,
      p_description: reward.description || null,
      p_points_required: reward.points_required,
      p_reward_type: reward.reward_type,
      p_discount_percent: reward.reward_type === 'DISCOUNT' ? reward.discount_percent : null,
      p_discount_max_amount: reward.reward_type === 'DISCOUNT' ? reward.discount_max_amount : null,
      p_active: !reward.active,
    });

    if (error) {
      setMessage(friendlyError(error));
      return;
    }

    setRewards(current =>
      current.map(item => item.id === reward.id ? { ...item, active: !item.active } : item),
    );
  };

  const applePhoto = walletDesign.appleHeroImageUrl || walletDesign.heroImageSourceUrl || walletDesign.heroImageUrl || null;
  const passMode: 'STAMP' | 'DISCOUNT' | 'POINTS' = program.programType === 'STAMP' ? 'STAMP' : program.programType === 'POINTS_DISCOUNT' ? 'DISCOUNT' : 'POINTS';
  const cropEditor = walletCropPlatform && (
    <WalletImageCropEditor
      key={walletCropPlatform}
      imageUrl={(walletCropPlatform === 'apple' && (walletDesign.appleHeroSourceUrl || applePhoto)) || walletDesign.heroImageSourceUrl || walletDesign.heroImageUrl}
      platform={walletCropPlatform}
      background={(walletCropPlatform === 'apple' ? walletDesign.appleBackgroundColor : walletDesign.backgroundColor) || undefined}
      establishmentId={establishmentId}
      onSaved={url => {
        setWalletDesign(current => walletCropPlatform === 'google'
          ? { ...current, heroImageUrl: url }
          : { ...current, appleHeroImageUrl: url, appleHeroSourceUrl: current.appleHeroSourceUrl || applePhoto || '' });
        setWalletCropPlatform(null);
        setMessage('Photo recadrée. Publiez la carte pour mettre à jour les téléphones.');
      }}
      onClose={() => setWalletCropPlatform(null)}
    />
  );
  const chooseAppleCard = (template: (typeof APPLE_WALLET_TEMPLATES)[number]) =>
    setWalletDesign(current => ({ ...current, appleTemplateId: template.id, appleEffect: template.effect ?? '', appleBackgroundColor: template.palette.background, appleTextColor: template.palette.foreground, appleAccentColor: template.palette.accent }));
  const visibleTabs = canManageWallet ? TABS : TABS.filter(item => item.id !== 'design' && item.id !== 'googleWallet' && item.id !== 'appleWallet');

  if (loading) {
    return (
      <div className="grid min-h-[560px] place-items-center rounded-3xl bg-[#FBF7F0]">
        <Loader2 className="animate-spin text-[#8A5226]" />
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-[#E6D9C4] bg-[#F4EBDD] p-4 shadow-soft max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none md:p-6">
      <div className="mb-3 flex flex-col gap-2 md:mb-5 md:gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#8A5226] max-sm:hidden">Loyalty Studio</p>
          <h2 className="font-display text-2xl text-[#8A5226] sm:mt-1 sm:text-3xl">Carte fidélité</h2>
          <p className="mt-1 hidden max-w-xl text-sm text-[#2B1A12]/70 sm:block">
            Un espace unique pour piloter le programme, l’acquisition et l’identité de la carte.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className={`hidden rounded-full px-3 py-1.5 text-[10px] font-semibold sm:inline-flex ${design.published ? 'bg-[#FBF7F0] text-[#8A5226]' : 'bg-[#FBF7F0] text-[#8A5226]'}`}>
            {design.published ? 'Publié' : 'Brouillon'}
          </span>
          <button
            type="button"
            onClick={() => void saveAll(false)}
            disabled={saving}
            className="rounded-xl border border-[#8A5226]/20 bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#8A5226] transition hover:bg-[#EFE4D2] disabled:opacity-50"
          >
            Enregistrer
          </button>
          <button
            type="button"
            onClick={() => void saveAll(true)}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4A2C1D] px-4 py-2.5 text-xs font-semibold text-[#FBF7F0] shadow-sm transition hover:-translate-y-0.5 disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? '...' : 'Publier'}
          </button>
        </div>
      </div>

      {message && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#EFE4D2] px-4 py-3 text-xs text-[#8A5226]">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage('')} className="text-[#2B1A12]/55 hover:text-[#2B1A12]/80">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[220px_minmax(0,1fr)_390px]">
        <>
          <div className="min-w-0">
            <aside className="mb-3 rounded-2xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-1.5 max-xl:sticky max-xl:top-0 max-xl:z-20 sm:mb-5 sm:p-2 xl:sticky xl:top-5 xl:mb-0 xl:p-3">
              <div className="mb-3 hidden px-3 pt-2 xl:block">
                <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8A5226]">KELYANI</p>
                <p className="mt-1 text-xs text-[#2B1A12]/70">Loyalty Studio</p>
              </div>
              <nav aria-label="Applications fidélité" className="flex snap-x gap-1.5 overflow-x-auto scrollbar-none sm:grid sm:grid-cols-4 sm:overflow-visible xl:flex xl:flex-col">
                {visibleTabs.map(item => {
                  const Icon = item.icon;
                  return (
                    <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-current={tab === item.id ? 'page' : undefined} className={`flex min-w-0 snap-start items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition max-sm:shrink-0 sm:gap-2.5 sm:px-3 sm:py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A5226] ${tab === item.id ? 'border-[#8A5226]/50 bg-[#4A2C1D]/10 text-[#8A5226]' : 'border-transparent text-[#2B1A12]/85 hover:border-[#2B1A12]/10 hover:bg-[#2B1A12]/[.04] hover:text-[#2B1A12]'}`}>
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg sm:h-9 sm:w-9 sm:rounded-xl ${tab === item.id ? 'bg-[#4A2C1D] text-[#FBF7F0]' : 'bg-[#2B1A12]/[.06] text-[#FBF7F0]'}`}>
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold sm:text-sm">{item.id === 'crm' ? 'Mes clients' : item.label}</span>
                        <span className="mt-0.5 hidden truncate text-[10px] text-[#2B1A12]/65 xl:block">{item.caption}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8A5226]">Loyalty Studio</p>
                <h3 className="mt-1 text-2xl font-semibold text-[#2B1A12] sm:text-3xl">{tab === 'crm' ? 'Mes clients' : visibleTabs.find(item => item.id === tab)?.label}</h3>
              </div>
            </div>
            <div className="space-y-5">
          {tab === 'notifications' && <LoyaltyNotificationsPanel establishmentId={establishmentId} />}
          {tab === 'smart' && <SmartMarketingCenter establishmentId={establishmentId} />}

          {tab === 'crm' && <LoyaltyCrmSegments establishmentId={establishmentId} />}

          {tab === 'settings' && (
            <div className="space-y-5">
              <StudioCard eyebrow="Activation" title="Piloter le programme">
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#EFE4D2] p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#8A5226]">Programme fidélité</p>
                    <p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/65">
                      Les clients peuvent utiliser leur carte lorsque le programme est actif.
                    </p>
                  </div>
                  <Toggle checked={program.enabled} onChange={enabled => setProgram(current => ({ ...current, enabled }))} />
                </div>
              </StudioCard>

              <StudioCard eyebrow="Mécanique" title="Type de carte">
                <div className="grid gap-3 md:grid-cols-3">
                  {TYPES.map(item => {
                    const Icon = item.icon;
                    const active = program.programType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setProgram(current => ({ ...current, programType: item.id }))}
                        className={`rounded-2xl border p-4 text-left transition ${active ? 'border-[#E6D9C4] bg-[#4A2C1D]/[.04] ring-2 ring-[#8A5226]/15' : 'border-[#E6D9C4]/10 hover:border-[#8A5226]/30'}`}
                      >
                        <Icon size={18} className={active ? 'text-[#8A5226]' : 'text-[#2B1A12]/60'} />
                        <p className="mt-3 text-sm font-semibold text-[#8A5226]">{item.label}</p>
                        <p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/70">{item.description}</p>
                      </button>
                    );
                  })}
                </div>
              </StudioCard>

              <StudioCard eyebrow="Conversion" title="Taux de fidélité">
                <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
                  <Field label="MAD dépensés">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={conversionMad}
                      onChange={e => {
                        const mad = Math.max(0.01, Number(e.target.value) || 0.01);
                        setConversionMad(mad);
                        setProgram(current => ({
                          ...current,
                          pointsPerCurrency: Math.max(0.01, conversionPoints / mad),
                        }));
                      }}
                      className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
                    />
                  </Field>
                  <span className="hidden pb-3 text-xs font-bold text-[#2B1A12]/55 md:block">=</span>
                  <Field label="Points gagnés">
                    <input
                      type="number"
                      min=".01"
                      step=".01"
                      value={conversionPoints}
                      onChange={e => {
                        const points = Math.max(0.01, Number(e.target.value) || 0.01);
                        setConversionPoints(points);
                        setProgram(current => ({
                          ...current,
                          pointsPerCurrency: Math.max(0.01, points / conversionMad),
                        }));
                      }}
                      className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
                    />
                  </Field>
                </div>
                <p className="mt-3 rounded-xl bg-[#EFE4D2] px-3 py-2.5 text-[10px] text-[#2B1A12]/70">
                  Chaque {conversionMad} MAD dépensé génère {conversionPoints} point(s).
                </p>
              </StudioCard>

              {program.programType === 'STAMP' && (
                <>
                  <StudioCard eyebrow="Tampons" title="Objectif de tampons">
                    <div className="max-w-sm">
                      <Field label="Nombre de tampons à collecter">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          value={program.stampGoal}
                          onChange={e => setProgram(current => ({
                            ...current,
                            stampGoal: Math.min(10, Math.max(1, Number(e.target.value) || 1)),
                          }))}
                          className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
                        />
                      </Field>
                      <p className="mt-3 rounded-xl bg-[#EFE4D2] px-3 py-2.5 text-[10px] leading-4 text-[#2B1A12]/70">
                        Le client reçoit sa récompense automatiquement lorsqu’il atteint cet objectif.
                      </p>
                    </div>
                  </StudioCard>

                  <StudioCard eyebrow="Récompense tampon" title="Récompense après l'objectif">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label="Nom de la récompense">
                        <input
                          value={program.stampRewardName}
                          onChange={e => setProgram(current => ({ ...current, stampRewardName: e.target.value }))}
                          placeholder="Ex. Café offert, dessert offert..."
                          className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
                        />
                      </Field>
                      <Field label="Description de la récompense">
                        <input
                          value={program.stampRewardDescription}
                          onChange={e => setProgram(current => ({ ...current, stampRewardDescription: e.target.value }))}
                          placeholder="Ex. Un café ou un dessert au choix"
                          className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
                        />
                      </Field>
                    </div>
                    <div className="mt-4 rounded-xl border border-[#8A5226]/20 bg-[#4A2C1D]/5 px-4 py-3">
                      <p className="text-[10px] font-semibold text-[#8A5226]">Récompense dédiée aux tampons</p>
                      <p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/65">
                        Cette récompense est indépendante du catalogue des récompenses en points.
                      </p>
                    </div>
                  </StudioCard>
                </>
              )}

              {program.programType === 'POINTS_DISCOUNT' && (
                <StudioCard eyebrow="Réduction" title="Déblocage de l'avantage">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label="Seuil de points">
                      <input
                        type="number"
                        min="1"
                        value={program.discountPointsThreshold}
                        onChange={e => setProgram(current => ({
                          ...current,
                          discountPointsThreshold: Math.max(1, Number(e.target.value) || 1),
                        }))}
                        className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
                      />
                    </Field>
                    <Field label="Réduction">
                      <div className="relative">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={program.discountPercent}
                          onChange={e => setProgram(current => ({
                            ...current,
                            discountPercent: Math.min(100, Math.max(1, Number(e.target.value) || 1)),
                          }))}
                          className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55 pr-10"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#2B1A12]/60">%</span>
                      </div>
                    </Field>
                    <Field label="Validité de la carte">
                      <select
                        value={program.discountValidDays}
                        onChange={e => setProgram(current => ({
                          ...current,
                          discountValidDays: Number(e.target.value),
                        }))}
                        className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15"
                      >
                        <option value={1}>24 heures</option>
                        <option value={7}>7 jours</option>
                        <option value={15}>15 jours</option>
                        <option value={30}>30 jours</option>
                        <option value={60}>60 jours</option>
                        <option value={90}>90 jours</option>
                        <option value={180}>6 mois</option>
                        <option value={365}>1 an</option>
                      </select>
                      <p className="mt-2 text-[10px] leading-4 text-[#2B1A12]/65">
                        La durée démarre automatiquement lorsque le client atteint {program.discountPointsThreshold.toLocaleString('fr-FR')} points.
                        La date d’expiration sera affichée sur sa carte dès que la réduction est débloquée.
                      </p>
                    </Field>
                  </div>
                </StudioCard>
              )}
            </div>
          )}

          {tab === 'rewards' && (
            <div className="space-y-5">
              <StudioCard eyebrow="Catalogue" title="Récompenses">
                <div className="mb-5 grid gap-3 md:grid-cols-3">
                  <Metric label="Récompenses" value={rewards.length} />
                  <Metric label="Actives" value={rewards.filter(reward => reward.active).length} />
                  <Metric label="Plus petit seuil" value={rewards.length ? `${Math.min(...rewards.map(r => r.points_required))} pts` : '—'} />
                </div>

                <div className="space-y-2">
                  {rewards.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-[#E6D9C4]/10 px-5 py-10 text-center">
                      <Gift className="mx-auto text-[#2B1A12]/50" size={22} />
                      <p className="mt-3 text-sm font-semibold text-[#8A5226]">Votre catalogue est vide</p>
                      <p className="mt-1 text-[10px] text-[#2B1A12]/65">Ajoutez votre première récompense ci-dessous.</p>
                    </div>
                  )}

                  {rewards.map(reward => (
                    <div key={reward.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FBF7F0] text-[#8A5226] shadow-sm">
                        {reward.reward_type === 'DISCOUNT' ? <Percent size={16} /> : <Gift size={16} />}
                      </span>
                      <div className="min-w-[150px] flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold text-[#8A5226]">{reward.name}</p>
                          <span className={`rounded-full px-2 py-0.5 text-[8px] font-bold uppercase tracking-[.12em] ${reward.active ? 'bg-[#FBF7F0] text-[#8A5226]' : 'bg-[#FBF7F0]/5 text-[#2B1A12]/60'}`}>
                            {reward.active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-[#2B1A12]/65">
                          {reward.points_required} points · {reward.reward_type === 'DISCOUNT' ? `${reward.discount_percent ?? 0}% de réduction` : 'Cadeau'}
                        </p>
                        {reward.description && <p className="mt-1 truncate text-[10px] text-[#2B1A12]/55">{reward.description}</p>}
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => void toggleReward(reward)} className="rounded-lg px-2.5 py-2 text-[10px] font-semibold text-[#2B1A12]/70 hover:bg-[#FBF7F0] hover:text-[#8A5226]">
                          {reward.active ? 'Désactiver' : 'Activer'}
                        </button>
                        <button type="button" onClick={() => editReward(reward)} className="rounded-lg px-2.5 py-2 text-[10px] font-semibold text-[#8A5226] hover:bg-[#FBF7F0]">
                          Modifier
                        </button>
                        <button type="button" onClick={() => void deleteReward(reward.id)} className="rounded-lg p-2 text-[#2B1A12]/55 hover:bg-[#FBF7F0] hover:text-[#8A5226]">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </StudioCard>

              <StudioCard eyebrow={rewardDraft.id ? 'Édition' : 'Nouveau'} title={rewardDraft.id ? 'Modifier la récompense' : 'Ajouter une récompense'}>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Nom">
                    <input value={rewardDraft.name} onChange={e => setRewardDraft(current => ({ ...current, name: e.target.value }))} placeholder="Ex. Dessert offert" className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55" />
                  </Field>
                  <Field label="Points requis">
                    <input type="number" min="1" value={rewardDraft.pointsRequired} onChange={e => setRewardDraft(current => ({ ...current, pointsRequired: Math.max(1, Number(e.target.value) || 1) }))} className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55" />
                  </Field>
                  <Field label="Type">
                    <select value={rewardDraft.rewardType} onChange={e => setRewardDraft(current => ({ ...current, rewardType: e.target.value as RewardType }))} className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55">
                      <option value="GIFT">Cadeau</option>
                      <option value="DISCOUNT">Réduction</option>
                    </select>
                  </Field>
                  {rewardDraft.rewardType === 'DISCOUNT' && (
                    <>
                      <Field label="Pourcentage de réduction">
                        <input type="number" min="1" max="20" value={rewardDraft.discountPercent} onChange={e => setRewardDraft(current => ({ ...current, discountPercent: Math.min(20, Math.max(1, Number(e.target.value) || 1)) }))} className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55" />
                      </Field>
                      <Field label="Plafond de réduction (MAD)">
                        <input type="number" min="0" value={rewardDraft.discountMaxAmount ?? ''} onChange={e => setRewardDraft(current => ({ ...current, discountMaxAmount: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) }))} className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55" placeholder="Optionnel" />
                      </Field>
                    </>
                  )}
                  <div className="md:col-span-2">
                    <Field label="Description">
                      <textarea value={rewardDraft.description} onChange={e => setRewardDraft(current => ({ ...current, description: e.target.value }))} rows={3} className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55 resize-none" placeholder="Ce que le client reçoit..." />
                    </Field>
                  </div>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  {rewardDraft.id && (
                    <button type="button" onClick={() => setRewardDraft(emptyReward)} className="rounded-xl border border-[#E6D9C4]/10 px-4 py-2.5 text-xs font-semibold text-[#2B1A12]/70">
                      Annuler
                    </button>
                  )}
                  <button type="button" onClick={() => void saveReward()} disabled={rewardSaving} className="inline-flex items-center gap-2 rounded-xl bg-[#4A2C1D] px-4 py-2.5 text-xs font-semibold text-[#FBF7F0] disabled:opacity-50">
                    <Gift size={14} />
                    {rewardSaving ? 'Enregistrement...' : rewardDraft.id ? 'Mettre à jour' : 'Ajouter'}
                  </button>
                </div>
              </StudioCard>
            </div>
          )}

          {tab === 'referral' && (
            <div className="space-y-5">
              <StudioCard eyebrow="Acquisition" title="Transformer les clients en ambassadeurs">
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="flex min-w-0 items-center gap-3 rounded-2xl bg-[#EFE4D2] p-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FBF7F0] text-[#8A5226] shadow-sm">
                      <UserPlus size={17} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#8A5226]">Programme de parrainage</p>
                      <p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/70">
                        Récompensez le parrain et le nouveau client après leur mise en relation.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={referral.enabled}
                    aria-label={referral.enabled ? 'Désactiver le programme de parrainage' : 'Activer le programme de parrainage'}
                    onClick={() => setReferral(current => ({ ...current, enabled: !current.enabled }))}
                    className={`group flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A5226] sm:min-w-[190px] sm:w-auto ${referral.enabled ? 'border-[#8A5226]/40 bg-[#4A2C1D]/10 hover:bg-[#4A2C1D]/15' : 'border-[#E6D9C4]/15 bg-[#FBF7F0] hover:border-[#8A5226]/40 hover:bg-[#FBF7F0]'}`}
                    title="Cliquer pour activer ou désactiver le parrainage"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#8A5226]">
                        {referral.enabled ? 'Parrainage activé' : 'Parrainage désactivé'}
                      </p>
                      <p className="mt-1 text-[10px] text-[#2B1A12]/75">
                        {referral.enabled ? 'Cliquer pour mettre en pause' : 'Cliquer pour activer le programme'}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${referral.enabled ? 'bg-[#4A2C1D]' : 'bg-[#E6D9C4]'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${referral.enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                    </span>
                  </button>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <ReferralField
                    label="Bonus du parrain"
                    type={referral.referrer_bonus_type}
                    value={referral.referrer_bonus_value}
                    onChange={(type, value) => setReferral(current => ({ ...current, referrer_bonus_type: type, referrer_bonus_value: value }))}
                  />
                  <ReferralField
                    label="Bonus du filleul"
                    type={referral.referee_bonus_type}
                    value={referral.referee_bonus_value}
                    onChange={(type, value) => setReferral(current => ({ ...current, referee_bonus_type: type, referee_bonus_value: value }))}
                  />
                </div>

                <div className="mt-4">
                  <Field label="Limite maximale de parrainages par client">
                    <div className="relative max-w-sm">
                      <input
                        type="number"
                        min="0"
                        value={referral.max_referrals ?? ''}
                        onChange={e => setReferral(current => ({
                          ...current,
                          max_referrals: e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        }))}
                        placeholder="Illimité"
                        className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55 pr-20"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-[#2B1A12]/55">par client</span>
                    </div>
                  </Field>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  <Metric label="Clients acquis" value={referralStats} icon={<UserPlus size={15} />} />
                  <Metric label="Bonus parrain" value={bonusLabel(referral.referrer_bonus_type, referral.referrer_bonus_value)} />
                  <Metric label="Bonus filleul" value={bonusLabel(referral.referee_bonus_type, referral.referee_bonus_value)} />
                </div>
              </StudioCard>

              <div className="rounded-2xl border border-[#E6D9C4]/10 bg-[#EFE4D2] p-4 text-[10px] leading-5 text-[#2B1A12]/70">
                Les changements sont conservés avec le bouton <strong className="text-[#8A5226]">Enregistrer</strong>. Le miroir de droite reflète immédiatement les paramètres qui modifient la carte.
              </div>
            </div>
          )}

          {tab === 'tiers' && (
            <LoyaltyTierStudio establishmentId={establishmentId} />
          )}

          {tab === 'raffle' && (
            <LoyaltyRaffleStudio establishmentId={establishmentId} />
          )}

          {tab === 'design' && isAdmin && (
            <div className="space-y-5">
              <StudioCard eyebrow="Modèles de carte" title="Carte façon Wallet">
                <p className="-mt-1 mb-4 text-xs leading-5 text-[#2B1A12]/70">
                  {CARD_CATEGORY_TEMPLATES.length} modèles utilisables pour tout type de commerce. La photo ajoutée plus bas s’affiche sur la carte, comme sur Google Wallet et Apple Wallet. Le type de carte (tampons, points ou réduction) suit les paramètres du programme.
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  {CARD_CATEGORY_TEMPLATES.map(item => {
                    const active = design.templateId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTemplate(item.id)}
                        aria-pressed={active}
                        className={`group rounded-2xl border p-2 text-left transition ${active ? 'border-[#4A2C1D] ring-2 ring-[#4A2C1D]/30' : 'border-[#2B1A12]/[0.08] hover:border-[#4A2C1D]/40'}`}
                      >
                        <div className="pointer-events-none">
                          <WalletPassCard
                            template={item}
                            config={{ show_qr: false, stamp_style: design.stampStyle, background_image_url: active ? design.wallpaperUrl : null, logo_url: design.logoUrl }}
                            card={{ establishmentName: establishment.name || 'Votre commerce', points: 240, stampsBalance: 6, stampGoal: 10, rewardName: 'Cadeau offert', stampRewardName: 'Cadeau offert', rewardPointsRequired: 400, customerName: 'Sara B.' }}
                            mode={program.programType === 'STAMP' ? 'STAMP' : program.programType === 'POINTS_DISCOUNT' ? 'DISCOUNT' : 'POINTS'}
                            cardWidth="100%"
                          />
                        </div>
                        <div className="mt-2 px-1">
                          <p className="text-xs font-semibold text-[#2B1A12]">{item.name}</p>
                          <p className="text-[10px] text-[#2B1A12]/70">{item.category}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label="Taille du QR code">
                    <div className="grid grid-cols-3 gap-2">
                      {QR_SIZES.map(size => (
                        <button key={size.id} type="button" onClick={() => setDesign(current => ({ ...current, qrSize: size.id }))} className={`rounded-xl border px-2 py-2.5 text-[11px] font-semibold ${design.qrSize === size.id ? 'border-[#4A2C1D] bg-[#4A2C1D] text-[#FBF7F0]' : 'border-[#2B1A12]/[0.08] text-[#2B1A12]/75'}`}>
                          {size.label}
                        </button>
                      ))}
                    </div>
                  </Field>
                  <Field label="Cadre du QR code">
                    <div className="grid grid-cols-3 gap-2">
                      {QR_FRAMES.map(frame => (
                        <button key={frame.id} type="button" onClick={() => setDesign(current => ({ ...current, qrFrame: frame.id }))} className={`rounded-xl border px-2 py-2.5 text-[11px] font-semibold ${design.qrFrame === frame.id ? 'border-[#4A2C1D] bg-[#4A2C1D] text-[#FBF7F0]' : 'border-[#2B1A12]/[0.08] text-[#2B1A12]/75'}`}>
                          {frame.label}
                        </button>
                      ))}
                    </div>
                  </Field>
                </div>
              </StudioCard>

              <StudioCard eyebrow="Wallpaper" title="Arrière-plan de la carte">
                <div className="grid gap-4 md:grid-cols-[1fr_220px] md:items-center">
                  <div>
                    <p className="text-sm font-semibold text-[#8A5226]">Image immersive</p>
                    <p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/65">
                      Ajoutez plusieurs wallpapers et choisissez celui qui sera actif sur la carte.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" onClick={() => wallpaperInput.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-[#8A5226]/20 bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#8A5226]">
                        <ImagePlus size={14} />
                        Ajouter un wallpaper
                      </button>
                      {design.wallpaperUrl && (
                        <button type="button" onClick={() => setDesign(current => {
                          const wallpaperUrls = current.wallpaperUrls.filter(url => url !== current.wallpaperUrl);
                          return { ...current, wallpaperUrl: wallpaperUrls[0] ?? null, wallpaperUrls, published: false };
                        })} className="rounded-xl border border-[#E6D9C4] px-4 py-2.5 text-xs font-semibold text-[#8A5226]">
                          Retirer l'actif
                        </button>
                      )}
                    </div>
                    <input ref={wallpaperInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { const file = e.target.files?.[0]; if (file) void uploadWallpaper(file); e.currentTarget.value = ''; }} />
                  </div>
                  <div className="h-28 overflow-hidden rounded-2xl bg-[#FBF7F0]/5">
                    {design.wallpaperUrl ? <img src={design.wallpaperUrl} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[10px] text-[#2B1A12]/55">Aucun wallpaper</div>}
                  </div>
                </div>
                {design.wallpaperUrls.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-3">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2B1A12]/70">Bibliothèque de wallpapers</p>
                        <p className="mt-1 text-[10px] text-[#2B1A12]/55">Cliquez sur une image pour la rendre active.</p>
                      </div>
                      <span className="rounded-full bg-[#4A2C1D]/10 px-2.5 py-1 text-[9px] font-semibold text-[#8A5226]">
                        {design.wallpaperUrls.length}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {design.wallpaperUrls.map(url => {
                        const active = url === design.wallpaperUrl;
                        return (
                          <button key={url} type="button" onClick={() => setDesign(current => ({ ...current, wallpaperUrl: url, published: false }))} className={`relative aspect-[3/4] overflow-hidden rounded-xl border ${active ? 'border-[#8A5226] ring-2 ring-[#8A5226]/20' : 'border-[#E6D9C4]'}`}>
                            <img src={url} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
                            {active && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#4A2C1D] px-2 py-0.5 text-[8px] font-bold text-[#FBF7F0]">ACTIF</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </StudioCard>

              <StudioCard eyebrow="Tampons" title="Forme des tampons">
                <div>
                  <Field label="Style des tampons">
                    <div className="grid grid-cols-4 gap-2">
                      {(['circles', 'squares', 'stars', 'hearts'] as const).map(style => (
                        <button key={style} type="button" onClick={() => setDesign(current => ({ ...current, stampStyle: style }))} className={`rounded-xl border px-2 py-2.5 text-[10px] font-semibold capitalize ${design.stampStyle === style ? 'border-[#E6D9C4] bg-[#4A2C1D] text-[#FBF7F0]' : 'border-[#E6D9C4]/10 text-[#2B1A12]/70'}`}>
                          {style === 'circles' ? 'Ronds' : style === 'squares' ? 'Carrés' : style === 'stars' ? 'Étoiles' : 'Cœurs'}
                        </button>
                      ))}
                    </div>
                  </Field>
                </div>
              </StudioCard>
            </div>
          )}
          {tab === 'googleWallet' && canManageWallet && (
            <div className="space-y-5">
              <StudioCard eyebrow="Google Wallet · Android" title="Modèles de cartes fidélité">
                <p className="text-xs leading-5 text-[#2B1A12]/75">
                  10 modèles aux couleurs des cartes KELYANI. Choisissez-en un, changez la couleur, le logo et la photo ci-dessous, puis publiez. Sans photo, la bannière du bas reprend le motif du modèle.
                </p>
                <div className="mt-4 rounded-2xl border border-[#2B1A12]/10 bg-[#F4EBDD] p-3">
                  {!creatingGoogleTemplate ? (
                    <button type="button" onClick={() => setCreatingGoogleTemplate(true)} className="rounded-lg border border-[#8A5226]/25 px-3 py-2 text-[11px] font-semibold text-[#8A5226] hover:border-[#8A5226]/50">
                      + Créer un modèle Google Wallet
                    </button>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <input autoFocus value={newGoogleTemplateName} onChange={event => setNewGoogleTemplateName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') createGoogleTemplate(); }} maxLength={40} placeholder="Nom du nouveau modèle" aria-label="Nom du nouveau modèle Google Wallet" className="h-10 min-w-[220px] flex-1 rounded-lg border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 text-xs text-[#2B1A12] outline-none focus:border-[#8A5226]/40" />
                      <button type="button" onClick={createGoogleTemplate} disabled={!newGoogleTemplateName.trim()} className="rounded-lg bg-[#4A2C1D] px-3 py-2 text-[10px] font-bold text-[#FBF7F0] disabled:opacity-40">Créer</button>
                      <button type="button" onClick={() => { setCreatingGoogleTemplate(false); setNewGoogleTemplateName(''); }} className="rounded-lg border border-[#2B1A12]/10 px-3 py-2 text-[10px] text-[#2B1A12]/80">Annuler</button>
                    </div>
                  )}
                  <p className="mt-2 text-[10px] text-[#2B1A12]/65">Le nouveau modèle reprend la disposition sélectionnée; tu peux ensuite la modifier et publier sa propre classe Google.</p>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {googleTemplates.map(template => {
                    const saved = walletCatalog.find(item => item.design_key === template.id);
                    const busy = publishingWalletKey === template.id;
                    const selected = walletDesign.googleTemplateId === template.id;
                    return (
                      <div key={template.id} className={`overflow-hidden rounded-2xl border bg-[#F4EBDD] ${selected ? 'border-[#8A5226]/50 ring-1 ring-[#8A5226]/20' : 'border-[#2B1A12]/10'}`}>
                        <button type="button" onClick={() => setWalletDesign(current => ({
                          ...current, googleTemplateId: template.id, backgroundColor: template.background,
                          accentColor: template.accent, textColor: googleWalletTextColor(template.background), cardTitle: current.cardTitle || establishment.name,
                        }))} className="block w-full p-3 text-left">
                          <GoogleWalletPassPreview templateId={template.id} establishmentName={establishment.name} walletDesign={walletDesign} logoUrl={walletDesign.logoUrl || establishment.logoUrl || ''} rowsOverride={walletDesign.googleTemplateLayouts?.[template.id] ?? template.rows} customTemplates={walletDesign.googleCustomTemplates} compact />
                          <p className="mt-2 text-xs font-semibold text-[#2B1A12]">{template.name}</p>
                          <p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/70">{template.description}</p>
                        </button>
                        <div className="flex items-center justify-between gap-2 border-t border-[#2B1A12]/10 p-3">
                          <span className="text-[10px] text-[#2B1A12]/70">
                            {saved ? saved.publication_status === 'published' ? 'Publié' : saved.publication_status === 'pending_validation' ? 'En attente Google' : saved.publication_status : 'Non publié'}
                            {saved?.google_review_status ? ' · '+saved.google_review_status : ''}
                          </span>
                          <button type="button" onClick={() => void publishWalletTemplate(template.id)} disabled={Boolean(publishingWalletKey)} className="rounded-lg bg-[#4A2C1D] px-3 py-2 text-[10px] font-semibold text-[#FBF7F0] disabled:opacity-40">
                            {busy ? 'Publication…' : saved?.publication_status === 'published' ? 'Mettre à jour' : 'Publier'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </StudioCard>

              <StudioCard eyebrow="Options du modèle" title="Personnalisation">
                <p className="mb-4 text-xs leading-5 text-[#2B1A12]/70">Le logo, le visuel principal, les textes et les informations de la carte complètent la structure Google du modèle sélectionné.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Titre Wallet">
                    <input value={walletDesign.cardTitle} onChange={e => setWalletDesign(current => ({...current,cardTitle:e.target.value}))} maxLength={25} className="mt-2 h-11 w-full rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 text-xs text-[#2B1A12] outline-none" />
                  </Field>
                  <Field label="Sous-titre">
                    <input value={walletDesign.headerText} onChange={e => setWalletDesign(current => ({...current,headerText:e.target.value}))} maxLength={40} className="mt-2 h-11 w-full rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 text-xs text-[#2B1A12] outline-none" />
                  </Field>
                  <Field label="Couleur de fond réelle du pass">
                    <div className="mt-2 flex h-11 items-center gap-2 rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-2">
                      <input type="color" aria-label="Choisir la couleur de fond Google Wallet" value={walletDesign.backgroundColor} onChange={e => setWalletDesign(current => ({ ...current, backgroundColor: normalizeGoogleWalletBackgroundColor(e.target.value), textColor: googleWalletTextColor(normalizeGoogleWalletBackgroundColor(e.target.value)) }))} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0" />
                      <span className="px-2 text-xs text-[#2B1A12]/85">{walletDesign.backgroundColor.toUpperCase()}</span>
                    </div>
                    <p className="mt-1 text-[10px] normal-case tracking-normal text-[#2B1A12]/65">Toutes les couleurs sauf les bleus dominants. Google met le texte en blanc ou en noir selon la couleur.</p>
                  </Field>
                  <Field label="Texte complémentaire">
                    <input value={walletDesign.footerText} onChange={e => setWalletDesign(current => ({...current,footerText:e.target.value}))} maxLength={80} className="mt-2 h-11 w-full rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 text-xs text-[#2B1A12] outline-none" />
                  </Field>
                  <Field label="Logo HTTPS">
                    <input value={walletDesign.logoUrl} onChange={e => setWalletDesign(current => ({...current,logoUrl:e.target.value}))} placeholder="https://..." className="mt-2 h-11 w-full rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 text-xs text-[#2B1A12] outline-none" />
                  </Field>
                  <Field label="Image de couverture Wallet">
                    <input
                      value={walletDesign.heroImageSourceUrl || walletDesign.heroImageUrl}
                      onChange={e => setWalletDesign(current => ({ ...current, heroImageSourceUrl: e.target.value, heroImageUrl: e.target.value, appleHeroImageUrl: '' }))}
                      placeholder="URL HTTPS ou importer une image"
                      className="mt-2 h-11 w-full rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 text-xs text-[#2B1A12] outline-none"
                    />
                    <input
                      ref={walletHeroInput}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) void uploadWalletHeroSource(file);
                        e.currentTarget.value = '';
                      }}
                    />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => walletHeroInput.current?.click()} disabled={saving} className="rounded-lg border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 py-2 text-[10px] font-semibold text-[#8A5226] disabled:opacity-40">
                        Importer une image
                      </button>
                      <button type="button" onClick={() => setWalletCropPlatform('google')} disabled={!(walletDesign.heroImageSourceUrl || walletDesign.heroImageUrl) || saving} className="rounded-lg bg-[#4A2C1D] px-3 py-2 text-[10px] font-semibold text-[#FBF7F0] disabled:opacity-40">
                        Recadrer Google
                      </button>
                      <button type="button" onClick={() => setWalletCropPlatform('apple')} disabled={!walletDesign.heroImageSourceUrl || saving} className="rounded-lg border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 py-2 text-[10px] font-semibold text-[#2B1A12] disabled:opacity-40">
                        Recadrer Apple
                      </button>
                    </div>
                    <p className="mt-2 text-[10px] leading-4 text-[#2B1A12]/65">Image publique HTTPS, 8 Mo maximum. Le cadrage Google et Apple est enregistré séparément dans le stockage sécurisé de l’établissement.</p>
                  </Field>
                </div>
                <div className="mt-4 flex flex-wrap gap-5 text-xs text-[#2B1A12]/85">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={walletDesign.showPoints} onChange={e => setWalletDesign(current => ({...current,showPoints:e.target.checked}))}/> Afficher les points</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={walletDesign.showQr} onChange={e => setWalletDesign(current => ({...current,showQr:e.target.checked}))}/> Afficher le QR</label>
                </div>
              </StudioCard>

              <StudioCard eyebrow="Mise en page Google Wallet" title="Modifier les rangées et les champs">
                <p className="mb-4 text-xs leading-5 text-[#2B1A12]/70">Ces rangées sont envoyées à la classe Google Wallet. Change leur ordre et les champs affichés; l’aperçu à droite suit tes choix.</p>
                <div className="space-y-3">
                  {selectedGoogleRows.map((row, rowIndex) => (
                    <div key={`${walletDesign.googleTemplateId}-row-${rowIndex}`} className="rounded-2xl border border-[#2B1A12]/10 bg-[#F4EBDD] p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2B1A12]/75">Rangée {rowIndex + 1}</p>
                        {selectedGoogleRows.length > 1 && <button type="button" onClick={() => removeGoogleRow(rowIndex)} className="text-[10px] text-[#2B1A12]/65 hover:text-[#2B1A12]">Supprimer la rangée</button>}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {row.map((fieldKey, fieldIndex) => (
                          <div key={`${rowIndex}-${fieldIndex}`} className="flex min-w-0 items-center gap-1.5">
                            <select aria-label={`Rangée ${rowIndex + 1}, champ ${fieldIndex + 1}`} value={fieldKey} onChange={e => updateGoogleField(rowIndex, fieldIndex, e.target.value as GoogleWalletFieldKey)} className="h-10 min-w-0 flex-1 rounded-lg border border-[#2B1A12]/10 bg-[#FBF7F0] px-2 text-[10px] text-[#2B1A12] outline-none">
                              {GOOGLE_WALLET_FIELD_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                            </select>
                            {row.length > 1 && <button type="button" aria-label={`Retirer le champ ${fieldIndex + 1} de la rangée ${rowIndex + 1}`} onClick={() => removeGoogleField(rowIndex, fieldIndex)} className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[#2B1A12]/10 text-xs text-[#2B1A12]/70 hover:text-[#2B1A12]">×</button>}
                          </div>
                        ))}
                      </div>
                      {row.length < 3 && <button type="button" onClick={() => addGoogleField(rowIndex)} className="mt-2 text-[10px] font-semibold text-[#8A5226]">+ Ajouter un champ</button>}
                    </div>
                  ))}
                </div>
                {selectedGoogleRows.length < 3 && <button type="button" onClick={addGoogleRow} className="mt-3 rounded-lg border border-[#2B1A12]/10 px-3 py-2 text-[10px] font-semibold text-[#2B1A12]/85 hover:border-[#8A5226]/35 hover:text-[#8A5226]">+ Ajouter une rangée</button>}
              </StudioCard>

              {walletCropPlatform === 'google' && cropEditor}
              {walletCropPlatform === 'apple' && cropEditor}
            </div>
          )}
          {tab === 'appleWallet' && canManageWallet && (
            <div className="space-y-5">
              <StudioCard eyebrow="Apple Wallet · Photo" title="La photo de votre carte iPhone">
                <p className="text-xs leading-5 text-[#2B1A12]/75">
                  Comme sur les cartes KELYANI, la photo de votre commerce s’affiche dans le bandeau de la carte. Sans photo, le motif du modèle est utilisé.
                </p>
                <input
                  ref={appleHeroInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) void uploadAppleHero(file);
                    e.currentTarget.value = '';
                  }}
                />
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => appleHeroInput.current?.click()} disabled={saving} className="rounded-xl bg-[#4A2C1D] px-4 py-2.5 text-[11px] font-semibold text-[#FBF7F0] disabled:opacity-40">
                    {applePhoto ? 'Changer la photo' : 'Ajouter une photo'}
                  </button>
                  {walletDesign.heroImageSourceUrl && walletDesign.appleHeroImageUrl !== walletDesign.heroImageSourceUrl && (
                    <button type="button" onClick={() => setWalletDesign(current => ({ ...current, appleHeroImageUrl: current.heroImageSourceUrl, appleHeroSourceUrl: '' }))} disabled={saving} className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-2.5 text-[11px] font-semibold text-[#2B1A12] disabled:opacity-40">
                      Reprendre la photo Google Wallet
                    </button>
                  )}
                  {walletDesign.appleHeroImageUrl && (
                    <button type="button" onClick={() => setWalletDesign(current => ({ ...current, appleHeroImageUrl: '', appleHeroSourceUrl: '' }))} disabled={saving} className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-2.5 text-[11px] font-semibold text-[#2B1A12]/75 disabled:opacity-40">
                      Retirer
                    </button>
                  )}
                </div>
                <p className="mt-2 text-[10px] leading-4 text-[#2B1A12]/65">PNG, JPG ou WebP, 8 Mo maximum. Une photo large (paysage) rend le mieux dans le bandeau.</p>
                {applePhoto && (
                  <button type="button" onClick={() => setWalletCropPlatform('apple')} disabled={saving} className="mt-3 rounded-xl bg-[#4A2C1D] px-4 py-2.5 text-[11px] font-semibold text-[#FBF7F0] disabled:opacity-40">
                    Recadrer la photo
                  </button>
                )}
                {walletCropPlatform === 'apple' && cropEditor}
              </StudioCard>

              <StudioCard eyebrow="Apple Wallet · Couleurs" title="Les couleurs de la carte iPhone">
                <div className="grid grid-cols-3 gap-2">
                  {([['Fond', 'appleBackgroundColor', 'background'], ['Texte', 'appleTextColor', 'text'], ['Accent', 'appleAccentColor', 'accent']] as const).map(([name, key, part]) => (
                    <label key={key} className="text-center text-[10px] font-semibold text-[#2B1A12]">
                      {name}
                      <input type="color" value={walletDesign[key] || lookFor(design.templateId, null)[part]} onChange={e => setWalletDesign(current => ({ ...current, [key]: e.target.value }))} className="mt-1 h-11 w-full cursor-pointer rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-1" />
                    </label>
                  ))}
                </div>
                <button type="button" onClick={() => setWalletDesign(current => ({ ...current, appleBackgroundColor: '', appleTextColor: '', appleAccentColor: '' }))} className="mt-2 text-[10px] font-semibold text-[#8A5226]">Revenir aux couleurs du thème</button>
                <div className="mt-3">
                  <AppleStripPreview templateId={design.templateId} walletDesign={walletDesign} photoUrl={applePhoto} establishmentName={establishment.name} stamps={passMode === 'STAMP'} goal={program.stampGoal} />
                </div>
              </StudioCard>

              <StudioCard eyebrow="Apple Wallet · PassKit" title={`${APPLE_WALLET_TEMPLATES.length} cartes par type de commerce`}>
                <p className="text-xs leading-5 text-[#2B1A12]/75">
                  Parcourez les {APPLE_WALLET_TEMPLATES.length} cartes en taille réelle, puis touchez « Choisir cette carte ».
                </p>
                <p className="mt-2 rounded-xl border border-[#4A2C1D]/20 bg-[#FBF7F0] px-3 py-2 text-[10px] leading-4 text-[#2B1A12]/75">
                  En attendant la validation Apple, choisissez et enregistrez votre carte dès maintenant : elle sera reprise pour générer les cartes iPhone dès que le certificat sera actif.
                </p>
                <div className="mt-5 flex items-center justify-between gap-3 sm:hidden">
                  <button type="button" onClick={() => scrollAppleCarousel(-1)} className="grid h-10 w-10 place-items-center rounded-full border border-[#4A2C1D]/25 text-[#4A2C1D]" aria-label="Carte précédente"><ChevronLeft size={18} /></button>
                  <p className="text-xs font-semibold text-[#2B1A12]">Carte {appleCarouselIndex + 1} / {APPLE_WALLET_TEMPLATES.length}</p>
                  <button type="button" onClick={() => scrollAppleCarousel(1)} className="grid h-10 w-10 place-items-center rounded-full border border-[#4A2C1D]/25 text-[#4A2C1D]" aria-label="Carte suivante"><ChevronRight size={18} /></button>
                </div>
                <div
                  ref={appleCarouselRef}
                  onScroll={event => {
                    const el = event.currentTarget;
                    const first = el.firstElementChild as HTMLElement | null;
                    if (!first) return;
                    setAppleCarouselIndex(Math.max(0, Math.min(APPLE_WALLET_TEMPLATES.length - 1, Math.round(el.scrollLeft / (first.offsetWidth + 16)))));
                  }}
                  className="-mx-5 mt-3 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 scrollbar-none sm:mx-0 sm:mt-5 sm:grid sm:grid-cols-2 sm:gap-x-5 sm:gap-y-8 sm:overflow-visible sm:px-0 sm:pb-0"
                >
                  {[...APPLE_WALLET_TEMPLATES].sort((a, b) => Number(Boolean(b.effect)) - Number(Boolean(a.effect))).map(template => {
                    const selected = walletDesign.appleTemplateId === template.id;
                    return (
                      <div key={template.id} className="w-[min(82vw,380px)] shrink-0 snap-center sm:w-auto">
                        <button type="button" onClick={() => chooseAppleCard(template)} className={`block w-full rounded-[28px] p-1.5 transition ${selected ? 'ring-2 ring-[#4A2C1D]' : ''}`} aria-pressed={selected} aria-label={`Choisir la carte ${template.name}`}>
                          <div className="pointer-events-none">
                            <AppleWalletPassPreview templateId={template.id} establishmentName={establishment.name} photoUrl={applePhoto} logoUrl={walletDesign.logoUrl || establishment.logoUrl || ''} mode={passMode} showQr={walletDesign.showQr} colors={selected ? walletDesign : undefined} />
                          </div>
                        </button>
                        <div className="mt-3 flex items-start justify-between gap-3 px-1">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#2B1A12]">{template.name}</p>
                            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A5226]">{template.sectors}</p>
                            <p className="mt-1 text-[11px] leading-4 text-[#2B1A12]/70">{template.description}</p>
                          </div>
                          <button type="button" onClick={() => chooseAppleCard(template)} className={`shrink-0 rounded-full px-3.5 py-2 text-[10px] font-bold ${selected ? 'bg-[#4A2C1D] text-[#FBF7F0]' : 'border border-[#4A2C1D]/30 text-[#4A2C1D]'}`}>
                            {selected ? 'Choisie ✓' : 'Choisir cette carte'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 rounded-2xl border border-[#4A2C1D]/30 bg-[#FBF7F0] p-4">
                  <p className="text-xs font-semibold text-[#2B1A12]">Carte choisie · {getAppleWalletTemplate(walletDesign.appleTemplateId).name}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {getAppleWalletTemplate(walletDesign.appleTemplateId).fields.primary.map(field => <span key={field} className="rounded-lg bg-[#F4EBDD] px-2.5 py-1.5 text-[10px] text-[#8A5226]">Principal : {APPLE_WALLET_FIELD_LABELS[field]}</span>)}
                    {getAppleWalletTemplate(walletDesign.appleTemplateId).fields.secondary.map(field => <span key={field} className="rounded-lg bg-[#F4EBDD] px-2.5 py-1.5 text-[10px] text-[#2B1A12]/85">{APPLE_WALLET_FIELD_LABELS[field]}</span>)}
                  </div>
                  <span className="mt-3 inline-flex rounded-full border border-[#4A2C1D]/40 px-3 py-1.5 text-[10px] text-[#2B1A12]/80">Enregistrée · génération iPhone dès la validation Apple</span>
                </div>
              </StudioCard>
            </div>
          )}
        </div>
            </div>
          </>




        <aside className="sticky top-6 h-fit overflow-hidden rounded-3xl bg-[#F4EBDD] p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#8A5226]">Le Miroir</p>
              <p className="mt-1 text-xs text-[#2B1A12]/65">Aperçu permanent et synchronisé</p>
            </div>
            <span className="rounded-full bg-[#FBF7F0] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[.12em] text-[#8A5226]">
              {visibleTabs.find(item => item.id === tab)?.label}
            </span>
          </div>

          <div className="flex min-h-[500px] w-full items-center justify-center overflow-visible rounded-[24px] bg-[#FBF7F0]/[.03] p-3 sm:min-h-[560px]">
            {tab === 'googleWallet' ? (
              <GoogleWalletPassPreview templateId={walletDesign.googleTemplateId} establishmentName={establishment.name} walletDesign={walletDesign} logoUrl={walletDesign.logoUrl || establishment.logoUrl || ''} customTemplates={walletDesign.googleCustomTemplates} />
            ) : tab === 'appleWallet' ? (
              <div className="w-full max-w-[380px]"><AppleWalletPassPreview templateId={walletDesign.appleTemplateId} establishmentName={establishment.name} photoUrl={applePhoto} logoUrl={walletDesign.logoUrl || establishment.logoUrl || ''} mode={passMode} showQr={walletDesign.showQr} colors={walletDesign} /></div>
            ) : <LoyaltyPreview config={previewConfig} />}
          </div>
          {(tab === 'googleWallet' || tab === 'appleWallet') && (
            <div className="mt-3 space-y-2">
              <p className="text-center text-[9px] text-[#2B1A12]/60">Aperçu du modèle {tab === 'googleWallet' ? 'Google Loyalty Class' : 'Apple PassKit Store Card'} sélectionné</p>
              <div className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-3 text-center">
                <p className="text-[10px] font-semibold text-[#2B1A12]">{tab === 'googleWallet' ? 'Structure Google Wallet prête à soumettre' : 'Structure Apple Wallet prête à signer'}</p>
                <p className="mt-1 text-[9px] text-[#2B1A12]/65">{tab === 'googleWallet' ? `${walletCatalog.filter(item => item.publication_status === 'published').length} modèle(s) approuvé(s)` : 'Certificat Pass Type ID requis pour générer le .pkpass'}</p>
              </div>
            </div>
          )}

          <div className="mt-4 rounded-2xl bg-[#FBF7F0] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[.16em] text-[#8A5226]">Carte actuelle</p>
                <p className="mt-1 text-sm font-semibold text-[#8A5226]">{establishment.name}</p>
              </div>
              <span className={`h-2.5 w-2.5 rounded-full ${previewChannelReady ? 'bg-[#4A2C1D]' : 'bg-[#4A2C1D]'}`} title={previewChannelReady ? 'Synchronisation active' : 'Connexion en cours'} />
            </div>
            <p className="mt-2 text-[10px] leading-4 text-[#2B1A12]/60">
              {program.programType === 'STAMP'
                ? `${program.stampGoal} tampons`
                : program.programType === 'POINTS_DISCOUNT'
                  ? `${program.discountPointsThreshold} points · ${program.discountPercent}%`
                  : `${program.pointsPerCurrency} point(s) / MAD`}
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}

function GoogleWalletPassPreview({ templateId, establishmentName, walletDesign, logoUrl, rowsOverride, customTemplates = [], compact = false }: {
  templateId: string;
  establishmentName: string;
  walletDesign: WalletDesignState;
  logoUrl: string;
  rowsOverride?: GoogleWalletFieldKey[][];
  customTemplates?: GoogleWalletTemplate[];
  compact?: boolean;
}) {
  const template = [...GOOGLE_WALLET_TEMPLATES, ...customTemplates].find(item => item.id === templateId) ?? GOOGLE_WALLET_TEMPLATES[0];
  const selected = templateId === walletDesign.googleTemplateId;
  const hero = selected ? walletDesign.heroImageUrl || walletDesign.heroImageSourceUrl : '';
  const selectedRows = rowsOverride ?? walletDesign.googleTemplateLayouts?.[templateId] ?? template.rows;
  const extra = walletDesign as WalletDesignState & Record<string, unknown>;
  const backgroundColor = normalizeGoogleWalletBackgroundColor(selected ? walletDesign.backgroundColor : template.background);
  const textColor = googleWalletTextColor(backgroundColor);
  const banner = useMemo(
    () => (hero ? '' : walletBannerDataUrl(template.pattern ?? 'rings', template.accent, backgroundColor)),
    [hero, template.pattern, template.accent, backgroundColor],
  );
  const fieldValues: Record<GoogleWalletFieldKey, { label: string; value: string }> = {
    balance: { label: walletDesign.showPoints ? 'Solde' : 'En caisse', value: walletDesign.showPoints ? '7 / 10 tampons' : 'Présentez votre carte' },
    accountName: { label: 'Membre', value: 'Sanae Bennani' },
    accountId: { label: 'N° membre', value: 'KEL-2048' },
    reward: { label: 'Prochaine récompense', value: String(extra.walletRewardLabel || 'Cadeau fidélité') },
    tier: { label: 'Niveau', value: String(extra.walletTierLabel || 'Signature') },
    venue: { label: 'Établissement', value: establishmentName || 'KELYANI' },
    offer: { label: 'Avantage actif', value: String(extra.walletOfferLabel || '10 % membre') },
    program: { label: 'Programme', value: walletDesign.headerText || 'Carte de fidélité' },
  };
  const title = (selected ? walletDesign.cardTitle : '') || establishmentName || 'Programme fidélité';
  return (
    <div className={`${compact ? 'w-full' : 'w-full max-w-[330px]'} overflow-hidden rounded-[20px] shadow-xl`} style={{ background: backgroundColor, color: textColor, fontFamily: 'Roboto, Inter, system-ui, sans-serif' }}>
      <div className={compact ? 'px-3 pt-3' : 'px-4 pt-4'}>
        <div className="flex items-center gap-2">
          {logoUrl
            ? <img src={logoUrl} alt="" className={`${compact ? 'h-6 w-6' : 'h-9 w-9'} rounded-full bg-white object-contain p-0.5`} />
            : <span className={`${compact ? 'h-6 w-6 text-[9px]' : 'h-9 w-9 text-sm'} grid shrink-0 place-items-center rounded-full bg-white font-bold text-[#2B1A12]`}>{(establishmentName || 'K').trim().charAt(0).toUpperCase()}</span>}
          <p className={`${compact ? 'text-[10px]' : 'text-sm'} min-w-0 truncate font-medium opacity-90`}>{title}</p>
        </div>
        <p className={`${compact ? 'mt-2 text-xs' : 'mt-4 text-xl'} truncate`}>{walletDesign.headerText || 'Carte de fidélité'}</p>
        <div className={`${compact ? 'mt-2 space-y-1.5' : 'mt-3 space-y-3'}`}>
          {selectedRows.map((row, rowIndex) => (
            <div key={`${templateId}-${rowIndex}`} className="flex justify-between gap-3">
              {row.map((fieldKey, fieldIndex) => {
                const item = fieldValues[fieldKey];
                const big = rowIndex === 0 && fieldIndex === 0;
                return (
                  <div key={`${fieldKey}-${fieldIndex}`} className={`min-w-0 ${fieldIndex > 0 && fieldIndex === row.length - 1 ? 'text-right' : ''}`}>
                    <p className={`${compact ? 'text-[7px]' : 'text-[10px]'} truncate opacity-75`}>{item.label}</p>
                    <p className={`${compact ? (big ? 'text-[11px]' : 'text-[9px]') : (big ? 'text-xl' : 'text-sm')} truncate font-medium`}>{item.value}</p>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {walletDesign.showQr && (
          <div className={`${compact ? 'my-2 h-10 w-10 p-1' : 'my-4 h-24 w-24 p-2'} mx-auto grid grid-cols-5 gap-[2px] rounded-lg bg-white`}>
            {Array.from({ length: 25 }, (_, index) => <span key={index} className="rounded-[1px]" style={{ background: (index * 7 + 3) % 3 === 0 ? '#FFFFFF' : '#1F1F1F' }} />)}
          </div>
        )}
      </div>
      {hero
        ? <img src={hero} alt="" className="block aspect-[1032/336] w-full object-cover" />
        : banner && <img src={banner} alt="" className="block aspect-[1032/336] w-full" />}
    </div>
  );
}

function AppleWalletPassPreview({ templateId, establishmentName, photoUrl, logoUrl, mode, showQr, colors }: {
  colors?: Pick<WalletDesignState, 'appleBackgroundColor' | 'appleTextColor' | 'appleAccentColor'>;
  templateId: string;
  establishmentName: string;
  photoUrl: string | null;
  logoUrl: string;
  mode: 'STAMP' | 'DISCOUNT' | 'POINTS';
  showQr: boolean;
}) {
  const base = appleTemplateAsPassTemplate(getAppleWalletTemplate(templateId));
  // Same override as the real iPhone pass (appleLook).
  const custom = appleLook({ ...base, pattern: 'none' }, { wallet_design: colors });
  const template = {
    ...base,
    background: custom.background,
    backgroundEnd: custom.backgroundEnd,
    text: custom.text,
    accent: custom.accent,
    light: googleWalletTextColor(custom.background) !== '#FFFFFF',
  };
  return (
    <WalletPassCard
      template={template}
      config={{ show_qr: showQr, background_image_url: photoUrl, logo_url: logoUrl || null, rewardName: 'Cadeau fidélité' }}
      card={{ establishmentName: establishmentName || 'Votre commerce', points: 720, stampsBalance: 6, stampGoal: 8, rewardName: 'Cadeau fidélité', stampRewardName: 'Cadeau fidélité', rewardPointsRequired: 1000, customerName: 'Sanae B.', loyaltyNumber: 'KEL-2048', cardUrl: 'https://kelyani.com' }}
      mode={mode}
      cardWidth="100%"
    />
  );
}

function StudioCard({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[24px] border border-[#E6D9C4]/10 bg-[#FBF7F0] p-4 shadow-[0_10px_35px_rgba(104,109,118,0.035)] sm:p-5">
      <div className="mb-3 sm:mb-5">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#8A5226]">{eyebrow}</p>
        <h3 className="mt-1 text-lg font-semibold text-[#8A5226]">{title}</h3>
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[10px] font-bold uppercase tracking-[.1em] text-[#2B1A12]/70">
      {label}
      {children}
    </label>
  );
}

function Metric({ label, value, icon }: { label: string; value: string | number; icon?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-3.5">
      <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.12em] text-[#2B1A12]/60">
        {icon}
        {label}
      </div>
      <p className="mt-2 text-lg font-semibold text-[#8A5226]">{value}</p>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full p-1 transition ${checked ? 'bg-[#4A2C1D]' : 'bg-[#FBF7F0]/15'}`}
    >
      <span className={`block h-5 w-5 rounded-full bg-[#FBF7F0] shadow-sm transition ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-[10px] font-bold uppercase tracking-[.1em] text-[#2B1A12]/70">
      {label}
      <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-2">
        <input type="color" value={value} onChange={e => onChange(e.target.value)} className="h-9 w-10 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
        <input value={value} onChange={e => onChange(e.target.value)} className="min-w-0 flex-1 bg-transparent px-1 text-xs font-semibold uppercase text-[#8A5226] outline-none" />
      </div>
    </label>
  );
}

function ReferralField({
  label,
  type,
  value,
  onChange,
}: {
  label: string;
  type: LoyaltyReferralBonusType;
  value: number;
  onChange: (type: LoyaltyReferralBonusType, value: number) => void;
}) {
  return (
    <div>
      <p className="text-xs font-semibold text-[#2B1A12]/75">{label}</p>
      <div className="mt-2 grid grid-cols-[1fr_110px] gap-2">
        <select value={type} onChange={e => onChange(e.target.value as LoyaltyReferralBonusType, value)} className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55">
          <option value="POINTS">Points</option>
          <option value="STAMP">Tampons</option>
          <option value="REDUCTION">Réduction</option>
        </select>
        <input
          type="number"
          min="0"
          value={value}
          onChange={e => onChange(type, Math.max(0, Number(e.target.value) || 0))}
          className="h-12 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 text-sm font-medium text-[#8A5226] outline-none transition focus:border-[#E6D9C4]/40 focus:ring-2 focus:ring-[#8A5226]/15 placeholder:text-[#2B1A12]/55"
        />
      </div>
    </div>
  );
}

