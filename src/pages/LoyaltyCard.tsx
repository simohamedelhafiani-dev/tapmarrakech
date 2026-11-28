import LegalLinks from '@/components/LegalLinks';
import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  Gift,
  Link2,
  MessageCircle,
  Share2,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { ReactNode } from 'react';

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> };
import { defaultLoyaltyDesignConfig } from '@/components/LoyaltyCardVisual';
import type { LoyaltyExperienceReward } from '@/components/loyalty/LoyaltyExperience';
import { LoyaltyCardVisual, type LoyaltyDesignConfig } from '@/components/LoyaltyCardVisual';
import { supabase } from '@/lib/supabase';
import { enableLoyaltyPush, getLoyaltyPushSubscription } from '@/lib/loyaltyPush';
import SmartNearbyGPS from '@/components/loyalty/SmartNearbyGPS';
import SmartCardOffers, { buildSmartMessages, useSmartOffers } from '@/components/loyalty/SmartCardOffers';

type Card = {
  customer_id: string;
  establishment_id: string;
  establishment_name: string;
  establishment_logo_url: string | null;
  loyalty_number: string;
  first_name: string;
  last_name: string | null;
  points_balance: number;
  stamps_balance?: number;
  stamps_total?: number;
  total_points_earned?: number;
};

type HistoryItem = { id: string; points: number; type: string; description: string | null; amount: number | null; created_at: string; };
type CustomerTier = { tier_key:string;tier_name:string;sort_order:number;total_points:number;rewards_redeemed:number;ticket_multiplier:number;next_tier_key:string|null;next_tier_name:string|null;next_points:number|null;next_rewards:number|null };
type ActiveRaffle = { id:string; title:string; description:string|null; prize_name:string; prize_description:string|null; starts_at:string; draw_at:string; winners_count:number; participant_count:number };

type RaffleWinner = {
  id: string;
  raffle_id: string;
  title: string;
  prize_name: string;
  prize_description: string | null;
  valid_from: string;
  valid_until: string;
  reservation_required: boolean;
  single_use: boolean;
  non_cumulative: boolean;
  status: 'PENDING' | 'REDEEMED' | 'EXPIRED';
  claim_token: string;
  drawn_at: string;
};

type CardNotification = {
  id: string;
  title: string;
  message: string;
  type: 'INFO' | 'OFFER' | 'REWARD' | 'POINTS';
  created_at: string;
  expires_at: string | null;
  is_read: boolean;
};

type Design = {
  template_id: string;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  text_color: string;
  button_color: string;
  border_radius: number;
};

type WalletCustomerDesign = {
  id: string;
  design_key: string;
  display_name: string;
  design_config: Record<string, unknown>;
  google_class_id: string | null;
  google_review_status: string | null;
  apple_ready: boolean;
};

type EngagementContext = {
  google_review_url: string | null;
  tripadvisor_review_url: string | null;
  review_bonus_points: number;
  feedback_bonus_points: number;
  whatsapp_number: string | null;
  google_claimed: boolean;
  tripadvisor_claimed: boolean;
  feedback_submitted: boolean;
};

export default function LoyaltyCard() {
  const token = window.location.pathname.split('/').filter(Boolean).pop() ?? '';
  const [card, setCard] = useState<Card | null>(null);
  const [design, setDesign] = useState<Design>({
    template_id: 'custom',
    primary_color: '#686D76',
    secondary_color: '#686D76',
    background_color: '#F4EBDD',
    text_color: '#FFFFFF',
    button_color: '#686D76',
    border_radius: 24,
  });
  const [designConfig, setDesignConfig] = useState(defaultLoyaltyDesignConfig);
  const [program, setProgram] = useState({
    program_type: 'POINTS_REWARD' as 'STAMP' | 'POINTS_REWARD' | 'POINTS_DISCOUNT',
    stamp_goal: 10,
    stamps_balance: 0,
    stamp_reward_name: null as string | null,
    stamp_reward_description: null as string | null,
    discount_percent: null as number | null,
    discount_valid_days: 7,
    discount_points_threshold: 1000,
    discount_expires_at: null as string | null,
    referral_enabled: false,
  });
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referralOpen, setReferralOpen] = useState(false);
  const [referralLoading, setReferralLoading] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  const [referralQrDataUrl, setReferralQrDataUrl] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [notifications, setNotifications] = useState<CardNotification[]>([]);
  const smartOffers = useSmartOffers(token);
  const [raffleWins, setRaffleWins] = useState<RaffleWinner[]>([]);
  const [activeRaffle, setActiveRaffle] = useState<ActiveRaffle | null>(null);
  const [raffleLoadError, setRaffleLoadError] = useState('');
  const [raffleDetailsOpen, setRaffleDetailsOpen] = useState(false);
  const [visibleRaffleCodes, setVisibleRaffleCodes] = useState<string[]>([]);
  const [copiedRaffleCode, setCopiedRaffleCode] = useState<string | null>(null);
  const [customerTier, setCustomerTier] = useState<CustomerTier | null>(null);
  const [rewards, setRewards] = useState<LoyaltyExperienceReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [cardSaved, setCardSaved] = useState(false);
  const [liveVersion, setLiveVersion] = useState(0);
  const [isLiveRefreshing, setIsLiveRefreshing] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [engagement, setEngagement] = useState<EngagementContext | null>(null);
  const [googleLinkAlreadyOpened, setGoogleLinkAlreadyOpened] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletMessage, setWalletMessage] = useState('');
  const [walletDesigns, setWalletDesigns] = useState<WalletCustomerDesign[]>([]);
  const [selectedWalletDesignId, setSelectedWalletDesignId] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('welcome') !== '1') return;

    setShowWelcome(true);
    params.delete('welcome');
    const cleanUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
    window.history.replaceState({}, '', cleanUrl);

    const timeout = window.setTimeout(() => setShowWelcome(false), 4500);
    return () => window.clearTimeout(timeout);
  }, []);

  const cardUrl = window.location.href;

  useEffect(() => {
    if (!token) return;
    let active = true;
    void supabase.rpc('get_public_loyalty_wallet_designs', { p_access_token: token }).then(({ data, error: designsError }) => {
      if (!active) return;
      if (designsError) {
        console.error('[KELYANI] Wallet designs unavailable:', designsError.message);
        setWalletDesigns([]);
        return;
      }
      const rows = (data ?? []) as WalletCustomerDesign[];
      setWalletDesigns(rows);
      setSelectedWalletDesignId(current => current && rows.some(row => row.id === current) ? current : rows[0]?.id ?? '');
    });
    return () => { active = false; };
  }, [token]);

  async function addToGoogleWallet() {
    if (!token || walletLoading) return;
    if (!selectedWalletDesignId || !walletDesigns.some(item => item.id === selectedWalletDesignId)) {
      setWalletMessage("Aucun modèle Google Wallet publié n'est disponible pour cette carte.");
      return;
    }
    setWalletLoading(true);
    setWalletMessage('');
    try {
      const { data, error: walletError } = await supabase.functions.invoke('google-wallet-create-pass', {
        body: { access_token: token, design_id: selectedWalletDesignId },
      });
      if (walletError) throw walletError;
      if (!data?.success || !data?.save_url) {
        throw new Error(data?.error || "Impossible de préparer Google Wallet.");
      }
      window.location.assign(data.save_url);
    } catch (error) {
      console.error('[KELYANI] Google Wallet pass generation failed:', error);
      setWalletMessage(error instanceof Error ? error.message : "Google Wallet est momentanément indisponible.");
    } finally {
      setWalletLoading(false);
    }
  }

  async function loadReferralCode() {
    if (!token || referralLoading || referralCode) return;

    setReferralLoading(true);
    setReferralCopied(false);

    try {
      const { data, error: referralError } = await supabase.rpc('get_public_referral_code', {
        p_access_token: token,
      });

      if (referralError) {
        console.error('Failed to load referral code:', referralError);
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      setReferralCode(row?.referral_code ?? null);
    } finally {
      setReferralLoading(false);
    }
  }

  async function openReferral() {
    setReferralOpen(true);
    await loadReferralCode();
  }

  const referralUrl = referralCode
    ? `${window.location.origin}/loyalty/join?ref=${encodeURIComponent(referralCode)}`
    : '';

  useEffect(() => {
    if (!referralOpen || !cardSaved || !referralUrl) {
      setReferralQrDataUrl('');
      return;
    }

    let active = true;

    void QRCode.toDataURL(referralUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#F4EBDD',
        light: '#FFFFFF',
      },
    }).then(dataUrl => {
      if (active) setReferralQrDataUrl(dataUrl);
    }).catch(error => {
      console.error('Failed to generate referral QR code:', error);
      if (active) setReferralQrDataUrl('');
    });

    return () => {
      active = false;
    };
  }, [referralOpen, referralUrl]);

  useEffect(() => {
    if (!cardSaved || !program.referral_enabled) return;
    void loadReferralCode();
  }, [cardSaved, program.referral_enabled]);

  useEffect(() => {
    if (!card?.customer_id) return;
    void (async () => {
      const { data, error } = await supabase.rpc('get_public_loyalty_customer_tier', { p_access_token: token });
      if (!error) {
        const row = Array.isArray(data) ? data[0] : data;
        setCustomerTier((row ?? null) as CustomerTier | null);
      }
    })();
  }, [card?.customer_id]);

  useEffect(() => {
    if (!card?.customer_id || !token) return;
    let cancelled = false;
    void (async () => {
      const { data: winnerData, error: winnerError } = await supabase.rpc('get_public_loyalty_raffle_winners', { p_access_token: token });
      if (!cancelled) {
        if (winnerError) console.error('[KELYANI] Impossible de charger les gains de tombola:', winnerError);
        else setRaffleWins((winnerData ?? []) as RaffleWinner[]);
      }
      setRaffleLoadError('');
      const { data, error: raffleError } = await supabase.rpc('get_public_loyalty_raffles', { p_access_token: token });
      if (cancelled) return;
      if (raffleError) {
        console.error('[KELYANI] Impossible de charger les tombolas de la carte:', raffleError);
        setActiveRaffle(null);
        setRaffleLoadError('Impossible de charger les tombolas pour cette carte. Réessayez dans un instant.');
        return;
      }
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      const now = Date.now();
      const current = (rows as ActiveRaffle[])
        .filter(raffle => new Date(raffle.draw_at).getTime() > now)
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime() || new Date(a.draw_at).getTime() - new Date(b.draw_at).getTime())[0] ?? null;
      setActiveRaffle(current);
      setRaffleLoadError('');
      console.info('[KELYANI] Tombolas reçues pour la carte:', { received: rows.length, active: Boolean(current) });
    })();
    return () => { cancelled = true; };
  }, [card?.customer_id, token]);

  // Remove the raffle from the customer card at its exact draw time, even if the page stays open.
  useEffect(() => {
    if (!activeRaffle) return;

    const remainingMs = new Date(activeRaffle.draw_at).getTime() - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      setActiveRaffle(null);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setActiveRaffle((current) => {
        if (!current || current.id !== activeRaffle.id) return current;
        return new Date(current.draw_at).getTime() <= Date.now() ? null : current;
      });
    }, remainingMs + 50);

    return () => window.clearTimeout(timeoutId);
  }, [activeRaffle]);

  const referralMessage = referralCode
    ? `🎁 Je t’invite à rejoindre le programme fidélité de ${card?.establishment_name || 'cet établissement'}.

Scanne le QR code ou ouvre ce lien pour rejoindre le programme fidélité.`
    : '';

  async function shareReferral() {
    if (!referralCode) return;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Invitation fidélité — ${card?.establishment_name || 'Programme fidélité'}`,
          text: referralMessage,
          url: referralUrl,
        });
        return;
      }

      await copyReferralCode();
    } catch {
      // User cancelled native sharing; keep the panel open.
    }
  }

  async function copyReferralCode() {
    if (!referralCode) return;

    try {
      await navigator.clipboard.writeText(referralUrl);
      setReferralCopied(true);
      window.setTimeout(() => setReferralCopied(false), 2200);
    } catch {
      // Clipboard can be unavailable on some browsers/contexts.
    }
  }

  useEffect(() => {
    const media = window.matchMedia?.('(display-mode: standalone)');
    const checkInstalled = () => {
      setIsInstalled(Boolean(media?.matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true));
    };
    checkInstalled();
    setCardSaved(Boolean(media?.matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true));
    media?.addEventListener?.('change', checkInstalled);

    const handler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      media?.removeEventListener?.('change', checkInstalled);
    };
  }, []);

  async function saveCardOnPhone() {
    if (isInstalled) return;

    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setCardSaved(true);
      }
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: card?.establishment_name || 'Ma carte fidélité',
          text: 'Ma carte fidélité',
          url: cardUrl,
        });
        setCardSaved(true);
        return;
      } catch {
        // User cancelled sharing; keep the page open.
      }
    }

    try {
      await navigator.clipboard.writeText(cardUrl);
      alert('Lien de votre carte copié. Ouvrez-le sur votre téléphone pour l’enregistrer.');
    } catch {
      alert('Utilisez le menu Partager puis « Ajouter à l’écran d’accueil ».');
    }
  }

  useEffect(() => {
    if (!token) {
      setError('Carte de fidélité introuvable.');
      setLoading(false);
      return;
    }

    window.localStorage.setItem('tapmarrakech:customer-card-token', token);

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    const request = indexedDB.open('tapmarrakech-pwa', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('settings')) request.result.createObjectStore('settings');
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put(token, 'customer-card-token');
      tx.oncomplete = () => db.close();
    };

    const load = async () => {
      const [
        { data: cardData, error: cardError },
        { data: designData },
        { data: programData },
        { data: historyData },
        { data: rewardsData },
        { data: discountData },
        { data: notificationsData },
        { data: engagementData },
      ] = await Promise.all([
        supabase.rpc('get_public_loyalty_card', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_card_builder_config', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_program_context', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_history', { p_access_token: token, p_limit: 20 }),
        supabase.rpc('get_public_loyalty_rewards', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_discount_status', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_notifications', { p_access_token: token, p_limit: 20 }),
        supabase.rpc('get_public_loyalty_engagement_context', { p_access_token: token }),
      ]);

      if (cardError || !cardData?.[0]) {
        setError('Cette carte de fidélité est introuvable ou indisponible.');
        setLoading(false);
        return;
      }

      const nextCard = cardData[0] as Card;
      setCard(nextCard);
      setHistory((historyData ?? []) as HistoryItem[]);
      setRewards((rewardsData ?? []) as LoyaltyExperienceReward[]);
      setNotifications((notificationsData ?? []) as CardNotification[]);
      const engagementRow = Array.isArray(engagementData) ? engagementData[0] : engagementData;
      try {
        setGoogleLinkAlreadyOpened(window.localStorage.getItem(`kelyani:google-review-clicked:${token}`) === '1');
      } catch {
        setGoogleLinkAlreadyOpened(false);
      }
      if (engagementRow) {
        setEngagement({
          google_review_url: engagementRow.google_review_url ?? null,
          tripadvisor_review_url: engagementRow.tripadvisor_review_url ?? null,
          review_bonus_points: Math.max(0, Number(engagementRow.review_bonus_points ?? 0)),
          feedback_bonus_points: Math.max(0, Number(engagementRow.feedback_bonus_points ?? 10)),
          whatsapp_number: engagementRow.whatsapp_number ?? null,
          google_claimed: Boolean(engagementRow.google_claimed),
          tripadvisor_claimed: Boolean(engagementRow.tripadvisor_claimed),
          feedback_submitted: Boolean(engagementRow.feedback_submitted),
        });
      }

      const designRow = Array.isArray(designData) ? designData[0] : designData;
      if (designRow) {
        setDesign({
          template_id: designRow.template_id ?? 'custom',
          primary_color: designRow.primary_color === '#173D32' ? '#686D76' : designRow.primary_color ?? '#686D76',
          secondary_color: designRow.secondary_color === '#D3A84C' ? '#686D76' : designRow.secondary_color ?? '#686D76',
          background_color: designRow.background_color === '#F7F7F3' ? '#F4EBDD' : designRow.background_color ?? '#F4EBDD',
          text_color: designRow.text_color === '#173D32' ? '#FFFFFF' : designRow.text_color ?? '#FFFFFF',
          button_color: designRow.button_color === '#173D32' ? '#686D76' : designRow.button_color ?? '#686D76',
          border_radius: Number(designRow.border_radius ?? 24),
        });
        setDesignConfig({ ...defaultLoyaltyDesignConfig, ...(designRow.design_config ?? {}) });
      }

      const programRow = Array.isArray(programData) ? programData[0] : programData;
      if (programRow) {
        setProgram({
          program_type: programRow.program_type === 'STAMP' ? 'STAMP' : programRow.program_type === 'POINTS_DISCOUNT' || programRow.program_type === 'DISCOUNT' ? 'POINTS_DISCOUNT' : 'POINTS_REWARD',
          stamp_goal: Number(programRow.stamp_goal ?? 10),
          stamps_balance: Number(programRow.stamps_balance ?? 0),
          stamp_reward_name: programRow.stamp_reward_name ?? null,
          stamp_reward_description: programRow.stamp_reward_description ?? null,
          discount_percent: programRow.discount_percent != null ? Number(programRow.discount_percent) : null,
          discount_valid_days: Number(programRow.discount_valid_days ?? 7),
          discount_points_threshold: Number(programRow.discount_points_threshold ?? 1000),
          discount_expires_at: (Array.isArray(discountData) ? discountData[0]?.expires_at : discountData?.expires_at) ?? null,
          referral_enabled: programRow.referral_enabled === true || programRow.referral_enabled === 'true',
        });
      }

      document.title = nextCard.establishment_name || 'Carte fidélité';

      let manifest = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
      if (!manifest) {
        manifest = document.createElement('link');
        manifest.rel = 'manifest';
        document.head.appendChild(manifest);
      }
      manifest.href = `/api/loyalty-manifest?name=${encodeURIComponent(nextCard.establishment_name || 'Carte fidélité')}&logo=${encodeURIComponent(nextCard.establishment_logo_url || '')}&start_url=${encodeURIComponent(cardUrl)}`;

      const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]') as HTMLMetaElement | null;
      if (appleTitle) appleTitle.content = nextCard.establishment_name || 'Carte fidélité';

      const appleIcon = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
      if (appleIcon && nextCard.establishment_logo_url) appleIcon.href = nextCard.establishment_logo_url;

      setLoading(false);

      if (standalone) {
        document.body.style.background = '#F4EBDD';
      }
    };

    void load();

    return () => {
      // Realtime is attached after the initial load below.
    };
  }, [token, cardUrl]);

  useEffect(() => {
    if (!card?.establishment_id) return;

    const channel = supabase
      .channel(`loyalty-design-preview-${card.establishment_id}`)
      .on('broadcast', { event: 'loyalty-design-preview' }, ({ payload }) => {
        if (!payload || payload.establishmentId !== card.establishment_id) return;

        if (payload.design) {
          setDesign((current) => ({
            ...current,
            ...payload.design,
          }));
        }

        if (payload.designConfig) {
          setDesignConfig((current) => ({
            ...current,
            ...payload.designConfig,
          }));
        }

        if (payload.designConfig?.loyaltyType) {
          setProgram((current) => ({
            ...current,
            program_type: payload.designConfig.loyaltyType,
          }));
        }
      })
      .subscribe();
    return () => {
  void supabase.removeChannel(channel);
};
  }, [card?.establishment_id]);

  const openGoogleReview = async () => {
    if (!engagement?.google_review_url || engagement.google_claimed) return;

    // Open synchronously before awaiting Supabase so mobile browsers do not block the new tab.
    window.open(engagement.google_review_url, '_blank', 'noopener,noreferrer');

    // Record the click timestamp for establishment-level analytics. Google does not
    // expose the review author's email, so this event is not proof that a review was posted.
    if (card?.establishment_id) {
      const { error: trackingError } = await supabase.from('analytics_events').insert({
        establishment_id: card.establishment_id,
        event_type: 'google_redirect',
      });
      if (trackingError) {
        console.error('Failed to record Google review link click:', trackingError);
      }
    }

    // Prevent repeated clicks in this browser without claiming that a review was verified.
    try {
      window.localStorage.setItem(`kelyani:google-review-clicked:${token}`, '1');
    } catch {
      // Local storage may be unavailable; the click remains recorded when the insert succeeds.
    }
    setGoogleLinkAlreadyOpened(true);
    setReviewMessage('Le lien Google a été ouvert. Merci de partager librement votre expérience.');
  };

  const submitFeedback = async () => {
    if (!feedbackRating || feedbackSaving) return;
    setFeedbackSaving(true);
    setFeedbackMessage('');
    const { data, error: feedbackError } = await supabase.rpc('submit_public_loyalty_feedback', {
      p_access_token: token,
      p_rating: feedbackRating,
      p_comment: feedbackComment.trim() || null,
    });
    setFeedbackSaving(false);
    if (feedbackError) {
      setFeedbackMessage('Impossible d’envoyer votre retour pour le moment.');
      return;
    }
    const result = Array.isArray(data) ? data[0] : data;
    setCard(current => current ? { ...current, points_balance: Number(result?.points_balance ?? current.points_balance) } : current);
    setEngagement(current => current ? { ...current, feedback_submitted: true } : current);
    setFeedbackMessage(result?.points_awarded ? 'Merci ! +' + result.points_awarded + ' points ont été ajoutés.' : 'Merci pour votre retour !');
    setFeedbackComment('');
  };

  useEffect(() => {
    let active = true;

    const checkPushSubscription = async () => {
      try {
        const subscription = await getLoyaltyPushSubscription();
        if (active && subscription) setPushEnabled(true);
      } catch {
        // Push support is optional; keep the loyalty card usable without it.
      }
    };

    void checkPushSubscription();
    return () => { active = false; };
  }, [token]);

  const markNotificationRead = async (notificationId: string) => {
    const { data, error: readError } = await supabase.rpc('mark_public_loyalty_notification_read', { p_access_token: token, p_notification_id: notificationId });
    if (readError || data !== true) { console.error('[KELYANI] Impossible de marquer la notification comme lue:', readError); return; }
    setNotifications(current => current.map(item => item.id === notificationId ? { ...item, is_read: true } : item));
  };

  const activatePushNotifications = async () => {
    if (pushLoading || pushEnabled) return;

    setPushLoading(true);
    setPushMessage('');

    try {
      await enableLoyaltyPush(token, window.location.pathname);
      setPushEnabled(true);
      setPushMessage('Notifications activées. Vous recevrez les nouveaux messages même lorsque votre téléphone est verrouillé.');
    } catch (error) {
      console.error('Failed to enable loyalty push:', error);
      setPushMessage(error instanceof Error ? error.message : 'Impossible d’activer les notifications.');
    } finally {
      setPushLoading(false);
    }
  };





  useEffect(() => {
    if (!card?.customer_id || !card.establishment_id) return;

    let refreshTimeout: number | null = null;
    let disposed = false;
    let refreshSequence = 0;

    const refreshCard = async () => {
      if (disposed) return;

      const sequence = ++refreshSequence;
      setIsLiveRefreshing(true);

      const [
        { data: cardData },
        { data: designData },
        { data: programData },
        { data: historyData },
        { data: rewardsData },
        { data: discountData },
        { data: notificationsData },
        { data: engagementData },
      ] = await Promise.all([
        supabase.rpc('get_public_loyalty_card', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_card_builder_config', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_program_context', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_history', { p_access_token: token, p_limit: 20 }),
        supabase.rpc('get_public_loyalty_rewards', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_discount_status', { p_access_token: token }),
        supabase.rpc('get_public_loyalty_notifications', { p_access_token: token, p_limit: 20 }),
        supabase.rpc('get_public_loyalty_engagement_context', { p_access_token: token }),
      ]);

      if (disposed || sequence !== refreshSequence) return;

      if (cardData?.[0]) setCard(cardData[0] as Card);
      setHistory((historyData ?? []) as HistoryItem[]);
      setRewards((rewardsData ?? []) as LoyaltyExperienceReward[]);
      setNotifications((notificationsData ?? []) as CardNotification[]);
      const engagementRow = Array.isArray(engagementData) ? engagementData[0] : engagementData;
      if (engagementRow) {
        setEngagement({
          google_review_url: engagementRow.google_review_url ?? null,
          tripadvisor_review_url: engagementRow.tripadvisor_review_url ?? null,
          review_bonus_points: Math.max(0, Number(engagementRow.review_bonus_points ?? 0)),
          feedback_bonus_points: Math.max(0, Number(engagementRow.feedback_bonus_points ?? 10)),
          whatsapp_number: engagementRow.whatsapp_number ?? null,
          google_claimed: Boolean(engagementRow.google_claimed),
          tripadvisor_claimed: Boolean(engagementRow.tripadvisor_claimed),
          feedback_submitted: Boolean(engagementRow.feedback_submitted),
        });
      }

      const designRow = Array.isArray(designData) ? designData[0] : designData;
      if (designRow) {
        setDesign({
          template_id: designRow.template_id ?? 'custom',
          primary_color: designRow.primary_color === '#173D32' ? '#686D76' : designRow.primary_color ?? '#686D76',
          secondary_color: designRow.secondary_color === '#D3A84C' ? '#686D76' : designRow.secondary_color ?? '#686D76',
          background_color: designRow.background_color === '#F7F7F3' ? '#F4EBDD' : designRow.background_color ?? '#F4EBDD',
          text_color: designRow.text_color === '#173D32' ? '#FFFFFF' : designRow.text_color ?? '#FFFFFF',
          button_color: designRow.button_color === '#173D32' ? '#686D76' : designRow.button_color ?? '#686D76',
          border_radius: Number(designRow.border_radius ?? 24),
        });
        setDesignConfig({ ...defaultLoyaltyDesignConfig, ...(designRow.design_config ?? {}) });
      }

      const programRow = Array.isArray(programData) ? programData[0] : programData;
      if (programRow) {
        setProgram({
          program_type: programRow.program_type ?? 'POINTS',
          stamp_goal: Number(programRow.stamp_goal ?? 10),
          stamps_balance: Number(programRow.stamps_balance ?? 0),
          stamp_reward_name: programRow.stamp_reward_name ?? null,
          stamp_reward_description: programRow.stamp_reward_description ?? null,
          discount_percent: programRow.discount_percent != null ? Number(programRow.discount_percent) : null,
          discount_valid_days: Number(programRow.discount_valid_days ?? 7),
          discount_points_threshold: Number(programRow.discount_points_threshold ?? 1000),
          discount_expires_at: (Array.isArray(discountData) ? discountData[0]?.expires_at : discountData?.expires_at) ?? null,
          referral_enabled: Boolean(programRow.referral_enabled),
        });
      }

      // RPC calls are POST requests and are not browser-cacheable in the usual
      // way. We version the visual assets instead, which is the part that can
      // otherwise remain cached on a phone/PWA after a published upload.
      setLiveVersion(Date.now());
      requestAnimationFrame(() => {
        if (!disposed && sequence === refreshSequence) setIsLiveRefreshing(false);
      });
    };

    const scheduleRefresh = () => {
      if (refreshTimeout !== null) window.clearTimeout(refreshTimeout);
      refreshTimeout = window.setTimeout(() => {
        refreshTimeout = null;
        void refreshCard();
      }, 80);
    };

    const channel = supabase
      .channel(`loyalty-card-live-${card.customer_id}-${card.establishment_id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'loyalty_card_designs',
          filter: `establishment_id=eq.${card.establishment_id}`,
        },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'loyalty_settings',
          filter: `establishment_id=eq.${card.establishment_id}`,
        },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'loyalty_customers',
          filter: `id=eq.${card.customer_id}`,
        },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'loyalty_transactions',
          filter: `customer_id=eq.${card.customer_id}`,
        },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'loyalty_rewards',
          filter: `establishment_id=eq.${card.establishment_id}`,
        },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'loyalty_card_notifications',
          filter: `customer_id=eq.${card.customer_id}`,
        },
        scheduleRefresh,
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          scheduleRefresh();
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          window.setTimeout(() => {
            if (!disposed) scheduleRefresh();
          }, 500);
        }
      });

    // Database Broadcast is the authoritative refresh signal for the public
    // card. It covers tables whose Postgres Changes delivery is intentionally
    // blocked by RLS (customer data and private notifications) without
    // exposing any customer data in the broadcast payload.
    const broadcastChannels = [
      supabase
        .channel(`loyalty-card-customer:${card.customer_id}`)
        .on('broadcast', { event: 'loyalty-card-refresh' }, scheduleRefresh),
      supabase
        .channel(`loyalty-card-establishment:${card.establishment_id}`)
        .on('broadcast', { event: 'loyalty-card-refresh' }, scheduleRefresh),
    ];

    for (const broadcastChannel of broadcastChannels) {
      broadcastChannel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          scheduleRefresh();
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          window.setTimeout(() => {
            if (!disposed) scheduleRefresh();
          }, 500);
        }
      });
    }

    // Realtime is the primary path. This lightweight fallback only protects
    // installed PWAs/background tabs from missed websocket events.
    const refreshWhileVisible = () => {
      if (document.visibilityState === 'visible') void refreshCard();
    };
    const refreshInterval = window.setInterval(refreshWhileVisible, 15000);
    document.addEventListener('visibilitychange', refreshWhileVisible);

    return () => {
      disposed = true;
      if (refreshTimeout !== null) window.clearTimeout(refreshTimeout);
      window.clearInterval(refreshInterval);
      document.removeEventListener('visibilitychange', refreshWhileVisible);
      void supabase.removeChannel(channel);
    };
  }, [card?.customer_id, card?.establishment_id, token]);

  if (loading) return <PageShell><Loader /></PageShell>;

  if (!card) {
    return (
      <PageShell>
        <div className="rounded-[2rem] border border-[#2B1A12]/10 bg-[#FBF7F0] p-8 text-center shadow-luxury">
          <h1 className="font-display text-2xl text-forest">Carte indisponible</h1>
          <p className="mt-2 text-sm text-ink/50">{error}</p>
        </div>
      </PageShell>
    );
  }

  const fullName = `${card.first_name} ${card.last_name ?? ''}`.trim();

  const configuredType = (designConfig as typeof designConfig & { loyaltyType?: string }).loyaltyType;
  const mode =
    configuredType === 'STAMP' || designConfig.card_mode === 'STAMP' || program.program_type === 'STAMP'
      ? 'STAMP'
      : (configuredType as string) === 'POINTS_DISCOUNT' || (designConfig.card_mode as string) === 'POINTS_DISCOUNT' || (program.program_type as string) === 'POINTS_DISCOUNT'
        ? 'DISCOUNT'
        : 'POINTS';

  const discountThreshold = Number((designConfig as typeof designConfig & { discountPointsThreshold?: number }).discountPointsThreshold ?? program.discount_points_threshold ?? 1000);
  const discountValidDays = Number((designConfig as typeof designConfig & { discountValidDays?: number }).discountValidDays ?? program.discount_valid_days ?? 7);

  const discountUnlockDate = program.discount_expires_at;
  const hasPendingRaffleWin = raffleWins.some(win => win.status === 'PENDING');

  const raw = designConfig as typeof designConfig & {
    background_image_url?: string | null;
    logo_url?: string | null;
    discountPercent?: number;
    discountPointsThreshold?: number;
    discountValidDays?: number;
    rewardName?: string;
  };
  // Wallet-style message zone inside the card: latest unread notification, then Smart offers.
  const latestUnread = notifications.find(item => !item.is_read && (!item.expires_at || new Date(item.expires_at).getTime() > Date.now()));
  const cardMessages = [
    ...(latestUnread ? [{ id: `notif-${latestUnread.id}`, icon: '🔔', title: latestUnread.title, text: latestUnread.message }] : []),
    ...buildSmartMessages(smartOffers),
  ];
  return (
    <main className="ky-site-bg min-h-screen bg-[#F4EBDD] px-3 py-5 text-[#2B1A12] sm:px-6 sm:py-8">
      <div className="flex w-full flex-col items-center gap-4">
        <div className="w-full max-w-[430px]">
        {showWelcome && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#8A5226]/20 bg-[#FBF7F0] px-4 py-3 shadow-soft">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#4A2C1D]/10 text-[#2B1A12]">
              <Gift className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2B1A12]">Bienvenue dans votre programme fidélité 🎉</p>
              <p className="mt-0.5 text-[10px] leading-4 text-ink/45">Votre carte est maintenant active. Gardez-la sur votre téléphone.</p>
            </div>
            <button type="button" onClick={() => setShowWelcome(false)} className="ml-auto shrink-0 p-1 text-ink/30" aria-label="Fermer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex w-full min-w-0 justify-center">
          <div className={`w-full min-w-0 ${isLiveRefreshing ? 'opacity-90 transition-opacity duration-200' : 'opacity-100 transition-opacity duration-200'}`}>
            <LoyaltyCardVisual
              design={{
                template_id: design.template_id,
                primary_color: design.primary_color,
                secondary_color: design.secondary_color,
                background_color: design.background_color,
                text_color: design.text_color,
                border_radius: 34,
                config: {
                  ...designConfig,
                  background_image_url: raw.background_image_url || null,
                  logo_url: raw.logo_url || card.establishment_logo_url || null,
                  loyaltyType: configuredType as LoyaltyDesignConfig['loyaltyType'],
                  card_mode: mode === 'STAMP' ? 'STAMP' : mode === 'DISCOUNT' ? 'POINTS_DISCOUNT' : 'POINTS_REWARD',
                  show_qr: true,
                },
              }}
              card={{
                establishmentName: card.establishment_name,
                logoUrl: card.establishment_logo_url,
                points: card.points_balance,
                stampsBalance: program.stamps_balance,
                stampGoal: program.stamp_goal,
                stampRewardName: raw.rewardName || program.stamp_reward_name,
                rewardName: rewards[0]?.name || raw.rewardName || null,
                rewardPointsRequired: rewards[0]?.points_required,
                rewardDescription: rewards[0]?.description || null,
                discountPercent: raw.discountPercent ?? program.discount_percent ?? undefined,
                discountPointsThreshold: discountThreshold,
                discountExpiresAt: discountUnlockDate,
                discountValidDays,
                customerName: fullName,
                loyaltyNumber: card.loyalty_number,
                cardUrl: cardUrl,
                raffleTitle: activeRaffle?.title ?? null,
                rafflePrize: activeRaffle?.prize_name ?? null,
                raffleStartsAt: activeRaffle?.starts_at ?? null,
                raffleDrawAt: activeRaffle?.draw_at ?? null,
                customerTierName: customerTier?.tier_name ?? null,
                customerRankLabel: customerTier ? `${customerTier.total_points.toLocaleString("fr-FR")} points · ${customerTier.rewards_redeemed} récompenses` : null,
              }}
              programType={mode}
              cardWidth="min(100%, 400px)"
              onInviteFriend={program.referral_enabled === true && cardSaved ? () => { void openReferral(); } : undefined}
              messages={cardMessages}
            />
          </div>
        </div>

        <SmartCardOffers offers={smartOffers} />

        <section className="mt-4 w-full max-w-[400px] rounded-2xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-4 shadow-lg">
          {walletDesigns.length > 0 && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-semibold text-[#2B1A12]">Choisissez le design de votre carte</p>
              <div className="grid grid-cols-2 gap-2">
                {walletDesigns.map(item => {
                  const cfg = item.design_config || {};
                  const active = selectedWalletDesignId === item.id;
                  return (
                    <button key={item.id} type="button" onClick={() => setSelectedWalletDesignId(item.id)}
                      className={`rounded-xl border p-2 text-left transition ${active ? 'border-[#2B1A12]/70 bg-[#2B1A12]/10' : 'border-[#2B1A12]/10 bg-white/70'}`}>
                      <span className="block h-12 rounded-lg p-2 text-[9px] font-bold" style={{background:String(cfg.backgroundColor || '#F4EBDD'),color:String(cfg.textColor || '#FFFFFF')}}>
                        {String(cfg.cardTitle || item.display_name)}
                      </span>
                      <span className="mt-2 block text-[10px] font-medium text-[#2B1A12]">{item.display_name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => void addToGoogleWallet()}
            disabled={walletLoading || walletDesigns.length === 0 || !selectedWalletDesignId}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-[#2B1A12] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="grid h-6 w-6 place-items-center rounded-md bg-[#4A2C1D] text-xs font-black text-[#FBF7F0]">G</span>
            {walletLoading ? 'Préparation de votre carte…' : 'Ajouter à Google Wallet'}
          </button>
          {walletDesigns.length === 0 && <p className="mt-2 text-center text-[10px] leading-4 text-[#2B1A12]/65">Aucun modèle Wallet publié par cet établissement pour le moment.</p>}
          <p className="mt-2 text-center text-[10px] leading-4 text-[#2B1A12]/65">Votre compte, vos points et vos récompenses restent identiques quel que soit le design.</p>
          {walletMessage && <p role="alert" className="mt-3 text-center text-xs text-[#7A6556]">{walletMessage}</p>}
        </section>


        {(notifications.length > 0 || raffleWins.length > 0) && (
          <section className="mt-4 w-full space-y-3" aria-label="Notifications et gains de tombola">
            {notifications.length > 0 && <div className="overflow-hidden rounded-[1.75rem] border border-[#8A5226]/20 bg-[#FBF7F0] shadow-luxury">
              <div className="flex items-center justify-between border-b border-[#2B1A12]/10 px-5 py-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#4A2C1D]/10 text-[#2B1A12]"><Bell size={18} /></span><div><h2 className="text-sm font-semibold text-[#2B1A12]">Notifications</h2><p className="mt-0.5 text-[10px] text-[#2B1A12]/70">Les actualités de votre programme fidélité</p></div></div>{notifications.some(item => !item.is_read) && <span className="rounded-full bg-[#4A2C1D] px-2.5 py-1 text-[10px] font-bold text-[#FBF7F0]">{notifications.filter(item => !item.is_read).length} nouvelle(s)</span>}</div>
              <div className="divide-y divide-[#2B1A12]/8">{notifications.map(item => <button key={item.id} type="button" onClick={() => { if (!item.is_read) void markNotificationRead(item.id); }} className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-[#2B1A12]/[0.03]"><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.is_read ? 'bg-[#2B1A12]/20' : 'bg-[#4A2C1D]'}`} /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#2B1A12]">{item.title}{!item.is_read && <span className="text-[9px] font-bold uppercase tracking-wider text-[#2B1A12]">Nouveau</span>}</span><span className="mt-1 block whitespace-pre-line text-[11px] leading-5 text-[#2B1A12]/80">{item.message}</span><span className="mt-2 block text-[9px] text-[#2B1A12]/55">{new Date(item.created_at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</span></span></button>)}</div>
            </div>}
            {raffleWins.length > 0 && <div className="overflow-hidden rounded-[1.75rem] border border-[#8A5226]/25 bg-gradient-to-br from-[#FBF7F0] to-[#FBF7F0] shadow-luxury"><div className="flex items-center gap-3 border-b border-[#8A5226]/15 px-5 py-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#4A2C1D]/10 text-[#2B1A12]"><Trophy size={18} /></span><div><h2 className="text-sm font-semibold text-[#2B1A12]">Mes gains de tombola</h2><p className="mt-0.5 text-[10px] text-[#2B1A12]/70">Vos récompenses et leur validité</p></div></div><div className="space-y-3 p-4">{raffleWins.map(win => <div key={win.id} className="rounded-2xl border border-[#8A5226]/15 bg-white/70 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#2B1A12]">{win.title}</p><p className="mt-1 text-sm font-semibold text-[#2B1A12]">🎁 {win.prize_name}</p>{win.prize_description && <p className="mt-1 text-[11px] leading-5 text-[#2B1A12]/75">{win.prize_description}</p>}</div><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${win.status === 'PENDING' ? 'bg-[#4A2C1D]/15 text-[#8A5226]' : win.status === 'REDEEMED' ? 'bg-[#2B1A12]/10 text-[#2B1A12]/75' : 'bg-[#4A2C1D]/10 text-[#7A6556]'}`}>{win.status === 'PENDING' ? 'À utiliser' : win.status === 'REDEEMED' ? 'Utilisé' : 'Expiré'}</span></div><p className="mt-3 text-[10px] text-[#2B1A12]/70">Valable du {new Date(win.valid_from).toLocaleDateString('fr-FR')} au {new Date(win.valid_until).toLocaleDateString('fr-FR')}{win.reservation_required ? ' · Réservation obligatoire' : ''}</p>{win.status === 'PENDING' && <div className="mt-4 border-t border-[#8A5226]/15 pt-3"><button type="button" onClick={() => setVisibleRaffleCodes(current => current.includes(win.id) ? current.filter(id => id !== win.id) : [...current, win.id])} className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#8A5226]/25 bg-[#4A2C1D]/[0.07] px-3 py-3 text-left text-xs font-semibold text-[#8A5226]"><span>{visibleRaffleCodes.includes(win.id) ? 'Masquer le code gagnant' : 'Afficher mon code gagnant'}</span><span>{visibleRaffleCodes.includes(win.id) ? '−' : '+'}</span></button>{visibleRaffleCodes.includes(win.id) && <div className="mt-3 rounded-xl bg-white/70 p-3"><p className="text-[9px] uppercase tracking-wider text-[#2B1A12]/70">Code à présenter à l’établissement</p><p className="mt-2 break-all font-mono text-xs font-semibold tracking-wide text-[#2B1A12]">{win.claim_token}</p><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(win.claim_token); setCopiedRaffleCode(win.id); window.setTimeout(() => setCopiedRaffleCode(current => current === win.id ? null : current), 2000); } catch { setCopiedRaffleCode(null); } }} className="mt-3 rounded-lg bg-[#4A2C1D] px-3 py-2 text-[10px] font-bold text-[#FBF7F0]">{copiedRaffleCode === win.id ? 'Code copié' : 'Copier le code'}</button></div>}</div>}</div>)}</div></div>}
          </section>
        )}

        {engagement && (
          <section className="mt-4 space-y-3">
            {(engagement.google_review_url || engagement.tripadvisor_review_url || engagement.whatsapp_number) && (
              <div className="overflow-hidden rounded-[1.75rem] border border-[#2B1A12]/10 bg-[#FBF7F0] shadow-luxury">
                <div className="border-b border-[#2B1A12]/10 px-5 py-4">
                  <p className="text-[9px] font-bold uppercase tracking-[0.24em]" style={{ color: design.secondary_color }}>Expérience client</p>
                  <h2 className="mt-1 text-base font-semibold text-[#2B1A12]">Votre avis compte</h2>
                  <p className="mt-1 text-[11px] leading-5 text-[#2B1A12]/65">Partagez librement votre expérience. Le questionnaire fidélité vous permet, lui, de gagner des points.</p>
                </div>
                <div className="grid gap-2 p-4 sm:grid-cols-2">
                  {engagement.google_review_url && !engagement.google_claimed && !googleLinkAlreadyOpened && (
                    <button type="button" onClick={() => void openGoogleReview()} className="flex items-center justify-between gap-3 rounded-2xl border border-[#2B1A12]/10 bg-[#2B1A12]/[0.03] px-4 py-3 text-left transition hover:border-[#8A5226]/50">
                      <span className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#4A2C1D]/10 text-[#2B1A12]"><Star size={17} /></span><span><span className="block text-sm font-semibold text-[#2B1A12]">Avis Google</span><span className="block text-[10px] text-[#2B1A12]/60">Partager mon expérience</span></span></span>
                      <ExternalLink size={15} className="text-[#2B1A12]/60" />
                    </button>
                  )}
                  {engagement.whatsapp_number && (
                    <a href={'https://wa.me/' + engagement.whatsapp_number.replace(/\D/g, '') + '?text=' + encodeURIComponent('Bonjour, je suis titulaire de la carte fidélité de ' + (card?.establishment_name ?? 'votre établissement') + ' (' + (card?.first_name ?? 'Client') + ') et je souhaite réserver une table.')} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-[#4A2C1D] px-4 py-3 text-xs font-semibold text-[#FBF7F0] sm:col-span-2">
                      <MessageCircle size={16} /> Réserver / contacter sur WhatsApp
                    </a>
                  )}
                </div>
                {reviewMessage && (
                  <p className="px-5 pb-4 text-center text-xs font-medium text-[#2B1A12]" role="status" aria-live="polite">
                    {reviewMessage}
                  </p>
                )}
              </div>
            )}
            {!engagement.feedback_submitted && (
              <div className="overflow-hidden rounded-[1.75rem] border border-[#2B1A12]/10 bg-[#FBF7F0] shadow-luxury">
                <div className="px-5 py-4">
                  <p className="text-[9px] font-bold uppercase tracking-[0.24em]" style={{ color: design.secondary_color }}>Questionnaire</p>
                <h2 className="mt-1 text-base font-semibold text-[#2B1A12]">Comment était votre expérience ?</h2>
                <div className="mt-4 flex gap-2">
                  {[1,2,3,4,5].map(value => (
                    <button key={value} type="button" onClick={() => setFeedbackRating(value)} disabled={engagement.feedback_submitted || feedbackSaving} aria-label={value + ' sur 5'} className="transition hover:scale-105 disabled:opacity-70">
                      <Star size={28} fill={value <= feedbackRating ? design.secondary_color : 'transparent'} style={{ color: design.secondary_color }} />
                    </button>
                  ))}
                </div>
                {!engagement.feedback_submitted && feedbackRating > 0 && (
                  <div className="mt-4 space-y-3">
                    <textarea value={feedbackComment} onChange={e => setFeedbackComment(e.target.value)} maxLength={2000} rows={3} placeholder="Un commentaire à partager ? (facultatif)" className="w-full resize-none rounded-2xl border border-[#2B1A12]/10 bg-[#2B1A12]/[0.03] px-4 py-3 text-sm text-[#2B1A12] outline-none placeholder:text-[#2B1A12]/55 focus:border-[#8A5226]" />
                    <button type="button" onClick={() => void submitFeedback()} disabled={feedbackSaving} className="w-full rounded-2xl bg-[#4A2C1D] px-4 py-3 text-xs font-semibold text-[#FBF7F0] disabled:opacity-50">{feedbackSaving ? 'Envoi…' : `Envoyer mon retour · +${engagement.feedback_bonus_points} points`}</button>
                  </div>
                )}
                  {feedbackMessage && <p className="mt-3 text-xs text-[#2B1A12]">{feedbackMessage}</p>}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Les campagnes sont envoyées par Web Push. On ne les affiche pas dans la carte fidélité. */}
        {raffleLoadError && (
          <div role="status" className="mt-4 w-full rounded-xl border border-[#8A5226]/30 bg-[#4A2C1D]/10 px-4 py-3 text-xs leading-5 text-[#2B1A12]">
            {raffleLoadError}
          </div>
        )}


        {!pushEnabled && (
          <section className="mt-4 overflow-hidden rounded-[1.75rem] border border-[#8A5226]/20 bg-[#FBF7F0] p-5 shadow-luxury">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#4A2C1D]/10 text-[#2B1A12]">
                <Bell className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-[#2B1A12]">Recevoir les notifications</h2>
                <p className="mt-1 text-[11px] leading-5 text-[#2B1A12]/65">
                  Recevez les offres et messages de votre établissement directement sur votre téléphone, même lorsque la carte est fermée ou que l’écran est verrouillé.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void activatePushNotifications()}
              disabled={pushLoading}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4A2C1D] px-4 py-3 text-xs font-semibold text-[#FBF7F0] disabled:opacity-50"
            >
              <Bell size={15} />
              {pushLoading ? 'Activation…' : 'Activer les notifications'}
            </button>
            {pushMessage && (
              <p className="mt-3 text-center text-[10px] leading-4 text-[#2B1A12]" role="status">
                {pushMessage}
              </p>
            )}
          </section>
        )}

        {pushEnabled && pushMessage && (
          <p className="mt-3 text-center text-[10px] leading-4 text-[#2B1A12]" role="status">
            {pushMessage}
          </p>
        )}

        {!isInstalled && (
          <button
            type="button"
            onClick={() => void saveCardOnPhone()}
            className="mt-4 flex w-full items-center justify-center gap-3 rounded-2xl bg-electric-gradient px-5 py-4 text-sm font-semibold text-[#FBF7F0] shadow-electric transition hover:brightness-105"
          >
            <span className="text-lg">▣</span>
            Enregistrer ma carte sur mon téléphone
          </button>
        )}

        <p className="mt-2 text-center text-[10px] text-[#2B1A12]/60">Ajoutez-la à votre écran d’accueil ou partagez votre carte.</p>

        {referralOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4EBDD]/55 p-3 backdrop-blur-sm sm:p-6">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="public-referral-title"
              className="flex h-[40vh] max-h-[40vh] w-full max-w-[430px] flex-col overflow-hidden rounded-[2rem] border border-[#2B1A12]/10 bg-[#FBF7F0] shadow-luxury"
            >
              <div
                className="relative shrink-0 px-6 pb-4 pt-4"
                style={{ backgroundColor: design.primary_color, color: design.text_color }}
              >
                <button
                  type="button"
                  onClick={() => setReferralOpen(false)}
                  aria-label="Fermer"
                  className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-[#2B1A12]/10 transition hover:bg-[#2B1A12]/20"
                  style={{ color: design.text_color }}
                >
                  <X className="h-4 w-4" />
                </button>
                <h2 id="public-referral-title" className="pr-10 font-display text-xl">
                  Inviter un ami
                </h2>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden p-4">
                {referralLoading ? (
                  <div className="flex h-full items-center justify-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#8A5226] border-t-transparent" />
                  </div>
                ) : referralCode ? (
                  <div className="flex h-full flex-col items-center justify-center">
                    <p
                      className="mb-2 text-center text-sm font-semibold"
                      style={{ color: design.primary_color }}
                    >
                      Bienvenue dans la famille {card?.establishment_name || "cet établissement"} 🤍
                    </p>
                    <div className="flex aspect-square w-[min(30vh,210px)] max-w-full items-center justify-center rounded-2xl bg-white p-2 shadow-sm">
                      {referralQrDataUrl ? (
                        <img
                          src={referralQrDataUrl}
                          alt="QR Code de parrainage"
                          className="h-full w-full rounded-xl"
                        />
                      ) : (
                        <div className="h-full w-full animate-pulse rounded-xl bg-[#eef0ed]" />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center text-center text-sm text-[#2B1A12]/70">
                    Votre code de parrainage n’est pas encore disponible.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        <SmartNearbyGPS accessToken={token} />
        <LegalLinks className="mt-8 pb-2 text-[#2B1A12]/70" />
        </div>
      </div>
    </main>
  );
}

function readableTextColor(hexColor: string): string {
  const normalized = hexColor.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return '#FFFFFF';
  const channels = [0, 2, 4].map(offset => {
    const value = parseInt(normalized.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.42 ? '#FBF7F0' : '#FFFFFF';
}

function withLiveVersion(url: string, version: number) {
  if (!version || !url) return url;
  try {
    const nextUrl = new URL(url, window.location.origin);
    nextUrl.searchParams.set('v', String(version));
    return nextUrl.toString();
  } catch {
    return url;
  }
}

function PageShell({ children }: { children: ReactNode }) {
  return <main className="ky-site-bg min-h-screen bg-[#F4EBDD] px-4 py-6 text-[#2B1A12] sm:py-10"><div className="mx-auto w-full max-w-md">{children}</div></main>;
}

function Loader() {
  return <div className="grid min-h-screen place-items-center"><div className="h-9 w-9 animate-spin rounded-full border-2 border-forest border-t-transparent" /></div>;
}
