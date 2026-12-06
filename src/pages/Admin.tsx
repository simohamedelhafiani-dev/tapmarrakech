import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip } from 'recharts';
import { useLanguage, type Language } from '@/contexts/LanguageContext';
import {
  BarChart3,
  MessageCircle,
  Bell,
  Building2,
  Gift,
  Ticket,
  LogOut,
  Menu,
  Users,
  UserRound,
  X,
  CheckCircle2,
  UserPlus,
  Power,
  LockKeyhole,
  RefreshCw,
  MessageSquare,
  Brain,
  Plus,
  Save,
  Pencil,
  TrendingUp,
  DollarSign,
  UsersRound,
  Printer,
  CreditCard,
  AlertTriangle,
  Activity,
  Search,
  Filter,
  CalendarDays,
  ShieldCheck,
  Star,
  WalletCards,
  Trash2,
  Upload,
  Sparkles,
  FileText,
  Gem,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { getSearchLabels, ilikePattern } from '@/lib/search';
import { useAppNotifications } from '@/hooks/useAppNotifications';
import { NotificationBell } from '@/components/NotificationBell';
import KelyaniMark from '@/components/brand/KelyaniMark';
import LoyaltyStudio from '@/components/loyalty/LoyaltyStudio';
import LoyaltyProgramCustomization from '@/components/LoyaltyProgramCustomization';
import RecentActivity from '@/components/admin/RecentActivity';
import EvolutionCharts from '@/components/admin/EvolutionCharts';
import RecentLoyaltyCustomers from '@/components/admin/RecentLoyaltyCustomers';
import EstablishmentPerformanceTable from '@/components/admin/EstablishmentPerformanceTable';
import EstablishmentsSection from '@/components/admin/EstablishmentsSection';
import ProfileForm from '@/components/admin/ProfileForm';
import WifiForm from '@/components/admin/WifiForm';
import GoogleBusinessAdminSection from '@/components/admin/GoogleBusinessAdminSection';
import MenuStudio from '@/components/admin/menu/MenuStudio';
import LoyaltyNotificationsPanel from '@/components/admin/LoyaltyNotificationsPanel';
import LoyaltyRaffleStudio from '@/components/loyalty/LoyaltyRaffleStudio';
import { useRecentActivity } from '@/hooks/useRecentActivity';
import { useRecentLoyaltyCustomers } from '@/hooks/useRecentLoyaltyCustomers';
import { useAdminOverviewStats } from '@/hooks/useAdminOverviewStats';
import { useEstablishmentPerformance } from '@/hooks/useEstablishmentPerformance';
import { useEstablishments } from '@/hooks/useEstablishments';
import { useEstablishmentProfile } from '@/hooks/useEstablishmentProfile';
import { friendlyError } from '@/lib/userError';

type Establishment = {
  id: string;
  name: string;
  slug: string;
  ai_business_type_id: string | null;
  created_at: string;
  city?: string | null;
  business_type?: string | null;
};

type AIBusinessType = {
  id: string;
  name: string;
  description: string | null;
  ai_prompt: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

type StaffMember = {
  id: string;
  establishment_id: string;
  user_id: string;
  role: 'OWNER' | 'MANAGER' | 'STAFF';
  active: boolean;
  created_at: string;
  email: string;
  name: string;
  profileRole: 'admin' | 'responsible' | 'employee' | null;
};

type GlobalStats = {
  reviews: number;
  averageRating: number;
  positiveReviews: number;
  negativeReviews: number;
  loyaltyCustomers: number;
  analyticsEvents: number;
};

type BillingPlan = {
  id: string;
  name: string;
  price_mad: number;
  interval: string;
  active: boolean;
  features?: string[] | null;
};

type BillingSubscription = {
  id: string;
  establishment_id: string;
  plan_id: string;
  status: string;
  started_at: string | null;
  current_period_end: string | null;
  trial_days: number | null;
  plan?: BillingPlan | null;
};

type BillingSnapshot = {
  available: boolean;
  plans: BillingPlan[];
  subscriptions: BillingSubscription[];
  paymentsThisMonth: number;
  failedPayments: number;
  overdueInvoices: number;
  upcomingRenewals: number;
  mrr: number;
};

type AdminSection =
  | 'overview'
  | 'establishments'
  | 'responsibles'
  | 'employees'
  | 'reviews'
  | 'analysis'
  | 'ai'
  | 'analytics'
  | 'reports'
  | 'billing'
  | 'loyalty'
  | 'whatsapp'
  | 'system';

export default function Admin() {
  const { language, setLanguage } = useLanguage();
  const searchLabels = useMemo(() => getSearchLabels(language), [language]);
  const { user, signOut } = useAuth();
  const adminNotifications = useAppNotifications({ userId: user?.id, role: 'admin', language });
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    document.documentElement.classList.add('kelyani-app-locked');
    return () => document.documentElement.classList.remove('kelyani-app-locked');
  }, []);

  const sectionFromPath = (pathname: string): AdminSection => {
    const slug = pathname.replace(/^\/admin\/?/, '').split('/')[0];
    if (slug === 'reviews') return 'ai';
    const validSections: AdminSection[] = [
      'overview', 'establishments', 'responsibles', 'employees', 'reviews',
      'analysis', 'ai', 'analytics', 'reports', 'billing', 'loyalty', 'whatsapp', 'system',
    ];
    return validSections.includes(slug as AdminSection) ? slug as AdminSection : 'overview';
  };

  const pathForSection = (nextSection: AdminSection) =>
    nextSection === 'overview' ? '/admin' : `/admin/${nextSection}`;

  const [section, setSection] = useState<AdminSection>(() => sectionFromPath(window.location.pathname));
  const [aiWorkspaceTab, setAIWorkspaceTab] = useState<'home' | 'engine' | 'prompts' | 'google' | 'menus'>('home');
  const [selectedMenuEstablishmentId, setSelectedMenuEstablishmentId] = useState('');

  useEffect(() => {
    const nextSection = sectionFromPath(location.pathname);
    setSection(nextSection);

    // Preserve the old /admin/reviews deep link while Google reviews live in the AI workspace.
    const slug = location.pathname.replace(/^\/admin\/?/, '').split('/')[0];
    if (slug === 'reviews') setAIWorkspaceTab('google');
  }, [location.pathname]);
  const [open, setOpen] = useState(false);

  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [aiBusinessTypes, setAIBusinessTypes] = useState<AIBusinessType[]>([]);
  const [globalStats, setGlobalStats] = useState<GlobalStats>({
    reviews: 0,
    averageRating: 0,
    positiveReviews: 0,
    negativeReviews: 0,
    loyaltyCustomers: 0,
    analyticsEvents: 0,
  });

  const [billing, setBilling] = useState<BillingSnapshot>({
    available: false,
    plans: [],
    subscriptions: [],
    paymentsThisMonth: 0,
    failedPayments: 0,
    overdueInvoices: 0,
    upcomingRenewals: 0,
    mrr: 0,
  });


  const [loading, setLoading] = useState(true);

  const {
    establishments: establishmentList,
    loading: establishmentListLoading,
    error: establishmentListError,
    reload: reloadEstablishmentList,
  } = useEstablishments();

  const [selectedEstablishmentId, setSelectedEstablishmentId] = useState<string | null>(null);
  const [loyaltyTab, setLoyaltyTab] = useState<'program' | 'notifications' | 'raffles'>('program');

  useEffect(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    const establishmentIndex = parts.indexOf('establishments');
    const routeEstablishmentId = establishmentIndex >= 0 ? parts[establishmentIndex + 1] : null;

    if (routeEstablishmentId && establishmentList.some((item) => item.id === routeEstablishmentId)) {
      setSelectedEstablishmentId(routeEstablishmentId);
      if (user?.id) {
        window.localStorage.setItem(
          `tapmarrakech:selected-establishment:${user.id}`,
          routeEstablishmentId
        );
      }
      return;
    }

    if (location.pathname === '/admin/establishments') {
      setSelectedEstablishmentId(null);
      return;
    }

    if (!establishmentList.length || !user?.id) return;

    const storageKey = `tapmarrakech:selected-establishment:${user.id}`;
    const storedId = window.localStorage.getItem(storageKey);
    const selectedId = establishmentList.some((item) => item.id === storedId)
      ? storedId
      : establishmentList[0].id;

    setSelectedEstablishmentId(selectedId);
    if (selectedId) {
  window.localStorage.setItem(storageKey, selectedId);
}
  }, [location.pathname, establishmentList, user?.id]);
  const [showCreateEstablishmentForm, setShowCreateEstablishmentForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ id: string; type: 'establishment' | 'customer' | 'review'; title: string; subtitle: string; establishmentId?: string }>>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    console.log('[Establishments] HOOK DATA:', {
      status: establishmentListLoading ? 'loading' : 'success',
      count: establishmentList.length,
      establishments: establishmentList,
      error: (establishmentListError ? friendlyError(establishmentListError) : null),
    });
  }, [establishmentListLoading, establishmentList, establishmentListError]);


  useEffect(() => {
    let active = true;
    const query = searchQuery.trim();
    if (query.length < 2) { setSearchResults([]); setSearchLoading(false); return; }
    setSearchLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const pattern = ilikePattern(query);
        const [establishmentResponse, customerResponse, reviewResponse] = await Promise.all([
          supabase.from('establishments').select('id,name,slug,city').or(`name.ilike.${pattern},slug.ilike.${pattern},city.ilike.${pattern}`).order('created_at', { ascending: false }).limit(5),
          supabase.from('loyalty_customers').select('id,first_name,last_name,phone,loyalty_number,establishment_id').or(`first_name.ilike.${pattern},last_name.ilike.${pattern},phone.ilike.${pattern},loyalty_number.ilike.${pattern}`).order('created_at', { ascending: false }).limit(5),
          supabase.from('reviews').select('id,name,comment,rating,establishment_id').or(`name.ilike.${pattern},comment.ilike.${pattern}`).order('created_at', { ascending: false }).limit(5),
        ]);
        if (!active) return;
        if (establishmentResponse.error) console.error('Recherche établissements:', establishmentResponse.error);
        if (customerResponse.error) console.error('Recherche clients:', customerResponse.error);
        if (reviewResponse.error) console.error('Recherche avis:', reviewResponse.error);
        const establishmentResults = (establishmentResponse.data ?? []).map(item => ({ id: item.id, type: 'establishment' as const, title: item.name, subtitle: item.city ? `${searchLabels.establishment} · ${item.city}` : searchLabels.establishment, establishmentId: item.id }));
        const customerResults = (customerResponse.data ?? []).map(item => ({ id: item.id, type: 'customer' as const, title: [item.first_name, item.last_name].filter(Boolean).join(' ') || searchLabels.customer, subtitle: item.phone || item.loyalty_number || searchLabels.loyaltyCustomer, establishmentId: item.establishment_id }));
        const reviewResults = (reviewResponse.data ?? []).map(item => ({ id: item.id, type: 'review' as const, title: item.name || searchLabels.review, subtitle: `${item.rating}/5 ★ · ${String(item.comment || '').slice(0, 55)}`, establishmentId: item.establishment_id }));
        setSearchResults([...establishmentResults, ...customerResults, ...reviewResults].slice(0, 10));
      } catch (error) {
        console.error('Erreur recherche:', error);
        if (active) setSearchResults([]);
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [searchQuery, searchLabels]);

  const selectSearchResult = (result: { type: 'establishment' | 'customer' | 'review'; establishmentId?: string }) => {
    if (result.establishmentId) setSelectedEstablishmentId(result.establishmentId);
    if (result.type === 'establishment') navigate('/admin/establishments');
    else if (result.type === 'customer') navigate('/admin/loyalty');
    else { setAIWorkspaceTab('google'); navigate('/admin/ai'); }
    setSearchQuery('');
    setSearchOpen(false);
  };

  const [staffLoading, setStaffLoading] = useState(true);

  const loadEstablishments = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('establishments')
      .select('id, name, slug, created_at')
      .order('created_at', { ascending: false });

    console.log(
      '[KPI PROOF] loadEstablishments:',
      'rowCount=',
      data?.length ?? 0,
      'error=',
      (error ? friendlyError(error) : null)
    );

    if (error) {
      console.error('Erreur établissements:', error);
      setEstablishments([]);
    } else {
      setEstablishments((data ?? []).map((row) => ({ ...row, ai_business_type_id: null })));
    }

    setLoading(false);
  };

  const loadStaff = async () => {
    setStaffLoading(true);

    const { data: staffRows, error: staffError } = await supabase
      .from('establishment_staff')
      .select('id, establishment_id, user_id, role, active, created_at')
      .order('created_at', { ascending: false });

    if (staffError) {
      console.error('Erreur équipe:', staffError);
      setStaff([]);
      setStaffLoading(false);
      return;
    }

    const rows = staffRows ?? [];
    const userIds = rows.map((row) => row.user_id);

    if (userIds.length === 0) {
      setStaff([]);
      setStaffLoading(false);
      return;
    }

    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, email, name, role')
      .in('id', userIds);

    if (profilesError) {
      console.error('Erreur profils:', profilesError);
      setStaff([]);
      setStaffLoading(false);
      return;
    }

    const profileMap = new Map(
      (profiles ?? []).map((profile) => [
        profile.id,
        profile,
      ])
    );

    const result: StaffMember[] = rows.map((row) => {
      const profile = profileMap.get(row.user_id);

      return {
        id: row.id,
        establishment_id: row.establishment_id,
        user_id: row.user_id,
        role: row.role,
        active: row.active,
        created_at: row.created_at,
        email: profile?.email ?? '—',
        name: profile?.name ?? 'Utilisateur',
        profileRole: profile?.role ?? null,
      };
    });

    setStaff(result);
    setStaffLoading(false);
  };

  const loadAIBusinessTypes = async () => {
    const { data, error } = await supabase
      .from('ai_business_types')
      .select('id, name, description, ai_prompt, active, created_at, updated_at')
      .order('name', { ascending: true });

    if (error) {
      console.error('Erreur types IA:', error);
      setAIBusinessTypes([]);
      return;
    }

    setAIBusinessTypes(data ?? []);
  };

  const loadGlobalStats = async () => {
    try {
      const [
        { data: reviewRows, error: reviewsError },
        { count: loyaltyCustomers, error: loyaltyError },
        { count: analyticsEvents, error: analyticsError },
      ] = await Promise.all([
        supabase.from('reviews').select('rating'),
        supabase.from('loyalty_customers').select('id', { count: 'exact', head: true }),
        supabase.from('analytics_events').select('id', { count: 'exact', head: true }),
      ]);

      console.log(
        '[KPI PROOF] loadGlobalStats:',
        'reviewsRows=',
        reviewRows?.length ?? 0,
        'reviewsError=',
        (reviewsError ? friendlyError(reviewsError) : null),
        'loyaltyCustomers=',
        loyaltyCustomers ?? 0,
        'loyaltyError=',
        (loyaltyError ? friendlyError(loyaltyError) : null),
        'analyticsEvents=',
        analyticsEvents ?? 0,
        'analyticsError=',
        (analyticsError ? friendlyError(analyticsError) : null)
      );

      if (reviewsError || loyaltyError || analyticsError) {
        throw reviewsError ?? loyaltyError ?? analyticsError;
      }

      const ratings = (reviewRows ?? [])
        .map((row) => Number(row.rating))
        .filter((rating) => Number.isFinite(rating));

      const averageRating = ratings.length
        ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
        : 0;

      setGlobalStats({
        reviews: ratings.length,
        averageRating,
        positiveReviews: ratings.filter((rating) => rating >= 4).length,
        negativeReviews: ratings.filter((rating) => rating <= 3).length,
        loyaltyCustomers: loyaltyCustomers ?? 0,
        analyticsEvents: analyticsEvents ?? 0,
      });
    } catch (error) {
      console.error('Erreur statistiques globales:', error);
      setGlobalStats({
        reviews: 0,
        averageRating: 0,
        positiveReviews: 0,
        negativeReviews: 0,
        loyaltyCustomers: 0,
        analyticsEvents: 0,
      });
    }
  };

  const loadBilling = async () => {
    const empty: BillingSnapshot = { available: false, plans: [], subscriptions: [], paymentsThisMonth: 0, failedPayments: 0, overdueInvoices: 0, upcomingRenewals: 0, mrr: 0 };
    try {
      const [
        { data: plans, error: plansError },
        { data: subscriptions, error: subscriptionsError },
        { count: paymentsThisMonth },
        { count: failedPayments },
        { count: overdueInvoices },
      ] = await Promise.all([
        supabase.from('subscription_plans').select('id,name,price_mad,interval,active,features').order('price_mad'),
        supabase.from('subscriptions').select('id,establishment_id,plan_id,status,started_at,current_period_end,trial_days,subscription_plans(id,name,price_mad,interval,active)'),
        supabase.from('payments').select('id', { count: 'exact', head: true }).gte('paid_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()).eq('status', 'paid'),
        supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
        supabase.from('invoices').select('id', { count: 'exact', head: true }).eq('status', 'overdue'),
      ]);
      if (plansError || subscriptionsError) {
        if (plansError) console.error('Erreur plans:', plansError);
        if (subscriptionsError) console.error('Erreur abonnements:', subscriptionsError);
        setBilling(empty);
        return;
      }
      const normalizedSubscriptions: BillingSubscription[] = (subscriptions ?? []).map((subscription) => {
        const relation = subscription.subscription_plans;
        const plan = Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
        return { ...subscription, plan: plan as BillingPlan | null };
      });
      const mrr = normalizedSubscriptions
        .filter((subscription) => subscription.status === 'active')
        .reduce((sum, subscription) => {
          const price = Number(subscription.plan?.price_mad ?? 0);
          const interval = subscription.plan?.interval === 'year' ? 'year' : 'month';
          return sum + (interval === 'year' ? price / 12 : price);
        }, 0);
      const now = Date.now();
      const in30Days = now + 30 * 24 * 60 * 60 * 1000;
      const upcomingRenewals = normalizedSubscriptions.filter((subscription) => {
        if (!subscription.current_period_end || subscription.status !== 'active') return false;
        const time = new Date(subscription.current_period_end).getTime();
        return time >= now && time <= in30Days;
      }).length;
      setBilling({ available: true, plans: (plans ?? []) as BillingPlan[], subscriptions: normalizedSubscriptions, paymentsThisMonth: paymentsThisMonth ?? 0, failedPayments: failedPayments ?? 0, overdueInvoices: overdueInvoices ?? 0, upcomingRenewals, mrr });
    } catch (error) {
      console.error('Erreur facturation:', error);
      setBilling(empty);
    }
  };

  useEffect(() => {
    loadEstablishments();
    loadStaff();
    loadAIBusinessTypes();
    loadGlobalStats();
    loadBilling();
  }, []);

  const reloadAll = async () => {
    await Promise.all([
      loadEstablishments(),
      reloadEstablishmentList(),
      loadStaff(),
      loadAIBusinessTypes(),
      loadGlobalStats(),
      loadBilling(),
    ]);
  };

  const logout = async () => {
    await signOut();
    navigate('/login');
  };

  const responsibleMembers = useMemo(
    () => staff.filter((member) => member.role === 'MANAGER'),
    [staff]
  );

  const menuItems: {
    id: AdminSection;
    label: string;
    icon: typeof Building2;
  }[] = [
    {
      id: 'overview',
      label: 'Vue d’ensemble',
      icon: BarChart3,
    },
    {
      id: 'establishments',
      label: 'Établissements',
      icon: Building2,
    },
    {
      id: 'responsibles',
      label: 'Responsables',
      icon: UserRound,
    },
    {
      id: 'analysis',
      label: 'Analyse des avis',
      icon: Brain,
    },
    {
      id: 'analytics',
      label: 'Pilotage Analytics',
      icon: TrendingUp,
    },
    {
      id: 'ai',
      label: 'Paramètres automatisation',
      icon: Brain,
    },
    {
      id: 'reports',
      label: 'Rapports PDF',
      icon: Printer,
    },
    {
      id: 'billing',
      label: 'Abonnements & facturation',
      icon: CreditCard,
    },
    {
      id: 'loyalty',
      label: '💎 Fidélité',
      icon: Gem,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      icon: MessageCircle,
    },
    {
      id: 'system',
      label: 'Supervision technique',
      icon: Activity,
    },
  ];

  const currentLabel =
    menuItems.find((item) => item.id === section)?.label ??
    'Vue d’ensemble';

  return (
    <div className="admin-depth-shell min-h-dvh bg-[#F4EBDD] text-[#2B1A12] selection:bg-[#E6D9C4]/30 max-lg:flex max-lg:h-dvh max-lg:flex-col max-lg:overflow-hidden">
      <header className="admin-depth-topbar sticky top-0 z-50 shrink-0 border-b border-[#E6D9C4] bg-[#F4EBDD]/95 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur-2xl sm:px-5 lg:py-3">
        <div className="mx-auto flex max-w-[1700px] items-center gap-3">
          <button type="button" onClick={() => navigate('/admin')} className="flex shrink-0 items-center gap-3 text-left" aria-label="KELYANI">
            <KelyaniMark size={72} />
            <div className="hidden sm:block leading-none">
              <p className="font-display text-xl font-semibold tracking-[.08em] text-[#4A2C1D]">KELYANI</p>
              <p className="mt-1 text-[7px] font-semibold uppercase tracking-[.22em] text-[#4A2C1D]/70">CUSTOMER INTELLIGENCE</p>
            </div>
          </button>

          <div className="relative mx-auto hidden min-w-0 flex-1 max-w-2xl md:block">
            <label className="relative block">
              <Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#4A2C1D]" />
              <input type="search" value={searchQuery} onFocus={() => setSearchOpen(true)} onChange={event => { setSearchQuery(event.target.value); setSearchOpen(true); }} placeholder="Rechercher un établissement, client, avis..." aria-label="Rechercher dans KELYANI" className="h-11 w-full rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] pl-11 pr-4 text-sm text-[#2B1A12] outline-none placeholder:text-[#2B1A12]/60 focus:border-[#4A2C1D]/60 focus:ring-1 focus:ring-[#4A2C1D]/20" />
            </label>
            {searchOpen && searchQuery.trim().length >= 2 && <div className="absolute left-0 right-0 top-13 z-[70] overflow-hidden rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-[0_24px_70px_rgba(74,44,29,0.193)]">{searchResults.length ? searchResults.map(result => <button key={`${result.type}-${result.id}`} type="button" onClick={() => selectSearchResult(result)} className="flex w-full items-start gap-3 border-b border-[#E6D9C4] px-4 py-3 text-left last:border-0 hover:bg-[#FBF7F0]"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#E6D9C4]/10 text-[#4A2C1D]">{result.type === 'customer' ? '◉' : result.type === 'review' ? '★' : <Building2 size={15} />}</span><span className="min-w-0"><span className="block truncate text-xs font-semibold text-[#2B1A12]">{result.title}</span><span className="mt-0.5 block truncate text-[10px] text-[#2B1A12]/65">{result.subtitle}</span></span></button>) : <p className="px-4 py-5 text-center text-xs text-[#2B1A12]/60">{searchLoading ? searchLabels.searching : searchLabels.empty}</p>}</div>}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-[#E6D9C4] bg-[#FBF7F0] px-3 py-2 text-[10px] font-semibold text-[#2B1A12]/85 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E6D9C4]" />
              Connecté
            </div>
            <label className="flex items-center rounded-full border border-[#E6D9C4] bg-[#FBF7F0] px-2.5 py-2 text-[10px] font-semibold text-[#2B1A12]/85 lg:px-3">
              <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Language" className="bg-transparent text-[#7A6556] outline-none">
                <option className="bg-[#FBF7F0]" value="fr">FR</option>
                <option className="bg-[#FBF7F0]" value="en">EN</option>
                <option className="bg-[#FBF7F0]" value="ar">AR</option>
              </select>
            </label>
            <NotificationBell
              notifications={adminNotifications.notifications}
              unreadCount={adminNotifications.unread.length}
              loading={adminNotifications.loading}
              onMarkRead={adminNotifications.markRead}
              onRefresh={() => void adminNotifications.refresh()}
              language={language}
            />
            <button type="button" onClick={reloadAll} className="hidden h-10 items-center gap-2 rounded-full border border-[#E6D9C4] bg-[#FBF7F0] px-3 text-[10px] font-semibold text-[#2B1A12]/85 transition hover:border-[#4A2C1D]/50 hover:text-[#4A2C1D] lg:flex">
              <RefreshCw size={13} />
              Actualiser
            </button>
            <button type="button" onClick={logout} className="grid h-10 w-10 place-items-center rounded-full border border-[#E6D9C4] bg-[#FBF7F0] text-[#2B1A12]/85 transition hover:border-[#4A2C1D]/50 hover:text-[#4A2C1D]" aria-label="Déconnexion">
              <LogOut size={15} />
            </button>
          </div>
        </div>

        <div className="relative mx-auto mt-3 md:hidden">
          <label className="relative block">
            <Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#4A2C1D]" />
            <input type="search" value={searchQuery} onFocus={() => setSearchOpen(true)} onChange={event => { setSearchQuery(event.target.value); setSearchOpen(true); }} placeholder="Rechercher..." aria-label="Rechercher" className="h-10 w-full rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] pl-11 pr-4 text-xs text-[#2B1A12] outline-none placeholder:text-[#2B1A12]/60 focus:border-[#4A2C1D]/60" />
          </label>
          {searchOpen && searchQuery.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-12 z-[70] overflow-hidden rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-[0_24px_70px_rgba(74,44,29,0.193)]">
              {searchResults.length ? searchResults.map(result => (
                <button key={`${result.type}-mobile-${result.id}`} type="button" onClick={() => selectSearchResult(result)} className="flex w-full items-start gap-3 border-b border-[#E6D9C4] px-4 py-3 text-left last:border-0">
                  <span className="min-w-0"><span className="block truncate text-xs font-semibold text-[#2B1A12]">{result.title}</span><span className="mt-0.5 block truncate text-[10px] text-[#2B1A12]/65">{result.subtitle}</span></span>
                </button>
              )) : <p className="px-4 py-5 text-center text-xs text-[#2B1A12]/60">{searchLoading ? searchLabels.searching : searchLabels.empty}</p>}
            </div>
          )}
        </div>
      </header>

        <main className="admin-depth-main kelyani-workspace kelyani-app-scroll mx-auto w-full max-w-[1700px] px-3 pb-28 pt-3 max-lg:min-h-0 max-lg:flex-1 max-lg:overflow-y-auto sm:px-5 md:px-8 md:pt-6 lg:px-10 lg:pt-8">

          {section === 'overview' && (
            <Overview
              establishments={establishments}
              staff={staff}
              loading={loading}
              onNavigate={setSection}
              billing={billing}
              globalStats={globalStats}
            />
          )}

          {section === 'establishments' && (() => {
            const workspaceEstablishment = selectedEstablishmentId
              ? establishments.find((item) => item.id === selectedEstablishmentId) ?? null
              : null;

            if (workspaceEstablishment) {
              return (
                <EstablishmentWorkspace
                  establishment={workspaceEstablishment}
                  businessTypes={aiBusinessTypes}
                  onBack={() => { setSelectedEstablishmentId(null); navigate('/admin/establishments'); }}
                  onReload={loadEstablishments}
                />
              );
            }

            return (
              <>
                <EstablishmentsSection
                  establishments={establishmentList}
                  loading={establishmentListLoading}
                  error={establishmentListError}
                  onAdd={() => setShowCreateEstablishmentForm(true)}
                  onOpen={(establishment) => { setSelectedEstablishmentId(establishment.id); navigate(`/admin/establishments/${establishment.id}/profile`); }}
                />
                {showCreateEstablishmentForm && (
                  <CreateEstablishmentForm
                    close={() => setShowCreateEstablishmentForm(false)}
                    reload={async () => {
                      await Promise.all([reloadEstablishmentList(), loadEstablishments()]);
                    }}
                    businessTypes={aiBusinessTypes}
                  />
                )}
              </>
            );
          })()}

          {section === 'responsibles' && (
            <ResponsiblesSection
              establishments={establishments}
              staff={responsibleMembers}
              loading={staffLoading}
              reload={loadStaff}
            />
          )}

          {section === 'reviews' && (
            <ReviewsSection establishments={establishments} />
          )}

          {section === 'analysis' && (
            <ReviewAnalysisSection establishments={establishments} />
          )}

          {section === 'analytics' && (
            <AdminAnalyticsSection establishments={establishments} />
          )}

          {section === 'ai' && (
            <section className="space-y-6">
              <header className="rounded-3xl border border-[#4A2C1D]/20 bg-gradient-to-br from-[#FBF7F0] via-[#F4EBDD] to-[#FBF7F0] p-5 sm:p-7">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#4A2C1D]/70">Administration centrale</p>
                    <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Paramètres automatisation</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#2B1A12]/70">Centralisez les avis, les réglages IA et toutes les automatisations dans un tableau de bord unique.</p>
                  </div>
                  <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#4A2C1D]/25 bg-[#E6D9C4]/5 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#4A2C1D]"><Sparkles size={13} /> Centre IA</span>
                </div>
              </header>

              {aiWorkspaceTab === 'home' ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <button type="button" onClick={() => setAIWorkspaceTab('engine')} className="group min-h-[190px] rounded-3xl border border-[#4A2C1D]/35 bg-gradient-to-br from-[#FBF7F0] via-[#FBF7F0] to-[#F4EBDD] p-6 text-left shadow-[0_12px_35px_rgba(74,44,29,0.098)] transition duration-200 hover:-translate-y-1 hover:border-[#4A2C1D]/75 hover:shadow-[0_20px_45px_rgba(138,82,38,0.12)] [transform:perspective(1000px)_rotateX(2deg)]">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#4A2C1D]/30 bg-[#E6D9C4]/10 text-[#4A2C1D]"><Brain size={22} /></span>
                    <span className="mt-5 block text-lg font-semibold text-[#4A2C1D]">Moteur IA global</span>
                    <span className="mt-2 block text-sm leading-6 text-[#2B1A12]/70">Fournisseur, modèle, clé API, température et limites de génération.</span>
                    <span className="mt-5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">Ouvrir les paramètres →</span>
                  </button>
                  <button type="button" onClick={() => setAIWorkspaceTab('prompts')} className="group min-h-[190px] rounded-3xl border border-[#E6D9C4] bg-gradient-to-br from-[#FBF7F0] via-[#FBF7F0] to-[#F4EBDD] p-6 text-left shadow-[0_12px_35px_rgba(74,44,29,0.098)] transition duration-200 hover:-translate-y-1 hover:border-[#4A2C1D]/60 hover:shadow-[0_20px_45px_rgba(138,82,38,0.1)] [transform:perspective(1000px)_rotateX(2deg)]">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#2B1A12]/10 bg-[#2B1A12]/5 text-[#4A2C1D]"><FileText size={22} /></span>
                    <span className="mt-5 block text-lg font-semibold text-[#2B1A12]">Prompts & fonctionnalités</span>
                    <span className="mt-2 block text-sm leading-6 text-[#2B1A12]/70">Instructions métier et comportements des fonctionnalités IA.</span>
                    <span className="mt-5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">Ouvrir les paramètres →</span>
                  </button>
                  <button type="button" onClick={() => setAIWorkspaceTab('google')} className="group min-h-[190px] rounded-3xl border border-[#4A2C1D]/35 bg-gradient-to-br from-[#FBF7F0] via-[#FBF7F0] to-[#F4EBDD] p-6 text-left shadow-[0_12px_35px_rgba(74,44,29,0.098)] transition duration-200 hover:-translate-y-1 hover:border-[#4A2C1D]/75 hover:shadow-[0_20px_45px_rgba(138,82,38,0.12)] [transform:perspective(1000px)_rotateX(2deg)]">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#4A2C1D]/30 bg-[#E6D9C4]/10 text-[#4A2C1D]"><MessageSquare size={22} /></span>
                    <span className="mt-5 block text-lg font-semibold text-[#4A2C1D]">Avis Google & automatisations</span>
                    <span className="mt-2 block text-sm leading-6 text-[#2B1A12]/70">Un seul espace pour connecter Google, gérer les avis, configurer les réponses IA, les langues, les liens et la fréquence de synchronisation.</span>
                    <span className="mt-5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">Ouvrir l’espace centralisé →</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <button type="button" onClick={() => setAIWorkspaceTab('home')} className="inline-flex items-center gap-2 rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#4A2C1D] transition hover:border-[#4A2C1D]/60"><span aria-hidden="true">←</span> Toutes les options</button>
                  {aiWorkspaceTab === 'engine' && <AIConfigurationSection view="engine" businessTypes={aiBusinessTypes} reload={loadAIBusinessTypes} />}
                  {aiWorkspaceTab === 'prompts' && <AIConfigurationSection view="prompts" businessTypes={aiBusinessTypes} reload={loadAIBusinessTypes} />}
                  {aiWorkspaceTab === 'menus' && (
                    <section className="space-y-5 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 sm:p-7">
                      <div><h3 className="font-display text-2xl text-[#4A2C1D]">IA pour les menus</h3><p className="mt-2 text-sm text-[#2B1A12]/70">Sélectionnez un établissement pour ouvrir son studio de menus existant.</p></div>
                      {establishments.length ? (
                        <div className="space-y-4">
                          <label className="block max-w-xl text-xs font-semibold text-[#4A2C1D]">Établissement
                            <select value={selectedMenuEstablishmentId} onChange={event => setSelectedMenuEstablishmentId(event.target.value)} className="mt-2 w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]">
                              <option value="">Choisir un établissement</option>
                              {establishments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                            </select>
                          </label>
                          {selectedMenuEstablishmentId && <MenuStudio key={selectedMenuEstablishmentId} establishmentId={selectedMenuEstablishmentId} />}
                        </div>
                      ) : <p className="text-sm text-[#2B1A12]/70">Créez d’abord un établissement pour configurer son menu.</p>}
                    </section>
                  )}
                  {aiWorkspaceTab === 'google' && (
                    <div>
                      <div className="mb-5">
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/60">Avis et automatisation</p>
                        <h3 className="font-display text-2xl text-[#4A2C1D] md:text-3xl">Avis & Google Business</h3>
                        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#2B1A12]/70">Choisissez une tuile pour afficher uniquement les réglages de cette fonctionnalité.</p>
                      </div>
                      <GoogleBusinessAdminSection establishments={establishments} businessTypes={aiBusinessTypes} onEstablishmentCreated={async () => { await Promise.all([loadEstablishments(), reloadEstablishmentList()]); }} legacyReviews={<ReviewsSection establishments={establishments} />} />
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {section === 'reports' && (
            <PDFReportsSection establishments={establishments} />
          )}

          {section === 'billing' && (
            <BillingSection establishments={establishments} billing={billing} reload={loadBilling} />
          )}

          {section === 'loyalty' && (
            <section className="space-y-5">
              <GoogleWalletStagingPanel />
              {establishments.length > 0 ? (
                <>
                  <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-4 shadow-sm">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                      <label className="block max-w-md text-xs font-semibold text-[#4A2C1D]">
                        Établissement
                        <select
                          value={selectedEstablishmentId ?? ''}
                          onChange={(event) => setSelectedEstablishmentId(event.target.value || null)}
                          className="mt-2 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal text-[#2B1A12] outline-none focus:border-[#E6D9C4]"
                        >
                          {establishments.map((establishment) => (
                            <option key={establishment.id} value={establishment.id}>
                              {establishment.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E6D9C4]/10 bg-[#F4EBDD] p-1">
                        <button
                          type="button"
                          onClick={() => setLoyaltyTab('program')}
                          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${loyaltyTab === 'program' ? 'bg-[#E6D9C4] text-[#2B1A12]' : 'text-[#2B1A12]/70 hover:text-[#4A2C1D]'}`}
                        >
                          <Gem size={14} /> Programme
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoyaltyTab('notifications')}
                          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${loyaltyTab === 'notifications' ? 'bg-[#E6D9C4] text-[#2B1A12]' : 'text-[#2B1A12]/70 hover:text-[#4A2C1D]'}`}
                        >
                          <Bell size={14} /> Notifications
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoyaltyTab('raffles')}
                          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${loyaltyTab === 'raffles' ? 'bg-[#E6D9C4] text-[#2B1A12]' : 'text-[#2B1A12]/70 hover:text-[#4A2C1D]'}`}
                        >
                          <Ticket size={14} /> Tombola
                        </button>
                      </div>
                    </div>
                  </div>

                  {selectedEstablishmentId && loyaltyTab === 'program' && (
                    <LoyaltyStudio establishmentId={selectedEstablishmentId} />
                  )}

                  {selectedEstablishmentId && loyaltyTab === 'notifications' && (
                    <LoyaltyNotificationsPanel establishmentId={selectedEstablishmentId} />
                  )}

                  {selectedEstablishmentId && loyaltyTab === 'raffles' && (
                    <LoyaltyRaffleStudio establishmentId={selectedEstablishmentId} />
                  )}
                </>
              ) : (
                <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-10 text-center shadow-sm">
                  <Gem className="mx-auto text-[#4A2C1D]" size={28} />
                  <h2 className="mt-3 font-display text-2xl text-[#4A2C1D]">Fidélité</h2>
                  <p className="mt-2 text-sm text-[#2B1A12]/70">Créez d’abord un établissement pour configurer son programme de fidélité.</p>
                </div>
              )}
            </section>
          )}

          {section === 'whatsapp' && (
            <section className="space-y-5">
              <header className="rounded-3xl border border-[#D8C7AE]/30 bg-[#FBF7F0] p-6">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#8A5226]">Centre de communication</p>
                <h2 className="mt-2 text-2xl font-semibold text-[#2B1A12]">WhatsApp Business</h2>
                <p className="mt-2 max-w-2xl text-sm text-[#2B1A12]/70">Connecte WhatsApp Business à KELYANI, puis accède à la boîte de réception pour gérer les conversations.</p>
              </header>
              <div className="grid gap-4 md:grid-cols-2">
                <button type="button" onClick={() => navigate('/admin/whatsapp/connect')} className="rounded-3xl border border-[#D8C7AE]/30 bg-[#FBF7F0] p-6 text-left transition hover:border-[#8A5226]/60">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8C7AE]/30 text-[#8A5226]"><MessageCircle size={20} /></span>
                  <h3 className="mt-4 text-lg font-semibold text-[#2B1A12]">Connexion & réglages</h3>
                  <p className="mt-2 text-sm text-[#2B1A12]/70">Connecter un compte WhatsApp Business et consulter son état.</p>
                </button>
                <button type="button" onClick={() => navigate('/admin/whatsapp/inbox')} className="rounded-3xl border border-[#D8C7AE]/30 bg-[#FBF7F0] p-6 text-left transition hover:border-[#8A5226]/60">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8C7AE]/30 text-[#8A5226]"><MessageSquare size={20} /></span>
                  <h3 className="mt-4 text-lg font-semibold text-[#2B1A12]">Boîte de réception</h3>
                  <p className="mt-2 text-sm text-[#2B1A12]/70">Voir les conversations et répondre aux messages.</p>
                </button>
              </div>
            </section>
          )}

          {section === 'system' && (
            <SystemSection billing={billing} globalStats={globalStats} establishments={establishments} />
          )}
        </main>
      
      <nav aria-label="Navigation administration" className="admin-depth-nav fixed inset-x-0 bottom-0 z-[60] border-t border-[#E6D9C4] bg-[#F4EBDD]/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-[900px] items-center justify-start gap-1 overflow-x-auto scrollbar-none">
          {menuItems.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  navigate(pathForSection(id));
                  if (id === 'loyalty' && !selectedEstablishmentId && establishments[0]) setSelectedEstablishmentId(establishments[0].id);
                }}
                aria-label={label}
                data-active={active} className={`kelyani-nav-link group flex min-w-[68px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 transition-all ${
                  active
                    ? 'bg-[#FBF7F0] text-[#4A2C1D] shadow-[0_0_24px_rgba(138,82,38,0.1)]'
                    : 'text-[#2B1A12]/65 hover:bg-[#FBF7F0] hover:text-[#7A6556]'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2 : 1.7} />
                <span className="max-w-[76px] truncate text-[8px] font-semibold tracking-[.02em]">{label.replace('💎 ', '')}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/* =========================================================
   OVERVIEW
========================================================= */

function Overview({
  establishments,
  staff,
  loading,
  onNavigate,
  billing,
  globalStats,
}: {
  establishments: Establishment[];
  staff: StaffMember[];
  loading: boolean;
  onNavigate: (section: AdminSection) => void;
  billing: BillingSnapshot;
  globalStats: GlobalStats;
}) {
  const [selectedEstablishment, setSelectedEstablishment] = useState('all');
  const [detail, setDetail] = useState({
    reviews: 0,
    averageRating: 0,
    loyaltyCustomers: 0,
    analyticsEvents: 0,
    loyaltyRevenue: 0,
  });
  const [detailLoading, setDetailLoading] = useState(false);
  const requestCounter = useRef(0);
  const {
    activities,
    loading: activityLoading,
    error: activityError,
    reload: reloadRecentActivity,
  } = useRecentActivity();

  const {
    customers: recentLoyaltyCustomers,
    loading: loyaltyCustomersLoading,
    error: loyaltyCustomersError,
    reload: reloadRecentLoyaltyCustomers,
  } = useRecentLoyaltyCustomers(10);

  useEffect(() => {
    console.log('[RecentLoyaltyCustomers] Admin bridge:', {
      customers: recentLoyaltyCustomers,
      loading: loyaltyCustomersLoading,
      error: loyaltyCustomersError,
      count: recentLoyaltyCustomers.length,
    });
  }, [
    recentLoyaltyCustomers,
    loyaltyCustomersLoading,
    loyaltyCustomersError,
  ]);

  const {
    data: overviewStats,
    status: overviewStatsStatus,
  } = useAdminOverviewStats(30);

  useEffect(() => {
    console.log('[OverviewEvolution] HOOK DATA:', {
      status: overviewStatsStatus,
      reviewsPoints: overviewStats?.reviewsEvolution?.length,
      scansPoints: overviewStats?.scansEvolution?.length,
      scansTotal: overviewStats?.scansEvolution?.reduce(
        (sum, point) => sum + point.count,
        0,
      ),
    });
  }, [overviewStatsStatus, overviewStats]);

  const {
    performances: establishmentPerformances,
    loading: establishmentPerformanceLoading,
    error: establishmentPerformanceError,
    reload: reloadEstablishmentPerformance,
  } = useEstablishmentPerformance();

  useEffect(() => {
    console.log(
      '[EstablishmentPerformance] Admin bridge:',
      {
        status: establishmentPerformanceLoading
          ? 'loading'
          : establishmentPerformanceError
            ? 'error'
            : 'success',
        performances: establishmentPerformances,
        count: establishmentPerformances.length,
      },
    );
  }, [
    establishmentPerformances,
    establishmentPerformanceLoading,
    establishmentPerformanceError,
  ]);

  console.log(
    '[KPI PROOF] Overview render:',
    'establishments=',
    establishments.length,
    'reviews=',
    globalStats.reviews,
    'loyaltyCustomers=',
    globalStats.loyaltyCustomers,
    'averageRating=',
    globalStats.averageRating,
    'detailReviews=',
    detail.reviews,
    'detailLoyaltyCustomers=',
    detail.loyaltyCustomers,
    'detailLoading=',
    detailLoading
  );
  console.log('[RecentActivity] Overview received:', { activities, activityLoading, activityError });

  useEffect(() => {
    const reqId = ++requestCounter.current;
    console.log('[EFFECT START]', reqId, selectedEstablishment);

    let mounted = true;

    const load = async () => {
      setDetailLoading(true);

      if (selectedEstablishment === 'all') {
        try {
          const { data: transactionRows, error: transactionError } = await supabase
            .from('loyalty_transactions')
            .select('amount')
            .eq('type', 'EARN');
          if (transactionError) throw transactionError;
          const loyaltyRevenue = (transactionRows ?? []).reduce(
            (sum, row) => sum + Number(row.amount ?? 0),
            0,
          );
          if (mounted) {
            setDetail({
              reviews: globalStats.reviews,
              averageRating: globalStats.averageRating,
              loyaltyCustomers: globalStats.loyaltyCustomers,
              analyticsEvents: globalStats.analyticsEvents,
              loyaltyRevenue,
            });
          }
        } catch (error) {
          console.error('Erreur CA fidélité global:', error);
          if (mounted) setDetail(current => ({ ...current, loyaltyRevenue: 0 }));
        } finally {
          if (mounted) setDetailLoading(false);
        }
        return;
      }

      try {
        const [
          { data: reviewRows, error: reviewsError },
          { count: loyaltyCustomers, error: loyaltyError },
          { count: analyticsEvents, error: analyticsError },
          { data: transactionRows, error: transactionError },
        ] = await Promise.all([
          supabase.from('reviews').select('rating').eq('establishment_id', selectedEstablishment),
          supabase.from('loyalty_customers').select('id', { count: 'exact', head: true }).eq('establishment_id', selectedEstablishment),
          supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('establishment_id', selectedEstablishment),
          supabase.from('loyalty_transactions').select('amount').eq('establishment_id', selectedEstablishment).eq('type', 'EARN'),
        ]);

        if (reviewsError || loyaltyError || analyticsError || transactionError) {
          throw reviewsError ?? loyaltyError ?? analyticsError ?? transactionError;
        }

        if (!mounted) return;

        const ratings = (reviewRows ?? [])
          .map((row) => Number(row.rating))
          .filter((rating) => Number.isFinite(rating));

        console.log('[SET DETAIL]', reqId, {
          reviews: ratings.length,
          loyaltyCustomers: loyaltyCustomers ?? 0,
          analyticsEvents: analyticsEvents ?? 0,
        });
        setDetail({
          reviews: ratings.length,
          averageRating: ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : 0,
          loyaltyCustomers: loyaltyCustomers ?? 0,
          analyticsEvents: analyticsEvents ?? 0,
          loyaltyRevenue: (transactionRows ?? []).reduce(
            (sum, row) => sum + Number(row.amount ?? 0),
            0,
          ),
        });
      } catch (error) {
        console.error('Erreur statistiques établissement Admin:', error);
        if (mounted) {
          setDetail({
            reviews: 0,
            averageRating: 0,
            loyaltyCustomers: 0,
            analyticsEvents: 0,
            loyaltyRevenue: 0,
          });
        }
      } finally {
        if (mounted) setDetailLoading(false);
      }
    };

    void load();
    return () => {
      mounted = false;
      console.log('[CLEANUP]', reqId);
    };
  }, [selectedEstablishment, globalStats]);

  const responsibles = staff.filter((member) => member.role === 'MANAGER');
  const activeSubscriptions = billing.subscriptions.filter((item) => item.status === 'active').length;

  const selectedName = selectedEstablishment === 'all'
    ? 'Tous les établissements'
    : establishments.find((item) => item.id === selectedEstablishment)?.name ?? 'Établissement';

  return (
    <div className="space-y-6 pb-8 text-[#2B1A12]">
      <section className="relative isolate overflow-hidden rounded-[28px] border border-[#4A2C1D]/20 bg-[radial-gradient(ellipse_at_top_right,rgba(138,82,38,0.15),transparent_42%),linear-gradient(135deg,#FBF7F0_0%,#F4EBDD_66%,#FBF7F0_100%)] p-5 shadow-[0_24px_80px_rgba(74,44,29,0.087)] sm:rounded-[32px] sm:p-7 lg:p-8"><div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-[#4A2C1D]/15" /><div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#4A2C1D]/45">Vue globale</p>
          <h2 className="text-3xl font-semibold tracking-tight text-[#2B1A12] md:text-[38px]">
            Bonjour, Administrateur 👋
          </h2>
          <p className="mt-2 text-sm text-[#2B1A12]/70">
            Voici un aperçu de la performance de votre plateforme aujourd’hui.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={selectedEstablishment}
            onChange={(event) => setSelectedEstablishment(event.target.value)}
            className="w-full rounded-xl border border-[#2B1A12]/10 bg-[#F4EBDD] px-4 py-3 text-xs font-semibold text-[#2B1A12] shadow-sm outline-none focus:border-[#4A2C1D]/50 sm:w-auto"
          >
            <option value="all">Tous les établissements</option>
            {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
      </div></section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-6">
        <AdminMetric icon={Building2} label="Établissements" value={establishments.length} detail="sur la plateforme" />
        <AdminMetric icon={UserRound} label="Responsables" value={responsibles.length} detail="comptes actifs" />
        <AdminMetric icon={UsersRound} label="Clients fidélisés" value={detailLoading ? '—' : detail.loyaltyCustomers.toLocaleString('fr-FR')} detail="membres enregistrés" />
        <AdminMetric icon={Star} label="Note moyenne" value={detailLoading ? '—' : detail.averageRating.toFixed(1)} detail={detail.reviews ? `sur ${detail.reviews.toLocaleString('fr-FR')} avis` : 'sur 0 avis'} />
        <AdminMetric icon={MessageSquare} label="Avis reçus" value={detailLoading ? '—' : detail.reviews.toLocaleString('fr-FR')} detail={selectedName} />
        <AdminMetric icon={WalletCards} label="MRR" value={billing.available ? `${billing.mrr.toLocaleString('fr-FR')} DH` : '—'} detail={`${activeSubscriptions} abonnements actifs`} />
      </div>

      <section aria-label="Indicateurs complémentaires" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <AdminMetric icon={TrendingUp} label="Avis positifs" value={globalStats.positiveReviews.toLocaleString('fr-FR')} detail="notes de 4 et 5 étoiles" />
        <AdminMetric icon={AlertTriangle} label="Avis négatifs" value={globalStats.negativeReviews.toLocaleString('fr-FR')} detail="à surveiller" />
        <AdminMetric icon={Activity} label="Événements" value={globalStats.analyticsEvents.toLocaleString('fr-FR')} detail="activité enregistrée" />
        <AdminMetric icon={CreditCard} label="Paiements ce mois" value={billing.available ? billing.paymentsThisMonth.toLocaleString('fr-FR') : '—'} detail="transactions payées" />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <EvolutionCharts
          reviewsData={overviewStats?.reviewsEvolution ?? []}
          scansData={overviewStats?.scansEvolution ?? []}
          loading={overviewStatsStatus === 'loading'}
        />
        <section className="overflow-hidden rounded-[24px] border border-[#2B1A12]/[0.07] bg-[radial-gradient(ellipse_at_top,rgba(138,82,38,0.09),transparent_48%),linear-gradient(145deg,#FBF7F0,#F4EBDD)] p-5 shadow-[0_18px_48px_rgba(74,44,29,0.07)] sm:rounded-[28px] sm:p-6">
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#4A2C1D]">Réputation globale</p>
          <h3 className="mt-1 text-lg font-semibold text-[#2B1A12]">Qualité des avis</h3>
          <p className="mt-1 text-xs leading-5 text-[#2B1A12]/65">Répartition des avis positifs et des avis à surveiller sur la plateforme.</p>
          <div className="relative mx-auto mt-3 h-52 w-full max-w-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={[{ name: 'Avis positifs', value: globalStats.positiveReviews }, { name: 'Avis à surveiller', value: globalStats.negativeReviews }]} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius="67%" outerRadius="88%" paddingAngle={globalStats.positiveReviews + globalStats.negativeReviews > 0 ? 4 : 0} stroke="none" startAngle={90} endAngle={-270}>
                  <Cell fill="#4A2C1D" /><Cell fill="#7A6556" />
                </Pie>
                <ChartTooltip contentStyle={{ background: '#FBF7F0', border: '1px solid #4A2C1D', borderRadius: 12, color: '#2B1A12', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-4xl font-semibold text-[#2B1A12]">{globalStats.positiveReviews + globalStats.negativeReviews ? Math.round((globalStats.positiveReviews / (globalStats.positiveReviews + globalStats.negativeReviews)) * 100) : 0}%</span>
              <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#2B1A12]/65">positifs</span>
            </div>
          </div>
          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between rounded-xl border border-[#2B1A12]/[0.06] bg-[#2B1A12]/[0.02] px-3 py-3"><span className="flex items-center gap-2 text-xs text-[#2B1A12]/80"><span className="h-2.5 w-2.5 rounded-full bg-[#E6D9C4]" />Avis positifs</span><strong className="text-sm text-[#2B1A12]">{globalStats.positiveReviews.toLocaleString('fr-FR')}</strong></div>
            <div className="flex items-center justify-between rounded-xl border border-[#2B1A12]/[0.06] bg-[#2B1A12]/[0.02] px-3 py-3"><span className="flex items-center gap-2 text-xs text-[#2B1A12]/80"><span className="h-2.5 w-2.5 rounded-full bg-[#E6D9C4]" />À surveiller</span><strong className="text-sm text-[#2B1A12]">{globalStats.negativeReviews.toLocaleString('fr-FR')}</strong></div>
          </div>
        </section>
      </div>

      <EstablishmentPerformanceTable
        performanceData={establishmentPerformances}
        loading={establishmentPerformanceLoading}
        error={establishmentPerformanceError}
        onRetry={reloadEstablishmentPerformance}
      />

    </div>
  );
}

function AdminMetric({ icon: Icon, label, value, detail }: { icon: typeof Star; label: string; value: string | number; detail: string }) {
  console.log('[KPI PROOF] AdminMetric render:', {
    label,
    value,
    detail,
  });

  return (
    <div
      data-kpi-label={label}
      data-kpi-value={String(value)}
      className="group relative overflow-hidden rounded-2xl border border-[#2B1A12]/[0.07] bg-[linear-gradient(145deg,#FBF7F0,#F4EBDD)] p-4 shadow-[0_14px_36px_rgba(74,44,29,0.063)] transition duration-200 hover:-translate-y-0.5 hover:border-[#4A2C1D]/25 sm:rounded-[22px] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#4A2C1D]/15 bg-[#E6D9C4]/[0.08] text-[#4A2C1D]"><Icon size={18} /></div>
      </div>
      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#2B1A12]/70">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-[#2B1A12] sm:text-[28px]">{value}</p>
      <p className="mt-2 text-[10px] leading-4 text-[#2B1A12]/65">{detail}</p>
    </div>
  );
}

function QuickStat({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-[#FBF7F0] px-4 py-3">
      <span className="text-xs text-[#2B1A12]/70">{label}</span>
      <span className={`text-sm font-semibold ${alert ? 'text-[#4A2C1D]' : 'text-[#4A2C1D]'}`}>{value}</span>
    </div>
  );
}

/* =========================================================
   ESTABLISHMENTS
========================================================= */

/* =========================================================
   ESTABLISHMENTS
========================================================= */

type WorkspaceTab = 'profile' | 'wifi' | 'menu' | 'promotions' | 'reviews' | 'google' | 'loyalty' | 'team' | 'analytics' | 'public';

type MenuCategory = { id: string; name: string; description: string | null; display_order: number; active: boolean };
type MenuItem = { id: string; category_id: string; name: string; description: string | null; price: number; image_url: string | null; display_order: number; active: boolean };
type Promotion = { id: string; name: string; description: string | null; image_url: string | null; normal_price: number | null; promo_price: number | null; start_at: string | null; end_at: string | null; active: boolean; display_order: number };

type LoyaltyReward = {
  id: string;
  name: string;
  description: string | null;
  points_required: number;
  active: boolean;
  cost_mad: number;
};

type LoyaltySettings = {
  points_per_currency: number;
  currency: string;
  enabled: boolean;
};

function EstablishmentWorkspace({
  establishment,
  businessTypes,
  onBack,
  onReload,
}: {
  establishment: Establishment;
  businessTypes: AIBusinessType[];
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const workspaceTabFromPath = (pathname: string): WorkspaceTab => {
    const parts = pathname.split('/').filter(Boolean);
    const candidate = parts[3] as WorkspaceTab | undefined;
    const validTabs: WorkspaceTab[] = ['profile', 'wifi', 'menu', 'promotions', 'reviews', 'google', 'loyalty', 'team', 'analytics', 'public'];
    return candidate && validTabs.includes(candidate) ? candidate : 'profile';
  };
  const [tab, setTab] = useState<WorkspaceTab>(() => workspaceTabFromPath(window.location.pathname));

  useEffect(() => {
    setTab(workspaceTabFromPath(location.pathname));
  }, [location.pathname]);
  const establishmentProfileEngine = useEstablishmentProfile(establishment.id);

  useEffect(() => {
    console.log('[EstablishmentProfile] STATUS:', {
      status: establishmentProfileEngine.loading ? 'loading' : establishmentProfileEngine.profile ? 'success' : 'error',
      establishmentId: establishment.id,
      profile: establishmentProfileEngine.profile,
      isDirty: establishmentProfileEngine.isDirty,
      slugStatus: establishmentProfileEngine.slugStatus,
      error: (establishmentProfileEngine.error ? friendlyError(establishmentProfileEngine.error) : null),
    });
  }, [
    establishment.id,
    establishmentProfileEngine.loading,
    establishmentProfileEngine.profile,
    establishmentProfileEngine.isDirty,
    establishmentProfileEngine.slugStatus,
    establishmentProfileEngine.error,
  ]);

  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<any>(establishment);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltySettings>({ points_per_currency: 1, currency: 'MAD', enabled: true });
  const [customersCount, setCustomersCount] = useState(0);
  const [reviews, setReviews] = useState<any[]>([]);
  const [team, setTeam] = useState<StaffMember[]>([]);
  const [eventsCount, setEventsCount] = useState(0);
  const [templates, setTemplates] = useState<any[]>([]);
  const [menuTemplate, setMenuTemplate] = useState('editorial');
  const [menuDisplayMode, setMenuDisplayMode] = useState<'digital' | 'pdf'>('digital');
  const [menuPdfUrl, setMenuPdfUrl] = useState<string | null>(null);
  const [menuAiPhotoMode, setMenuAiPhotoMode] = useState<'with_photos' | 'without_photos'>('with_photos');
  const [menuPdfUploading, setMenuPdfUploading] = useState(false);
  const [menuCategoryName, setMenuCategoryName] = useState('');
  const [menuItem, setMenuItem] = useState({ name: '', description: '', price: '', category_id: '' });
  const [menuImportOpen, setMenuImportOpen] = useState(false);
  const [menuImportFile, setMenuImportFile] = useState<File | null>(null);
  const [menuImportLoading, setMenuImportLoading] = useState(false);
  const [menuImportApplying, setMenuImportApplying] = useState(false);
  const [menuImportError, setMenuImportError] = useState('');
  const [editingMenuItemId, setEditingMenuItemId] = useState<string | null>(null);
  const [editingMenuItem, setEditingMenuItem] = useState({ name: '', description: '', price: '', category_id: '', image_url: '' });
  const [menuImageUploading, setMenuImageUploading] = useState(false);
  const [menuItemSaving, setMenuItemSaving] = useState(false);
  const [menuImportPreview, setMenuImportPreview] = useState<{
    categories: { name: string; description: string | null; items: { name: string; description: string | null; price: number }[] }[];
  } | null>(null);
  const [menuAiDesign, setMenuAiDesign] = useState<any | null>(null);
  const [menuAiDesignLoading, setMenuAiDesignLoading] = useState(false);
  const [promotion, setPromotion] = useState({ name: '', description: '', normal_price: '', promo_price: '' });
  const [reward, setReward] = useState({ name: '', description: '', points_required: '' });

  const publicLink = `${window.location.origin}/p/${establishment.slug}`;
  const [scannerLink, setScannerLink] = useState<string | null>(null);
  const [scannerQr, setScannerQr] = useState<string | null>(null);
  const businessType = businessTypes.find((x) => x.id === establishmentProfileEngine.profile?.ai_business_type_id)?.name ?? establishmentProfileEngine.profile?.business_type ?? profile.business_type ?? 'Établissement';

  const loadTab = async () => {
    if (tab === 'public') {
      const { data } = await supabase.from('establishments').select('*').eq('id', establishment.id).maybeSingle();
      if (data) setProfile(data);
    }
    if (tab === 'menu') {
      const [{ data: c }, { data: i }, { data: establishmentRow }] = await Promise.all([
        supabase.from('menu_categories').select('*').eq('establishment_id', establishment.id).order('display_order'),
        supabase.from('menu_items').select('*').eq('establishment_id', establishment.id).order('display_order'),
        supabase.from('establishments').select('menu_template_id,menu_display_mode,menu_pdf_url,menu_ai_design,menu_ai_photo_mode').eq('id', establishment.id).maybeSingle(),
      ]);
      setCategories(c ?? []);
      setMenuTemplate(establishmentRow?.menu_template_id ?? 'editorial');
      setMenuDisplayMode(establishmentRow?.menu_display_mode === 'pdf' ? 'pdf' : 'digital');
      setMenuPdfUrl(establishmentRow?.menu_pdf_url ?? null);
      setMenuAiDesign(establishmentRow?.menu_ai_design ?? null);
      setMenuAiPhotoMode(establishmentRow?.menu_ai_photo_mode === 'without_photos' ? 'without_photos' : 'with_photos');
      setItems(i ?? []);
      if (!menuItem.category_id && c?.[0]) setMenuItem((v) => ({ ...v, category_id: c[0].id }));
    }
    if (tab === 'promotions') {
      const { data } = await supabase.from('promotions').select('*').eq('establishment_id', establishment.id).order('display_order');
      setPromotions(data ?? []);
    }
    if (tab === 'loyalty') {
      try {
        const [
          { data: rewardsData, error: rewardsError },
          { data: settingsData, error: settingsError },
          { count, error: customersError },
        ] = await Promise.all([
          supabase
            .from('loyalty_rewards')
            .select('id, name, description, points_required, active, cost_mad')
            .eq('establishment_id', establishment.id)
            .order('points_required', { ascending: true }),
          supabase
            .from('loyalty_settings')
            .select('points_per_currency, currency, enabled')
            .eq('establishment_id', establishment.id)
            .maybeSingle(),
          supabase
            .from('loyalty_customers')
            .select('id', { count: 'exact', head: true })
            .eq('establishment_id', establishment.id),
        ]);

        if (rewardsError) throw rewardsError;
        if (settingsError) throw settingsError;
        if (customersError) throw customersError;

        setRewards(rewardsData ?? []);
        setLoyalty(
          settingsData ?? {
            points_per_currency: 1,
            currency: 'MAD',
            enabled: true,
          },
        );
        setCustomersCount(count ?? 0);
      } catch (error) {
        console.error('Erreur chargement fidélité:', error);
        setRewards([]);
        setLoyalty({ points_per_currency: 1, currency: 'MAD', enabled: true });
        setCustomersCount(0);
        alert(friendlyError(error, 'Erreur lors du chargement de la fidélité.'));
      }
    }
    if (tab === 'reviews') {
      const { data } = await supabase.from('reviews').select('*').eq('establishment_id', establishment.id).order('created_at', { ascending: false }).limit(100);
      setReviews(data ?? []);
    }
    if (tab === 'team') setTeam((await supabase.from('establishment_staff').select('id,establishment_id,user_id,role,active,created_at').eq('establishment_id', establishment.id).order('created_at')).data?.map((x: any) => ({ ...x, email: '—', name: 'Membre', profileRole: null })) ?? []);
    if (tab === 'analytics') {
      const { count } = await supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('establishment_id', establishment.id);
      setEventsCount(count ?? 0);
    }
    if (tab === 'public') {
      const { data } = await supabase.from('templates').select('*').order('name');
      setTemplates(data ?? []);
    }
  };

  useEffect(() => {
    loadTab();
  }, [tab, establishment.id]);

  useEffect(() => {
    let mounted = true;
    const loadScannerLink = async () => {
      const { data, error } = await supabase
        .from('establishment_scanner_links')
        .select('access_token')
        .eq('establishment_id', establishment.id)
        .maybeSingle();

      if (!mounted) return;
      if (error) {
        console.error('Erreur chargement lien scanner:', error);
        setScannerLink(null);
        setScannerQr(null);
        return;
      }

      const token = data?.access_token;
      const link = token ? window.location.origin + '/employee?scanner=' + encodeURIComponent(token) : null;
      setScannerLink(link);

      if (link) {
        try {
          const qr = await QRCode.toDataURL(link, {
            width: 320,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#FBF7F0', light: '#FFFFFF' },
          });
          if (mounted) setScannerQr(qr);
        } catch (qrError) {
          console.error('Erreur génération QR scanner:', qrError);
          if (mounted) setScannerQr(null);
        }
      } else {
        setScannerQr(null);
      }
    };

    void loadScannerLink();
    return () => {
      mounted = false;
    };
  }, [establishment.id]);

  const saveTemplates = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('establishments')
      .update({
        page_template_id: profile.page_template_id || null,
        menu_template_id: profile.menu_template_id || null,
      })
      .eq('id', establishment.id);
    setSaving(false);
    if (error) return alert(friendlyError(error));
    alert('Templates enregistrés.');
  };

  const setMenuMode = async (mode: 'digital' | 'pdf') => {
    setMenuDisplayMode(mode);
    const { error } = await supabase.from('establishments').update({ menu_display_mode: mode }).eq('id', establishment.id);
    if (error) { alert(friendlyError(error)); return; }
  };

  const uploadMenuPdf = async (file: File) => {
    if (file.type !== 'application/pdf') {
      alert('Sélectionne uniquement un fichier PDF.');
      return;
    }
    setMenuPdfUploading(true);
    try {
      const path = `${establishment.id}/menu-${Date.now()}.pdf`;
      const { error } = await supabase.storage.from('menu-pdfs').upload(path, file, {
        upsert: true,
        contentType: 'application/pdf',
        cacheControl: '31536000',
      });
      if (error) throw error;
      const { data } = supabase.storage.from('menu-pdfs').getPublicUrl(path);
      const { error: updateError } = await supabase.from('establishments').update({
        menu_pdf_url: data.publicUrl,
        menu_display_mode: 'pdf',
      }).eq('id', establishment.id);
      if (updateError) throw updateError;
      setMenuPdfUrl(data.publicUrl);
      setMenuDisplayMode('pdf');
      alert('Menu PDF importé. Il sera affiché tel quel sur la page publique.');
    } catch (error) {
      alert(friendlyError(error, 'Impossible d’importer le PDF.'));
    } finally {
      setMenuPdfUploading(false);
    }
  };

  const removeMenuPdf = async () => {
    const { error } = await supabase.from('establishments').update({ menu_pdf_url: null, menu_display_mode: 'digital' }).eq('id', establishment.id);
    if (error) return alert(friendlyError(error));
    setMenuPdfUrl(null);
    setMenuDisplayMode('digital');
  };

  const saveMenuTemplate = async (templateId: string) => {
    setMenuTemplate(templateId);
    const { error } = await supabase
      .from('establishments')
      .update({ menu_template_id: templateId })
      .eq('id', establishment.id);

    if (error) {
      alert(friendlyError(error));
      return;
    }

    await onReload();
  };

  const saveMenuAiPhotoMode = async (mode: 'with_photos' | 'without_photos') => {
    setMenuAiPhotoMode(mode);
    const { error } = await supabase
      .from('establishments')
      .update({ menu_ai_photo_mode: mode })
      .eq('id', establishment.id);

    if (error) {
      alert(friendlyError(error));
      return;
    }
  };

  const saveMenuAiStyle = async (style: 'editorial' | 'immersive' | 'minimal' | 'luxury') => {
    if (!menuAiDesign) return;
    const nextDesign = { ...menuAiDesign, style };
    setMenuAiDesign(nextDesign);
    const { error } = await supabase
      .from('establishments')
      .update({ menu_ai_design: nextDesign })
      .eq('id', establishment.id);

    if (error) {
      alert(friendlyError(error));
      return;
    }
  };

  const importMenuWithAI = async () => {
    if (!menuImportFile) {
      setMenuImportError('Sélectionne un PDF ou une photo de menu.');
      return;
    }

    setMenuImportLoading(true);
    setMenuImportError('');
    setMenuImportPreview(null);

    try {
      const formData = new FormData();
      formData.append('file', menuImportFile);
      formData.append('establishment_id', establishment.id);

      const { data, error } = await supabase.functions.invoke('import-menu', {
        body: formData,
      });

      if (error) {
        let detailedMessage = friendlyError(error, 'Erreur pendant l’analyse du menu.');

        try {
          const functionError = error as {
            context?: {
              json?: () => Promise<any>;
            };
          };

          const errorBody = await functionError.context?.json?.();

          if (errorBody?.error || errorBody?.message) {
            detailedMessage =
              errorBody.error ||
              errorBody.message ||
              detailedMessage;
          }
        } catch {
          // Supabase may return an error without a readable response body.
        }

        console.error('Erreur import menu IA:', error, detailedMessage);
        throw new Error(detailedMessage);
      }

      if (!data?.success || !data?.menu) {
        throw new Error(data?.error || 'Impossible d’analyser le menu.');
      }

      setMenuImportPreview(data.menu);
    } catch (error) {
      console.error('Erreur import menu IA:', error);
      setMenuImportError(friendlyError(error, 'Erreur pendant l’analyse du menu.'));
    } finally {
      setMenuImportLoading(false);
    }
  };

  const applyImportedMenu = async () => {
    if (!menuImportPreview) return;

    setMenuImportApplying(true);
    try {
      const createdCategories: any[] = [];
      const createdItems: any[] = [];

      for (const [categoryIndex, category] of menuImportPreview.categories.entries()) {
        const { data: categoryRow, error: categoryError } = await supabase
          .from('menu_categories')
          .insert({
            establishment_id: establishment.id,
            name: category.name.trim(),
            description: category.description?.trim() || null,
            display_order: categories.length + categoryIndex,
            active: true,
          })
          .select('id, name, description')
          .single();

        if (categoryError) throw categoryError;
        createdCategories.push({ ...categoryRow, sourceName: category.name });

        const rows = category.items
          .filter((item) => item.name?.trim())
          .map((item, index) => ({
            establishment_id: establishment.id,
            category_id: categoryRow.id,
            name: item.name.trim(),
            description: item.description?.trim() || null,
            price: Number.isFinite(Number(item.price)) ? Number(item.price) : 0,
            image_url: null,
            display_order: index,
            active: true,
          }));

        if (rows.length) {
          const { data: insertedItems, error: itemsError } = await supabase
            .from('menu_items')
            .insert(rows)
            .select('id,name,description,price,image_url,category_id');
          if (itemsError) throw itemsError;
          createdItems.push(...(insertedItems ?? []));
        }
      }

      const designMenu = {
        categories: createdCategories.map((category) => ({
          id: category.id,
          name: category.name,
          description: category.description ?? null,
          items: createdItems
            .filter((item) => item.category_id === category.id)
            .map((item) => ({
              id: item.id,
              name: item.name,
              description: item.description ?? null,
              price: item.price,
              image_url: item.image_url ?? null,
            })),
        })),
      };

      setMenuAiDesignLoading(true);
      try {
        const { data: designData, error: designError } = await supabase.functions.invoke(
          'design-menu',
          { body: { establishment_id: establishment.id, menu: designMenu } },
        );

        if (designError || !designData?.success || !designData?.design) {
          console.error('Design IA menu:', designError ?? designData);
        } else {
          setMenuAiDesign(designData.design);
          await supabase
            .from('establishments')
            .update({ menu_ai_design: designData.design })
            .eq('id', establishment.id);
        }
      } catch (designError) {
        console.error('Erreur génération design IA:', designError);
      } finally {
        setMenuAiDesignLoading(false);
      }

      setMenuImportOpen(false);
      setMenuImportFile(null);
      setMenuImportPreview(null);
      setMenuImportError('');
      await loadTab();
      alert('Menu importé avec succès. Le design premium IA a également été généré. Tu peux maintenant modifier chaque produit.');
    } catch (error) {
      console.error('Erreur création menu importé:', error);
      setMenuImportError(friendlyError(error, 'Impossible d’enregistrer le menu.'));
    } finally {
      setMenuImportApplying(false);
    }
  };

  const addCategory = async () => {
    if (!menuCategoryName.trim()) return;
    const { error } = await supabase.from('menu_categories').insert({ establishment_id: establishment.id, name: menuCategoryName.trim(), display_order: categories.length });
    if (error) return alert(friendlyError(error)); setMenuCategoryName(''); loadTab();
  };

  const addMenuItem = async () => {
    if (!menuItem.name.trim() || !menuItem.category_id) return alert('Nom et catégorie obligatoires.');
    const { error } = await supabase.from('menu_items').insert({ establishment_id: establishment.id, category_id: menuItem.category_id, name: menuItem.name.trim(), description: menuItem.description.trim() || null, price: Number(menuItem.price) || 0, display_order: items.filter((x) => x.category_id === menuItem.category_id).length });
    if (error) return alert(friendlyError(error)); setMenuItem({ name: '', description: '', price: '', category_id: menuItem.category_id }); loadTab();
  };

  const startEditMenuItem = (item: MenuItem) => {
    setEditingMenuItemId(item.id);
    setEditingMenuItem({ name: item.name, description: item.description ?? '', price: String(item.price ?? ''), category_id: item.category_id, image_url: item.image_url ?? '' });
  };

  const uploadMenuItemImage = async (file: File) => {
    if (!editingMenuItemId) return;
    setMenuImageUploading(true);
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${establishment.id}/${editingMenuItemId}-${Date.now()}.${extension}`;
      const { error } = await supabase.storage.from('menu-images').upload(path, file, { upsert: true, contentType: file.type, cacheControl: '31536000' });
      if (error) throw error;
      const { data } = supabase.storage.from('menu-images').getPublicUrl(path);
      setEditingMenuItem((current) => ({ ...current, image_url: data.publicUrl }));
    } catch (error) {
      console.error('Erreur upload photo menu:', error);
      alert(friendlyError(error, 'Impossible d’envoyer la photo.'));
    } finally {
      setMenuImageUploading(false);
    }
  };

  const saveEditedMenuItem = async () => {
    if (!editingMenuItemId || !editingMenuItem.name.trim() || !editingMenuItem.category_id) {
      alert('Nom et catégorie obligatoires.');
      return;
    }
    setMenuItemSaving(true);
    const { error } = await supabase.from('menu_items').update({
      name: editingMenuItem.name.trim(),
      description: editingMenuItem.description.trim() || null,
      price: Number(editingMenuItem.price) || 0,
      category_id: editingMenuItem.category_id,
      image_url: editingMenuItem.image_url.trim() || null,
    }).eq('id', editingMenuItemId).eq('establishment_id', establishment.id);
    setMenuItemSaving(false);
    if (error) return alert(friendlyError(error));
    setEditingMenuItemId(null);
    await loadTab();
  };

  const addPromotion = async () => {
    if (!promotion.name.trim()) return;
    const { error } = await supabase.from('promotions').insert({ establishment_id: establishment.id, name: promotion.name.trim(), description: promotion.description.trim() || null, normal_price: promotion.normal_price ? Number(promotion.normal_price) : null, promo_price: promotion.promo_price ? Number(promotion.promo_price) : null, active: true, display_order: promotions.length });
    if (error) return alert(friendlyError(error)); setPromotion({ name: '', description: '', normal_price: '', promo_price: '' }); loadTab();
  };

  const saveLoyaltySettings = async () => {
    const pointsPerCurrency = Number(loyalty.points_per_currency);

    if (!Number.isFinite(pointsPerCurrency) || pointsPerCurrency <= 0) {
      alert('Le nombre de points par unité monétaire doit être supérieur à 0.');
      return;
    }

    try {
      setSaving(true);

      const { error } = await supabase
        .from('loyalty_settings')
        .upsert(
          {
            establishment_id: establishment.id,
            points_per_currency: pointsPerCurrency,
            currency: loyalty.currency,
            enabled: loyalty.enabled,
          },
          { onConflict: 'establishment_id' },
        );

      if (error) throw error;

      setLoyalty((current) => ({
        ...current,
        points_per_currency: pointsPerCurrency,
      }));
      alert('Paramètres fidélité enregistrés.');
    } catch (error) {
      console.error('Erreur enregistrement paramètres fidélité:', error);
      alert(
        friendlyError(error, 'Erreur lors de l’enregistrement des paramètres fidélité.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const addReward = async () => {
    const pointsRequired = Number(reward.points_required);

    if (!reward.name.trim()) {
      alert('Le nom de la récompense est obligatoire.');
      return;
    }

    if (!Number.isInteger(pointsRequired) || pointsRequired <= 0) {
      alert('Les points requis doivent être un entier supérieur à 0.');
      return;
    }

    try {
      setSaving(true);

      const { error } = await supabase.from('loyalty_rewards').insert({
        establishment_id: establishment.id,
        name: reward.name.trim(),
        description: reward.description.trim() || null,
        points_required: pointsRequired,
        active: true,
      });

      if (error) throw error;

      setReward({ name: '', description: '', points_required: '' });
      await loadTab();
    } catch (error) {
      console.error('Erreur ajout récompense:', error);
      alert(
        friendlyError(error, 'Erreur lors de l’ajout de la récompense.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleReward = async (rewardItem: LoyaltyReward) => {
    try {
      setSaving(true);

      const { error } = await supabase
        .from('loyalty_rewards')
        .update({ active: !rewardItem.active })
        .eq('id', rewardItem.id)
        .eq('establishment_id', establishment.id);

      if (error) throw error;

      await loadTab();
    } catch (error) {
      console.error('Erreur modification récompense:', error);
      alert(
        friendlyError(error, 'Erreur lors de la modification de la récompense.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'profile', label: 'Profil' }, { id: 'wifi', label: 'Wi-Fi' }, { id: 'menu', label: 'Menu' }, { id: 'promotions', label: 'Promotions' },
    { id: 'reviews', label: 'Avis' }, { id: 'analytics', label: 'Analytics' }, { id: 'public', label: 'Liens publics' },
  ];

  return (
    <div>
      <div className="relative mb-6 overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-[0_18px_55px_rgba(74,44,29,0.021)] sm:p-8">
        <div className="absolute right-0 top-0 h-44 w-44 rounded-full bg-[#E6D9C4]/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <button onClick={onBack} className="mb-5 inline-flex items-center gap-2 text-[11px] font-semibold text-[#4A2C1D]/65 transition hover:text-[#4A2C1D]">← Retour aux établissements</button>
            <div className="flex items-center gap-4">
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#FBF7F0] text-2xl font-display text-[#4A2C1D] shadow-lg shadow-[0_10px_35px_rgba(138,82,38,0.1)]">
                {(profile.name ?? establishment.name)?.[0]?.toUpperCase()}
              </div>
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#4A2C1D]">Espace établissement</p>
                <h2 className="font-display text-3xl tracking-tight text-[#4A2C1D] sm:text-4xl">{profile.name ?? establishment.name}</h2>
                <p className="mt-1 text-xs text-[#2B1A12]/65">{businessType} · espace de gestion complet</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {scannerLink && <a href={scannerLink} target="_blank" rel="noreferrer" className="rounded-xl border border-[#4A2C1D]/30 bg-[#FBF7F0] px-4 py-3 text-xs font-semibold text-[#4A2C1D] transition hover:border-[#4A2C1D] hover:bg-[#FBF7F0]">Scanner fidélité ↗</a>}
            <a href={publicLink} target="_blank" rel="noreferrer" className="rounded-xl bg-[#FBF7F0] px-4 py-3 text-center text-xs font-semibold text-[#2B1A12] shadow-lg shadow-[0_10px_35px_rgba(138,82,38,0.1)] transition hover:bg-[#FBF7F0]">Ouvrir la page publique ↗</a>
          </div>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-3xl border border-[#E6D9C4]/10 bg-[#FBF7F0] text-[#2B1A12] shadow-[0_18px_55px_rgba(138,82,38,0.14)]">
        <div className="grid lg:grid-cols-[1fr_210px]">
          <div className="relative p-6 sm:p-7">
            <div className="absolute -right-20 -top-20 h-52 w-52 rounded-full bg-[#E6D9C4]/10 blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E6D9C4] text-[#4A2C1D]"><Gift size={16} /></span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4A2C1D]">Accès équipe</p>
                  <h3 className="mt-1 text-lg font-semibold">Scanner fidélité</h3>
                </div>
              </div>
              <p className="mt-4 max-w-xl text-xs leading-5 text-[#2B1A12]/80">Le responsable peut scanner ce QR code directement avec son téléphone pour ouvrir l’espace de scan et ajouter les points aux cartes clients.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {scannerLink && <button type="button" onClick={() => navigator.clipboard.writeText(scannerLink).then(() => alert('Lien scanner copié.'))} className="rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#4A2C1D] transition hover:bg-[#FBF7F0]/90">Copier le lien</button>}
                {scannerLink && <a href={scannerLink} target="_blank" rel="noreferrer" className="rounded-xl border border-[#E6D9C4]/15 bg-[#FBF7F0]/10 px-4 py-2.5 text-xs font-semibold text-[#2B1A12] transition hover:bg-[#FBF7F0]/15">Ouvrir le scanner ↗</a>}
              </div>
              <p className="mt-4 break-all text-[10px] text-[#2B1A12]/55">{scannerLink ?? 'Génération du lien sécurisé…'}</p>
            </div>
          </div>
          <div className="flex items-center justify-center border-t border-[#E6D9C4]/10 bg-[#FBF7F0]/[0.04] p-5 lg:border-l lg:border-t-0">
            {scannerQr ? (
              <div className="rounded-[22px] bg-[#FBF7F0] p-3 shadow-xl shadow-black/10">
                <img src={scannerQr} alt="QR code du scanner fidélité" className="h-40 w-40 rounded-xl" />
              </div>
            ) : (
              <div className="grid h-40 w-40 place-items-center rounded-[22px] border border-[#E6D9C4]/10 bg-[#FBF7F0]/5 text-center text-[10px] text-[#2B1A12]/60">QR en cours…</div>
            )}
          </div>
        </div>
      </div>

      <div className="mb-6 flex gap-2 overflow-x-auto rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-2 shadow-sm">
        {tabs.map((x) => <button key={x.id} onClick={() => navigate(`/admin/establishments/${establishment.id}/${x.id}`)} className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold ${tab === x.id ? 'bg-[#FBF7F0] text-[#2B1A12]' : 'text-[#2B1A12]/75 hover:bg-[#FBF7F0]'}`}>{x.label}</button>)}
      </div>

      {tab === 'profile' && (
        <ProfileForm
          engine={establishmentProfileEngine}
          businessTypes={businessTypes}
          onSaved={onReload}
        />
      )}
      {tab === 'wifi' && <WifiForm establishmentId={establishment.id} />}

      {tab === 'menu' && <MenuStudio establishmentId={establishment.id} />}

      {editingMenuItemId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4EBDD]/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-[#FBF7F0] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4A2C1D]">Édition du produit</p><h3 className="mt-1 text-xl font-semibold text-[#4A2C1D]">Modifier le produit</h3></div><button type="button" onClick={() => setEditingMenuItemId(null)} className="rounded-xl p-2 text-[#2B1A12]/65 hover:bg-[#FBF7F0]"><X size={18} /></button></div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <label className="block"><span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">Nom du produit</span><input value={editingMenuItem.name} onChange={(e) => setEditingMenuItem((v) => ({ ...v, name: e.target.value }))} className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">Catégorie</span><select value={editingMenuItem.category_id} onChange={(e) => setEditingMenuItem((v) => ({ ...v, category_id: e.target.value }))} className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm">{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <label className="block"><span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">Prix (MAD)</span><input type="number" min="0" step="0.01" value={editingMenuItem.price} onChange={(e) => setEditingMenuItem((v) => ({ ...v, price: e.target.value }))} className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">URL photo</span><input value={editingMenuItem.image_url} onChange={(e) => setEditingMenuItem((v) => ({ ...v, image_url: e.target.value }))} placeholder="https://..." className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /></label>
              <label className="block md:col-span-2"><span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">Description / composants</span><textarea rows={5} value={editingMenuItem.description} onChange={(e) => setEditingMenuItem((v) => ({ ...v, description: e.target.value }))} placeholder="Ex. tomates, mozzarella, basilic, huile d'olive..." className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /></label>
            </div>
            <div className="mt-4 rounded-2xl border border-dashed border-[#E6D9C4]/15 bg-[#FBF7F0] p-4"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-[#FBF7F0]">{editingMenuItem.image_url ? <img src={editingMenuItem.image_url} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs text-[#2B1A12]/55">Pas de photo</div>}</div><div><p className="text-sm font-semibold text-[#4A2C1D]">Photo du produit</p><p className="mt-1 text-xs text-[#2B1A12]/65">JPG, PNG ou WEBP.</p><label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12]"><Upload size={14} />{menuImageUploading ? 'Envoi…' : 'Choisir une photo'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={menuImageUploading} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadMenuItemImage(file); e.currentTarget.value = ''; }} /></label></div></div></div>
            <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setEditingMenuItemId(null)} className="rounded-xl border border-[#E6D9C4]/10 px-4 py-2.5 text-xs font-semibold">Annuler</button><button type="button" disabled={menuItemSaving || menuImageUploading} onClick={saveEditedMenuItem} className="rounded-xl bg-[#FBF7F0] px-5 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50">{menuItemSaving ? 'Enregistrement…' : 'Enregistrer les modifications'}</button></div>
          </div>
        </div>
      )}
      {tab === 'promotions' && <div className="space-y-5"><div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"><h3 className="font-semibold">Créer une promotion</h3><div className="mt-4 grid gap-3 md:grid-cols-4"><input value={promotion.name} onChange={(e) => setPromotion({ ...promotion, name: e.target.value })} placeholder="Nom" className="rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /><input value={promotion.description} onChange={(e) => setPromotion({ ...promotion, description: e.target.value })} placeholder="Description" className="rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /><input value={promotion.normal_price} onChange={(e) => setPromotion({ ...promotion, normal_price: e.target.value })} placeholder="Prix normal" type="number" className="rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /><input value={promotion.promo_price} onChange={(e) => setPromotion({ ...promotion, promo_price: e.target.value })} placeholder="Prix promo" type="number" className="rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm" /></div><button onClick={addPromotion} className="mt-3 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12]">Ajouter</button></div><div className="grid gap-3 md:grid-cols-2">{promotions.map((p) => <div key={p.id} className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"><div className="flex justify-between"><strong>{p.name}</strong><button onClick={async () => { const { error } = await supabase.from('promotions').update({ active: !p.active }).eq('id', p.id); if (error) alert(friendlyError(error)); else loadTab(); }} className="text-xs text-[#2B1A12]/70">{p.active ? 'Actif' : 'Inactif'}</button></div><p className="mt-2 text-sm text-[#2B1A12]/75">{p.description || 'Sans description'}</p><p className="mt-3 text-sm font-semibold">{p.promo_price ?? '—'} MAD <span className="ml-2 text-xs text-[#2B1A12]/60 line-through">{p.normal_price ?? ''}</span></p></div>)}</div></div>}

      {tab === 'reviews' && <div className="space-y-4"><div className="grid gap-3 md:grid-cols-3"><StatCard label="Avis" value={reviews.length} /><StatCard label="Note moyenne" value={reviews.length ? (reviews.reduce((a, r) => a + Number(r.rating || 0), 0) / reviews.length).toFixed(1) : '—'} /><StatCard label="Dernier avis" value={reviews[0] ? new Date(reviews[0].created_at).toLocaleDateString('fr-FR') : '—'} /></div><div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">{reviews.length === 0 ? <p className="text-sm text-[#2B1A12]/70">Aucun avis.</p> : <div className="space-y-3">{reviews.map((r) => <div key={r.id} className="rounded-xl bg-[#FBF7F0] p-4"><div className="flex justify-between"><strong>{r.rating}/5</strong><span className="text-xs text-[#2B1A12]/60">{new Date(r.created_at).toLocaleDateString('fr-FR')}</span></div><p className="mt-2 text-sm text-[#2B1A12]/80">{r.feedback || r.comment || 'Aucun commentaire'}</p></div>)}</div>}</div></div>}

      {tab === 'loyalty' && (
        <div className="space-y-5">
          <LoyaltyProgramCustomization establishmentId={establishment.id} />
          <div className="grid gap-3 md:grid-cols-3">
            <StatCard label="Clients fidélité" value={customersCount} />
            <StatCard label="Récompenses" value={rewards.length} />
            <StatCard label="Programme" value={loyalty.enabled ? 'Actif' : 'Inactif'} />
          </div>

          <LoyaltyNotificationsPanel establishmentId={establishment.id} />

          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
              <h3 className="font-semibold">Paramètres</h3>

              <div className="mt-4 flex gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">
                    Points par unité monétaire
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={loyalty.points_per_currency}
                    onChange={(e) =>
                      setLoyalty({
                        ...loyalty,
                        points_per_currency: Number(e.target.value),
                      })
                    }
                    className="w-40 rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#2B1A12]/70">
                    Devise
                  </span>
                  <select
                    value={loyalty.currency}
                    onChange={(e) =>
                      setLoyalty({ ...loyalty, currency: e.target.value })
                    }
                    className="rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm"
                  >
                    <option value="MAD">MAD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </label>
              </div>

              <label className="mt-4 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={loyalty.enabled}
                  onChange={(e) =>
                    setLoyalty({ ...loyalty, enabled: e.target.checked })
                  }
                />
                Programme actif
              </label>

              <button
                type="button"
                disabled={saving}
                onClick={saveLoyaltySettings}
                className="mt-4 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>

            <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
              <h3 className="font-semibold">Nouvelle récompense</h3>

              <div className="mt-4 space-y-3">
                <input
                  value={reward.name}
                  onChange={(e) =>
                    setReward({ ...reward, name: e.target.value })
                  }
                  placeholder="Nom"
                  className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm"
                />

                <input
                  value={reward.points_required}
                  onChange={(e) =>
                    setReward({
                      ...reward,
                      points_required: e.target.value,
                    })
                  }
                  placeholder="Points requis"
                  type="number"
                  min="1"
                  step="1"
                  className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm"
                />

                <textarea
                  value={reward.description}
                  onChange={(e) =>
                    setReward({ ...reward, description: e.target.value })
                  }
                  placeholder="Description"
                  rows={3}
                  className="w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm"
                />

                <button
                  type="button"
                  disabled={saving}
                  onClick={addReward}
                  className="rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Ajout...' : 'Ajouter'}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
            <h3 className="font-semibold">Récompenses</h3>

            <div className="mt-4 grid gap-2 md:grid-cols-2">
              {rewards.length === 0 ? (
                <p className="text-sm text-[#2B1A12]/70">
                  Aucune récompense configurée.
                </p>
              ) : (
                rewards.map((rewardItem) => (
                  <div
                    key={rewardItem.id}
                    className="flex items-center justify-between rounded-xl bg-[#FBF7F0] p-3"
                  >
                    <span>
                      <strong className="text-sm">
                        {rewardItem.name}
                      </strong>
                      <span className="ml-2 text-xs text-[#2B1A12]/65">
                        {rewardItem.points_required} pts
                      </span>
                    </span>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => toggleReward(rewardItem)}
                      className="text-xs text-[#2B1A12]/70 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {rewardItem.active ? 'Actif' : 'Inactif'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'team' && <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"><h3 className="font-semibold">Équipe de l’établissement</h3><p className="mt-1 text-xs text-[#2B1A12]/70">Les comptes sont gérés depuis les sections Responsables / Employés de l’Admin.</p><div className="mt-5 space-y-2">{team.length === 0 ? <p className="text-sm text-[#2B1A12]/70">Aucun membre affecté.</p> : team.map((m) => <div key={m.id} className="flex justify-between rounded-xl bg-[#FBF7F0] p-3 text-sm"><span>{m.name}</span><span className="text-xs text-[#2B1A12]/70">{m.role} · {m.active ? 'Actif' : 'Inactif'}</span></div>)}</div></div>}

      {tab === 'analytics' && <div className="grid gap-4 md:grid-cols-3"><StatCard label="Événements enregistrés" value={eventsCount} /><StatCard label="Avis" value={reviews.length || '—'} /><StatCard label="Page publique" value={`/p/${establishment.slug}`} /></div>}

      {tab === 'public' && (
  <div className="space-y-5">
    <div className="rounded-2xl border border-[#4A2C1D]/20 bg-[#FBF7F0] p-6">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#4A2C1D]">Liens publics de l’établissement</p>
      <h3 className="mt-2 text-xl font-semibold text-[#2B1A12]">Accès client</h3>
      <p className="mt-2 text-sm text-[#2B1A12]/70">Tous les liens que l’Admin peut copier et ouvrir pour QR / NFC.</p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {[
          { label: 'Page établissement', description: 'Page publique principale', url: publicLink },
          { label: 'Programme fidélité', description: 'Accès direct au programme fidélité', url: window.location.origin + '/p/' + establishment.slug + '/loyalty' },
          { label: 'Menu digital', description: 'Accès direct au menu', url: window.location.origin + '/p/' + establishment.slug + '/menu' },
          { label: 'Avis Google', description: 'Accès direct à la section avis', url: window.location.origin + '/p/' + establishment.slug + '/reviews' },
        ].map((link) => (
          <div key={link.label} className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-4">
            <p className="text-sm font-semibold text-[#2B1A12]">{link.label}</p>
            <p className="mt-1 text-xs text-[#2B1A12]/70">{link.description}</p>
            <p className="mt-3 break-all rounded-lg bg-[#FBF7F0] p-2.5 text-[10px] text-[#2B1A12]/70">{link.url}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => navigator.clipboard.writeText(link.url).then(() => alert('Lien copié.'))} className="rounded-xl bg-[#FBF7F0] px-3 py-2 text-[11px] font-semibold text-[#2B1A12]">Copier</button>
              <a href={link.url} target="_blank" rel="noreferrer" className="rounded-xl border border-[#E6D9C4]/10 px-3 py-2 text-[11px] font-semibold text-[#4A2C1D]">Ouvrir ↗</a>
            </div>
          </div>
        ))}
      </div>
    </div>
    <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6">
      <h3 className="font-semibold">Templates</h3>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[#2B1A12]/70">Template page<select value={profile.page_template_id ?? ''} onChange={(e) => setProfile((v: any) => ({ ...v, page_template_id: e.target.value || null }))} className="mt-1 w-full rounded-xl border border-[#E6D9C4]/10 px-3 py-2.5 text-sm"><option value="">Automatique / défaut</option>{templates.filter((t) => t.kind === 'page' && t.active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="text-xs text-[#2B1A12]/70">Template menu<select value={profile.menu_template_id ?? ''} onChange={(e) => setProfile((v: any) => ({ ...v, menu_template_id: e.target.value || null }))} className="mt-1 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm"><option value="">Automatique / défaut</option>{templates.filter((t) => t.kind === 'menu' && t.active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      </div>
      <button onClick={saveTemplates} disabled={saving} className="mt-4 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-40">Enregistrer les templates</button>
    </div>
  </div>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon?: typeof Building2;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 shadow-sm">
      <div className="flex items-center justify-between">
        {Icon ? (
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#FBF7F0]/10 text-[#4A2C1D]">
            <Icon size={19} />
          </div>
        ) : null}
        <span className="text-2xl font-semibold text-[#4A2C1D]">{value}</span>
      </div>
      <p className="mt-3 text-xs font-medium text-[#2B1A12]/70">{label}</p>
    </div>
  );
}

function CreateEstablishmentForm({
  close,
  reload,
  businessTypes,
}: {
  close: () => void;
  reload: () => Promise<void>;
  businessTypes: AIBusinessType[];
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [aiBusinessTypeId, setAIBusinessTypeId] = useState('');
  const [saving, setSaving] = useState(false);

  const generateSlug = (value: string) => {
    return value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const handleNameChange = (value: string) => {
    setName(value);
    setSlug(generateSlug(value));
  };

  const create = async () => {
    if (!name.trim() || !slug.trim()) {
      alert('Veuillez remplir le nom de l’établissement.');
      return;
    }

    if (!aiBusinessTypeId) {
      alert('Veuillez sélectionner le type de l’établissement.');
      return;
    }

    setSaving(true);

    const { error } = await supabase
      .from('establishments')
      .insert({
        name: name.trim(),
        slug: slug.trim(),
        ai_business_type_id: aiBusinessTypeId,
      });

    setSaving(false);

    if (error) {
      console.error(error);
      alert(`Erreur : ${friendlyError(error)}`);
      return;
    }

    alert('Établissement créé avec succès.');

    setName('');
    setSlug('');
    setAIBusinessTypeId('');

    close();
    await reload();
  };

  return (
    <div className="mb-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold">
            Nouvel établissement
          </h3>

          <p className="mt-1 text-xs text-[#2B1A12]/65">
            Créez d’abord l’établissement. Vous pourrez ensuite
            créer son responsable et ses employés.
          </p>
        </div>

        <button
          onClick={close}
          className="text-[#2B1A12]/65 hover:text-[#2B1A12]"
        >
          <X size={20} />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-xs font-semibold">
            Nom de l’établissement
          </label>

          <input
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Ex : Restaurant Atlas"
            className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none transition focus:border-[#E6D9C4]"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold">
            Slug
          </label>

          <input
            value={slug}
            onChange={(e) =>
              setSlug(generateSlug(e.target.value))
            }
            placeholder="restaurant-atlas"
            className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none transition focus:border-[#E6D9C4]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-2 block text-xs font-semibold">
            Type d’établissement
          </label>

          <select
            value={aiBusinessTypeId}
            onChange={(e) => setAIBusinessTypeId(e.target.value)}
            className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]"
          >
            <option value="">Sélectionner le type de commerce</option>
            {businessTypes.filter((type) => type.active).map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>

          <p className="mt-2 text-[11px] text-[#2B1A12]/60">
            Ce choix détermine le comportement de l’analyse IA pour cet établissement.
          </p>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3">
        <button
          onClick={close}
          className="rounded-xl border border-[#E6D9C4]/10 px-5 py-3 text-sm font-medium"
        >
          Annuler
        </button>

        <button
          onClick={create}
          disabled={saving}
          className="rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] disabled:opacity-50"
        >
          {saving ? 'Création...' : 'Créer l’établissement'}
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   RESPONSIBLES
========================================================= */

function ResponsiblesSection({
  establishments,
  staff,
  loading,
  reload,
}: {
  establishments: Establishment[];
  staff: StaffMember[];
  loading: boolean;
  reload: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [selectedEstablishment, setSelectedEstablishment] = useState('all');

  const establishmentMap = useMemo(
    () =>
      new Map(
        establishments.map((establishment) => [
          establishment.id,
          establishment,
        ])
      ),
    [establishments]
  );

  const visibleStaff =
    selectedEstablishment === 'all'
      ? staff
      : staff.filter(
          (member) => member.establishment_id === selectedEstablishment
        );

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">
            Administration
          </p>

          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">
            Responsables
          </h2>

          <p className="mt-2 text-sm text-[#2B1A12]/70">
            Créez et gérez les responsables de chaque établissement.
          </p>
        </div>

        <button
          onClick={() => setShowForm(true)}
          disabled={establishments.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] transition hover:bg-[#FBF7F0] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <UserPlus size={16} />
          Nouveau responsable
        </button>
      </div>

      <div className="mb-5 max-w-xl rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-4 shadow-sm">
        <label className="mb-2 block text-xs font-semibold">Établissement sélectionné</label>
        <select value={selectedEstablishment} onChange={(e) => setSelectedEstablishment(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]">
          <option value="all">Tous les établissements</option>
          {establishments.map((establishment) => <option key={establishment.id} value={establishment.id}>{establishment.name}</option>)}
        </select>
      </div>

      <UnassignedResponsiblesPanel establishments={establishments} reload={reload} />

      {showForm && (
        <CreateStaffForm
          role="responsible"
          establishments={establishments}
          close={() => setShowForm(false)}
          reload={reload}
        />
      )}

      <div className="overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-sm">
        {loading ? (
          <div className="p-8 text-sm text-[#2B1A12]/65">
            Chargement...
          </div>
        ) : visibleStaff.length === 0 ? (
          <EmptyStaff
            icon={UserRound}
            title="Aucun responsable"
            description="Créez le premier responsable d’un établissement."
          />
        ) : (
          <div className="divide-y divide-ink/5">
            {visibleStaff.map((member) => {
              const establishment =
                establishmentMap.get(member.establishment_id);

              return (
                <StaffRow
                  key={member.id}
                  member={member}
                  establishmentName={
                    establishment?.name ?? 'Établissement inconnu'
                  }
                  reload={reload}
                  establishments={establishments}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function UnassignedResponsiblesPanel({ establishments, reload }: { establishments: Establishment[]; reload: () => Promise<void> }) {
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string | null; email: string | null; created_at: string }>>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    const { data, error: invokeError } = await supabase.functions.invoke('admin-manage-responsibles', { body: { action: 'list' } });
    if (invokeError || !data?.success) {
      setError(data?.error ?? friendlyError(invokeError, 'Impossible de charger les comptes en attente.'));
      setAccounts([]);
    } else {
      setAccounts(data.responsibles ?? []);
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const assign = async (userId: string) => {
    const establishmentId = selected[userId] || establishments[0]?.id || '';
    if (!establishmentId) return;
    setSavingId(userId);
    const { data, error: invokeError } = await supabase.functions.invoke('admin-manage-responsibles', { body: { action: 'assign', user_id: userId, establishment_id: establishmentId } });
    setSavingId(null);
    if (invokeError || !data?.success) {
      alert(data?.error ?? friendlyError(invokeError, 'Attribution impossible.'));
      return;
    }
    await Promise.all([load(), reload()]);
  };

  return (
    <section className="mb-6 rounded-3xl border border-[#4A2C1D]/25 bg-gradient-to-br from-[#FBF7F0] to-[#F4EBDD] p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/70">Comptes inscrits</p>
          <h3 className="mt-1 text-lg font-semibold text-[#4A2C1D]">Responsables à attribuer</h3>
          <p className="mt-1 text-xs text-[#2B1A12]/70">Les comptes déjà créés qui n’ont pas encore d’établissement apparaissent ici.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-xl border border-[#4A2C1D]/25 px-3 py-2 text-xs font-semibold text-[#4A2C1D] disabled:opacity-50">
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>
      {error ? <p className="mt-4 rounded-xl border border-[#D8C7AE]/20 bg-[#E6D9C4]/5 p-3 text-xs text-[#7A6556]">{error}</p> :
        loading ? <p className="mt-4 text-sm text-[#2B1A12]/65">Chargement des comptes…</p> :
        accounts.length === 0 ? <p className="mt-4 rounded-xl border border-[#2B1A12]/5 bg-[#2B1A12]/[0.02] p-4 text-sm text-[#2B1A12]/70">Aucun compte responsable en attente d’attribution.</p> :
        <div className="mt-4 space-y-3">
          {accounts.map(account => (
            <div key={account.id} className="flex flex-col gap-3 rounded-2xl border border-[#2B1A12]/10 bg-white/70 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#2B1A12]">{account.name || 'Responsable sans nom'}</p>
                <p className="truncate text-xs text-[#2B1A12]/70">{account.email || 'E-mail non renseigné'}</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select value={selected[account.id] ?? establishments[0]?.id ?? ''} onChange={event => setSelected(current => ({ ...current, [account.id]: event.target.value }))} className="min-w-[190px] rounded-xl border border-[#2B1A12]/10 bg-[#F4EBDD] px-3 py-2.5 text-xs text-[#2B1A12]">
                  {establishments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <button type="button" onClick={() => void assign(account.id)} disabled={savingId === account.id || establishments.length === 0} className="rounded-xl bg-[#E6D9C4] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-50">
                  {savingId === account.id ? 'Attribution…' : 'Attribuer'}
                </button>
              </div>
            </div>
          ))}
        </div>}
    </section>
  );
}

/* =========================================================
   EMPLOYEES
========================================================= */

function EmployeesSection({
  establishments,
  staff,
  loading,
  reload,
}: {
  establishments: Establishment[];
  staff: StaffMember[];
  loading: boolean;
  reload: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [selectedEstablishment, setSelectedEstablishment] = useState('all');

  const establishmentMap = useMemo(
    () =>
      new Map(
        establishments.map((establishment) => [
          establishment.id,
          establishment,
        ])
      ),
    [establishments]
  );

  const visibleStaff = selectedEstablishment === 'all' ? staff : staff.filter((member) => member.establishment_id === selectedEstablishment);

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">
            Administration
          </p>

          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">
            Employés
          </h2>

          <p className="mt-2 text-sm text-[#2B1A12]/70">
            Créez et gérez les employés rattachés aux établissements.
          </p>
        </div>

        <button
          onClick={() => setShowForm(true)}
          disabled={establishments.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] transition hover:bg-[#FBF7F0] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <UserPlus size={16} />
          Nouvel employé
        </button>
      </div>

      <div className="mb-5 max-w-xl rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-4 shadow-sm">
        <label className="mb-2 block text-xs font-semibold">Établissement sélectionné</label>
        <select value={selectedEstablishment} onChange={(e) => setSelectedEstablishment(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]">
          <option value="all">Tous les établissements</option>
          {establishments.map((establishment) => <option key={establishment.id} value={establishment.id}>{establishment.name}</option>)}
        </select>
      </div>

      {showForm && (
        <CreateStaffForm
          role="employee"
          establishments={establishments}
          close={() => setShowForm(false)}
          reload={reload}
        />
      )}

      <div className="overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-sm">
        {loading ? (
          <div className="p-8 text-sm text-[#2B1A12]/65">
            Chargement...
          </div>
        ) : visibleStaff.length === 0 ? (
          <EmptyStaff
            icon={Users}
            title="Aucun employé"
            description="Créez le premier employé d’un établissement."
          />
        ) : (
          <div className="divide-y divide-ink/5">
            {visibleStaff.map((member) => {
              const establishment =
                establishmentMap.get(member.establishment_id);

              return (
                <StaffRow
                  key={member.id}
                  member={member}
                  establishmentName={
                    establishment?.name ?? 'Établissement inconnu'
                  }
                  reload={reload}
                  establishments={establishments}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   CREATE STAFF
========================================================= */

function CreateStaffForm({
  role,
  establishments,
  close,
  reload,
}: {
  role: 'responsible' | 'employee';
  establishments: Establishment[];
  close: () => void;
  reload: () => Promise<void>;
}) {
  const [establishmentId, setEstablishmentId] = useState(
    establishments[0]?.id ?? ''
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);

  const roleLabel =
    role === 'responsible' ? 'Responsable' : 'Employé';

  const createAccount = async () => {
    if (!establishmentId) {
      alert('Veuillez sélectionner un établissement.');
      return;
    }

    if (!name.trim()) {
      alert('Veuillez saisir le nom.');
      return;
    }

    // Les employés utilisent uniquement un code pour se connecter.
    if (role === 'employee') {
      if (code.trim().length < 4) {
        alert('Le code employé doit contenir au moins 4 caractères.');
        return;
      }

      setSaving(true);

      const { data, error } = await supabase.functions.invoke(
        'create-employee',
        {
          body: {
            establishment_id: establishmentId,
            name: name.trim(),
            code: code.trim(),
          },
        }
      );

      setSaving(false);

      if (error) {
        console.error('Erreur création employé:', error);
        alert(`Impossible de créer l’employé : ${friendlyError(error)}`);
        return;
      }

      if (!data?.success) {
        alert(
          data?.error ??
            'Impossible de créer l’employé.'
        );
        return;
      }

      const establishmentName =
        establishments.find((item) => item.id === establishmentId)?.name ??
        'Établissement';

      alert(
        `Employé créé avec succès.\n\nNom : ${name.trim()}\nÉtablissement : ${establishmentName}\nCode de connexion : ${code.trim()}\n\nConserve bien ce code : il sera utilisé par l’employé pour accéder à son espace.`
      );

      setName('');
      setCode('');

      close();
      await reload();
      return;
    }

    // Les responsables conservent la connexion classique email + mot de passe.
    if (!email.trim()) {
      alert('Veuillez saisir l’email.');
      return;
    }

    if (password.length < 6) {
      alert(
        'Le mot de passe doit contenir au moins 6 caractères.'
      );
      return;
    }

    setSaving(true);

    const { data, error } = await supabase.functions.invoke(
      'create-staff-account',
      {
        body: {
          establishment_id: establishmentId,
          email: email.trim().toLowerCase(),
          password,
          name: name.trim(),
          role,
        },
      }
    );

    setSaving(false);

    if (error) {
      console.error('Erreur création compte:', error);

      let detail = error.message;
      try {
        const context = (error as { context?: Response }).context;
        if (context) {
          const raw = await context.clone().text();
          if (raw) {
            try {
              const parsed = JSON.parse(raw) as { error?: string; message?: string; details?: string };
              detail = parsed.error ?? parsed.message ?? parsed.details ?? raw;
            } catch {
              detail = raw;
            }
          }
        }
      } catch (diagnosticError) {
        console.error('Impossible de lire la réponse de l’Edge Function:', diagnosticError);
      }

      alert(`Impossible de créer le compte : ${detail}`);
      return;
    }

    if (!data?.success) {
      alert(
        data?.error ??
          'Impossible de créer le compte.'
      );
      return;
    }

    alert(
      `${roleLabel} créé avec succès.\n\nEmail : ${email.trim().toLowerCase()}\nMot de passe : ${password}`
    );

    setName('');
    setEmail('');
    setPassword('');

    close();
    await reload();
  };

  return (
    <div className="mb-6 rounded-2xl border border-[#4A2C1D]/20 bg-[#FBF7F0] p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">
            Nouveau compte
          </p>

          <h3 className="mt-1 font-display text-2xl text-[#4A2C1D]">
            Créer un {roleLabel.toLowerCase()}
          </h3>

          <p className="mt-1 text-xs text-[#2B1A12]/65">
            {role === 'employee'
              ? 'L’employé se connectera uniquement avec son code.'
              : 'Le responsable se connectera avec son email et son mot de passe.'}
          </p>
        </div>

        <button
          onClick={close}
          disabled={saving}
          className="text-[#2B1A12]/65 hover:text-[#2B1A12] disabled:opacity-40"
        >
          <X size={20} />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="mb-2 block text-xs font-semibold">
            Établissement
          </label>

          <select
            value={establishmentId}
            onChange={(e) =>
              setEstablishmentId(e.target.value)
            }
            disabled={saving}
            className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4] disabled:opacity-50"
          >
            {establishments.map((establishment) => (
              <option
                key={establishment.id}
                value={establishment.id}
              >
                {establishment.name}
              </option>
            ))}
          </select>
        </div>

        <div className={role === 'employee' ? 'md:col-span-2' : ''}>
          <label className="mb-2 block text-xs font-semibold">
            Nom complet
          </label>

          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={saving}
            placeholder={
              role === 'responsible'
                ? 'Ex : Ahmed Alaoui'
                : 'Ex : Yassine Benali'
            }
            className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4] disabled:opacity-50"
          />
        </div>

        {role === 'responsible' && (
          <>
            <div>
              <label className="mb-2 block text-xs font-semibold">
                Email
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={saving}
                placeholder="email@exemple.com"
                className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4] disabled:opacity-50"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-2 block text-xs font-semibold">
                Mot de passe initial
              </label>

              <input
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={saving}
                placeholder="Minimum 6 caractères"
                className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4] disabled:opacity-50"
              />

              <p className="mt-2 text-[11px] text-[#2B1A12]/60">
                Tu peux donner ce mot de passe au responsable.
              </p>
            </div>
          </>
        )}

        {role === 'employee' && (
          <div className="md:col-span-2">
            <label className="mb-2 block text-xs font-semibold">
              Code de connexion employé
            </label>

            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={saving}
              placeholder="Ex : 4829"
              autoComplete="off"
              className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-center text-lg font-semibold tracking-[0.25em] outline-none focus:border-[#E6D9C4] disabled:opacity-50"
            />

            <p className="mt-2 text-[11px] text-[#2B1A12]/60">
              Minimum 4 caractères. Le code est enregistré sous forme sécurisée et ne sera pas affiché dans l’application après la création.
            </p>
          </div>
        )}
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <button
          onClick={close}
          disabled={saving}
          className="rounded-xl border border-[#E6D9C4]/10 px-5 py-3 text-sm font-medium disabled:opacity-40"
        >
          Annuler
        </button>

        <button
          onClick={createAccount}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] disabled:opacity-50"
        >
          <UserPlus size={16} />

          {saving
            ? role === 'employee'
              ? 'Création de l’employé...'
              : 'Création du compte...'
            : `Créer le ${roleLabel.toLowerCase()}`}
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   STAFF ROW
========================================================= */

function StaffRow({
  member,
  establishmentName,
  reload,
  establishments,
}: {
  member: StaffMember;
  establishmentName: string;
  reload: () => Promise<void>;
  establishments: Establishment[];
}) {
  const [saving, setSaving] = useState(false);

  const toggleActive = async () => {
    setSaving(true);

    const { error } = await supabase
      .from('establishment_staff')
      .update({
        active: !member.active,
      })
      .eq('id', member.id);

    setSaving(false);

    if (error) {
      console.error(error);
      alert(
        `Impossible de modifier le compte : ${friendlyError(error)}`
      );
      return;
    }

    await reload();
  };

  return (
    <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FBF7F0] text-[#2B1A12]">
          {member.role === 'MANAGER' ? (
            <UserRound size={19} />
          ) : (
            <Users size={19} />
          )}
        </div>

        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-[#4A2C1D]">
            {member.name}
          </h3>

          <p className="mt-1 truncate text-xs text-[#2B1A12]/70">
            {member.email}
          </p>

          <p className="mt-1 text-xs text-[#2B1A12]/65">
            {establishmentName}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[#E6D9C4] px-3 py-1.5 text-[10px] font-semibold text-[#4A2C1D]">
          {member.role === 'MANAGER'
            ? 'RESPONSABLE'
            : 'EMPLOYÉ'}
        </span>

        <span
          className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${
            member.active
              ? 'bg-[#FBF7F0] text-[#4A2C1D]'
              : 'bg-[#FBF7F0] text-[#4A2C1D]'
          }`}
        >
          {member.active ? 'ACTIF' : 'DÉSACTIVÉ'}
        </span>

        <EditStaffButton member={member} establishments={establishments} reload={reload} />

        <button
          onClick={toggleActive}
          disabled={saving}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
            member.active
              ? 'border-[#E6D9C4] text-[#4A2C1D] hover:bg-[#FBF7F0]'
              : 'border-[#E6D9C4] text-[#4A2C1D] hover:bg-[#FBF7F0]'
          } disabled:opacity-40`}
        >
          <Power size={14} />

          {saving
            ? '...'
            : member.active
            ? 'Désactiver'
            : 'Activer'}
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   EDIT STAFF
========================================================= */
function EditStaffButton({ member, establishments, reload }: { member: StaffMember; establishments: Establishment[]; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  return <>
    <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-[#E6D9C4]/10 px-3 py-2 text-xs font-medium hover:bg-[#FBF7F0]"><Pencil size={14} />Modifier</button>
    {open && <EditStaffModal member={member} establishments={establishments} close={() => setOpen(false)} reload={reload} />}
  </>;
}

function EditStaffModal({ member, establishments, close, reload }: { member: StaffMember; establishments: Establishment[]; close: () => void; reload: () => Promise<void> }) {
  const isEmployee = member.role === 'STAFF';
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email === '—' ? '' : member.email);
  const [establishmentId, setEstablishmentId] = useState(member.establishment_id);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [active, setActive] = useState(member.active);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim() || !establishmentId) return alert('Nom et établissement obligatoires.');
    if (!isEmployee && !email.trim()) return alert('Email du responsable obligatoire.');
    if (!isEmployee && password && password.length < 6) return alert('Le mot de passe doit contenir au moins 6 caractères.');
    if (isEmployee && code && (code.length < 4 || code.length > 12)) return alert('Le code employé doit contenir entre 4 et 12 caractères.');
    setSaving(true);
    const { data, error } = await supabase.functions.invoke('admin-update-staff-account', { body: { staff_id: member.id, establishment_id: establishmentId, name: name.trim(), email: isEmployee ? (member.email === '—' ? '' : member.email) : email.trim().toLowerCase(), password: isEmployee ? '' : password.trim(), active } });
    if (error || !data?.success) { setSaving(false); alert(error ? `Impossible de modifier le compte : ${friendlyError(error)}` : (data?.error ?? 'Impossible de modifier le compte.')); return; }
    if (isEmployee && code.trim()) {
      const { error: codeError } = await supabase.rpc('admin_set_employee_access_code', { p_employee_id: member.user_id, p_establishment_id: establishmentId, p_code: code.trim(), p_active: active });
      if (codeError) { setSaving(false); alert(`Compte modifié mais code non enregistré : ${friendlyError(codeError)}`); await reload(); close(); return; }
    }
    setSaving(false);
    await reload();
    close();
    alert('Compte modifié avec succès.');
  };

  const retire = async () => {
    if (!window.confirm(`Retirer ${member.name} de cet établissement ?`)) return;
    setSaving(true);
    const { error } = await supabase.from('establishment_staff').update({ active: false }).eq('id', member.id);
    if (!error && isEmployee) await supabase.rpc('admin_set_employee_access_status', { p_employee_id: member.user_id, p_establishment_id: member.establishment_id, p_active: false });
    setSaving(false);
    if (error) return alert(`Impossible de retirer le compte : ${friendlyError(error)}`);
    await reload(); close();
  };

  return <div className="fixed inset-0 z-[80] grid place-items-center bg-[#FBF7F0]/50 p-4">
    <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#FBF7F0] p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">Administration</p><h3 className="mt-1 font-display text-2xl text-[#4A2C1D]">Modifier {isEmployee ? 'l’employé' : 'le responsable'}</h3></div><button onClick={close} disabled={saving}><X size={20}/></button></div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <label className="block"><span className="mb-1 block text-xs font-semibold">Nom</span><input value={name} onChange={e=>setName(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>
        {!isEmployee && <label className="block"><span className="mb-1 block text-xs font-semibold">Email</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>}
        <label className="block md:col-span-2"><span className="mb-1 block text-xs font-semibold">Établissement</span><select value={establishmentId} onChange={e=>setEstablishmentId(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm">{establishments.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        {!isEmployee && <label className="block md:col-span-2"><span className="mb-1 block text-xs font-semibold">Nouveau mot de passe <span className="font-normal text-[#2B1A12]/60">(laisser vide pour conserver)</span></span><input type="password" value={password} onChange={e=>setPassword(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>}
        {isEmployee && <label className="block md:col-span-2"><span className="mb-1 block text-xs font-semibold">Nouveau code employé <span className="font-normal text-[#2B1A12]/60">(laisser vide pour conserver)</span></span><input value={code} onChange={e=>setCode(e.target.value)} placeholder="4 à 12 caractères" className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-center text-lg tracking-[0.2em]"/></label>}
        <label className="flex items-center gap-3 rounded-xl bg-[#FBF7F0] p-4 md:col-span-2"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/><span><strong className="block text-sm text-[#4A2C1D]">Accès actif</strong><span className="text-xs text-[#2B1A12]/65">Désactiver coupe l’accès sans supprimer l’historique.</span></span></label>
      </div>
      <div className="mt-6 flex flex-wrap justify-between gap-3"><button onClick={retire} disabled={saving} className="rounded-xl border border-[#E6D9C4] px-4 py-3 text-xs font-semibold text-[#4A2C1D]">Retirer de l’établissement</button><div className="flex gap-3"><button onClick={close} disabled={saving} className="rounded-xl border border-[#E6D9C4]/10 px-5 py-3 text-sm">Annuler</button><button onClick={save} disabled={saving} className="rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12]">{saving ? 'Enregistrement...' : 'Enregistrer'}</button></div></div>
    </div>
  </div>;
}

/* =========================================================
   REWARD CODES
========================================================= */

function RewardCodesSection({
  establishments,
  responsibleMembers,
}: {
  establishments: Establishment[];
  responsibleMembers: StaffMember[];
}) {
  const [selectedEstablishment, setSelectedEstablishment] = useState(establishments[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedEstablishment && establishments.length > 0) {
      setSelectedEstablishment(establishments[0].id);
    }
  }, [establishments, selectedEstablishment]);

  const saveCode = async () => {
    if (!selectedEstablishment) return alert('Veuillez sélectionner un établissement.');
    if (code.trim().length < 4) return alert('Le code doit contenir au moins 4 caractères.');
    if (code !== confirmCode) return alert('Les deux codes ne correspondent pas.');

    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('set_loyalty_admin_code', {
        target_establishment_id: selectedEstablishment,
        new_code: code,
      });

      if (error) throw error;
      if (data !== true) throw new Error("Le code n'a pas pu être enregistré.");

      setCode('');
      setConfirmCode('');
      alert('Code récompense enregistré. Le responsable peut maintenant l’utiliser pour valider les récompenses.');
    } catch (error) {
      console.error('Erreur code récompense:', error);
      alert(`Impossible d'enregistrer le code : ${friendlyError(error, 'Erreur inconnue')}`);
    } finally {
      setSaving(false);
    }
  };

  if (establishments.length === 0) {
    return (
      <div>
        <div className="mb-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Fidélité</p>
          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Codes récompenses</h2>
        </div>
        <EmptyStaff icon={Gift} title="Aucun établissement" description="Créez d’abord un établissement avant de configurer son code récompense." />
      </div>
    );
  }

  const responsibleByEstablishment = new Map<string, StaffMember[]>();
  for (const member of responsibleMembers) {
    const list = responsibleByEstablishment.get(member.establishment_id) ?? [];
    list.push(member);
    responsibleByEstablishment.set(member.establishment_id, list);
  }

  return (
    <div>
      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Fidélité</p>
        <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Codes récompenses</h2>
        <p className="mt-2 max-w-3xl text-sm text-[#2B1A12]/70">
          Gestion des responsables et du code de validation des récompenses. Pour des raisons de sécurité, le code existant n’est jamais relu ni affiché en clair : l’Admin peut uniquement le remplacer.
        </p>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        {establishments.map((establishment) => {
          const responsibles = responsibleByEstablishment.get(establishment.id) ?? [];
          const isSelected = selectedEstablishment === establishment.id;
          return (
            <button
              key={establishment.id}
              type="button"
              onClick={() => setSelectedEstablishment(establishment.id)}
              className={`rounded-2xl border bg-[#FBF7F0] p-5 text-left shadow-sm transition ${isSelected ? 'border-[#4A2C1D]/50 ring-2 ring-[#4A2C1D]/10' : 'border-[#E6D9C4] hover:border-[#E6D9C4]/15'}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2B1A12]/60">Établissement</p>
                  <h3 className="mt-1 text-base font-semibold text-[#4A2C1D]">{establishment.name}</h3>
                </div>
                <span className="rounded-full bg-[#FBF7F0]/10 px-3 py-1 text-[10px] font-semibold text-[#4A2C1D]">
                  {responsibles.length} responsable{responsibles.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="mt-4 space-y-2">
                {responsibles.length === 0 ? (
                  <p className="text-xs text-[#2B1A12]/65">Aucun responsable affecté.</p>
                ) : responsibles.map((member) => (
                  <div key={member.id} className="flex items-center justify-between rounded-xl bg-[#FBF7F0] px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#2B1A12]">{member.name}</p>
                      <p className="truncate text-xs text-[#2B1A12]/65">{member.email}</p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#FBF7F0] px-2 py-1 font-mono text-xs text-[#2B1A12]/70">••••••</span>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">Configuration</p>
            <h3 className="mt-1 text-xl font-semibold text-[#4A2C1D]">
              Code de {establishments.find((item) => item.id === selectedEstablishment)?.name ?? 'l’établissement'}
            </h3>
            <p className="mt-2 text-xs leading-5 text-[#2B1A12]/70">
              Le responsable conserve son accès. Une demande de changement peut être traitée ici en remplaçant le code actuel.
            </p>
          </div>
          <div className="rounded-xl bg-[#FBF7F0] px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#2B1A12]/60">Code actuel</p>
            <p className="mt-1 font-mono text-sm tracking-[0.2em] text-[#2B1A12]/70">••••••</p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-xs font-semibold">Nouveau code récompense</span>
            <input type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Minimum 4 caractères" autoComplete="new-password" className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-center text-lg tracking-[0.2em] outline-none focus:border-[#E6D9C4]" />
          </label>
          <label className="block">
            <span className="mb-2 block text-xs font-semibold">Confirmer le code</span>
            <input type="password" value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} placeholder="Retapez le code" autoComplete="new-password" className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-center text-lg tracking-[0.2em] outline-none focus:border-[#E6D9C4]" />
          </label>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#4A2C1D]/20 bg-[#FBF7F0] p-4">
          <LockKeyhole size={18} className="shrink-0 text-[#4A2C1D]" />
          <p className="text-xs leading-5 text-[#2B1A12]/70">
            Le stockage du code reste protégé par le mécanisme existant. Cette interface ne tente pas de récupérer le code en clair.
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button onClick={saveCode} disabled={saving || !code.trim() || !confirmCode.trim()} className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] disabled:opacity-40">
            <CheckCircle2 size={16} />
            {saving ? 'Enregistrement...' : 'Remplacer le code'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   ANALYSE DES AVIS
========================================================= */

type ReviewAnalysis = {
  summary: string;
  sentiment: string;
  satisfaction_score: number;
  strengths: string[];
  weaknesses: string[];
  recurring_issues: {
    topic: string;
    frequency: string;
    priority: string;
    explanation: string;
  }[];
  recommendations: {
    priority: string;
    action: string;
    reason: string;
  }[];
  actions_prioritaires: {
    priority: string;
    action: string;
    reason: string;
    impact: string;
  }[];
};

type ReviewAnalysisResponse = {
  success: boolean;
  statistics: {
    total_reviews: number;
    average_rating: number;
    positive_reviews: number;
    negative_reviews: number;
    rating_distribution: Record<string, number>;
  };
  analysis: ReviewAnalysis;
};

function ReviewAnalysisSection({
  establishments,
}: {
  establishments: Establishment[];
}) {
  const [selectedEstablishment, setSelectedEstablishment] = useState('all');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReviewAnalysisResponse | null>(null);
  const [error, setError] = useState('');

  const analyzeReviews = async () => {
    setLoading(true);
    setError('');
    setResult(null);

    const { data, error: functionError } = await supabase.functions.invoke(
      'analyze-reviews',
      {
        body:
          selectedEstablishment === 'all'
            ? {}
            : { establishment_id: selectedEstablishment },
      }
    );

    if (functionError) {
      console.error('Erreur analyse IA:', functionError);
      setError(
        functionError.message ||
          'Impossible de lancer l’analyse des avis.'
      );
      setLoading(false);
      return;
    }

    if (!data?.success || !data?.analysis) {
      console.error('Réponse analyse IA invalide:', data);
      setError(
        data?.error ||
          'La réponse de l’IA est invalide.'
      );
      setLoading(false);
      return;
    }

    const rawAnalysis = data.analysis as Partial<ReviewAnalysis>;

    const normalizedAnalysis: ReviewAnalysis = {
      summary:
        typeof rawAnalysis.summary === 'string'
          ? rawAnalysis.summary
          : '',
      sentiment:
        typeof rawAnalysis.sentiment === 'string'
          ? rawAnalysis.sentiment
          : 'Non déterminé',
      satisfaction_score:
        typeof rawAnalysis.satisfaction_score === 'number'
          ? rawAnalysis.satisfaction_score
          : 0,
      strengths: Array.isArray(rawAnalysis.strengths)
        ? rawAnalysis.strengths.filter(
            (item): item is string => typeof item === 'string'
          )
        : [],
      weaknesses: Array.isArray(rawAnalysis.weaknesses)
        ? rawAnalysis.weaknesses.filter(
            (item): item is string => typeof item === 'string'
          )
        : [],
      recurring_issues: Array.isArray(rawAnalysis.recurring_issues)
        ? rawAnalysis.recurring_issues.filter(
            (item): item is ReviewAnalysis['recurring_issues'][number] =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof item.topic === 'string' &&
              typeof item.frequency === 'string' &&
              typeof item.priority === 'string' &&
              typeof item.explanation === 'string'
          )
        : [],
      recommendations: Array.isArray(rawAnalysis.recommendations)
        ? rawAnalysis.recommendations.filter(
            (item): item is ReviewAnalysis['recommendations'][number] =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof item.priority === 'string' &&
              typeof item.action === 'string' &&
              typeof item.reason === 'string'
          )
        : [],
      actions_prioritaires: Array.isArray(rawAnalysis.actions_prioritaires)
        ? rawAnalysis.actions_prioritaires.filter(
            (item): item is ReviewAnalysis['actions_prioritaires'][number] =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof item.priority === 'string' &&
              typeof item.action === 'string' &&
              typeof item.reason === 'string' &&
              typeof item.impact === 'string'
          )
        : [],
    };

    setResult({
      ...(data as ReviewAnalysisResponse),
      analysis: normalizedAnalysis,
    });
    setLoading(false);
  };

  const selectedName =
    selectedEstablishment === 'all'
      ? 'Tous les établissements'
      : establishments.find((item) => item.id === selectedEstablishment)?.name ??
        'Établissement';

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">
            Intelligence artificielle
          </p>

          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">
            Analyse des avis
          </h2>

          <p className="mt-2 max-w-2xl text-sm text-[#2B1A12]/70">
            Analyse automatiquement les avis clients et transforme les retours en
            actions concrètes adaptées au secteur de l’établissement.
          </p>
        </div>
      </div>

      <div className="mb-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label className="mb-2 block text-xs font-semibold">
              Établissement à analyser
            </label>

            <select
              value={selectedEstablishment}
              onChange={(e) => {
                setSelectedEstablishment(e.target.value);
                setResult(null);
                setError('');
              }}
              className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]"
            >
              <option value="all">Tous les établissements</option>
              {establishments.map((establishment) => (
                <option key={establishment.id} value={establishment.id}>
                  {establishment.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={analyzeReviews}
            disabled={loading || establishments.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Brain size={17} />
            {loading ? 'Analyse en cours...' : 'Analyser avec l’IA'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] px-4 py-3 text-sm text-[#4A2C1D]">
            {error}
          </div>
        )}
      </div>

      {!result && !loading && !error && (
        <div className="rounded-2xl border border-dashed border-[#E6D9C4]/10 bg-[#FBF7F0] p-10 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#FBF7F0]/10 text-[#4A2C1D]">
            <Brain size={25} />
          </div>
          <h3 className="mt-5 text-base font-semibold">
            Prêt à analyser les avis
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#2B1A12]/70">
            Choisis un établissement ou tous les établissements, puis lance
            l’analyse IA.
          </p>
        </div>
      )}

      {loading && (
        <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-12 text-center shadow-sm">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#E6D9C4] border-t-transparent" />
          <p className="mt-4 text-sm font-medium text-[#2B1A12]/80">
            L’IA analyse les avis de {selectedName}...
          </p>
          <p className="mt-1 text-xs text-[#2B1A12]/60">
            Cela peut prendre quelques secondes.
          </p>
        </div>
      )}

      {result && !loading && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={MessageSquare}
              label="Avis analysés"
              value={result.statistics.total_reviews}
            />
            <StatCard
              icon={BarChart3}
              label="Note moyenne"
              value={`${result.statistics.average_rating.toFixed(1)} ★`}
            />
            <StatCard
              icon={CheckCircle2}
              label="Avis positifs"
              value={result.statistics.positive_reviews}
            />
            <StatCard
              icon={MessageSquare}
              label="Avis négatifs / moyens"
              value={result.statistics.negative_reviews}
            />
          </div>

          <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/45">
                  Synthèse IA
                </p>
                <h3 className="mt-2 text-xl font-semibold text-[#4A2C1D]">
                  {selectedName}
                </h3>
              </div>

              <div className="rounded-xl bg-[#FBF7F0] px-4 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#2B1A12]/60">
                  Satisfaction
                </p>
                <p className="mt-1 text-2xl font-semibold text-[#4A2C1D]">
                  {result.analysis.satisfaction_score}/100
                </p>
              </div>
            </div>

            <p className="mt-5 text-sm leading-7 text-[#2B1A12]/85">
              {result.analysis.summary}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full bg-[#FBF7F0]/10 px-3 py-1.5 text-xs font-semibold text-[#4A2C1D]">
                Sentiment : {result.analysis.sentiment}
              </span>
              <span className="rounded-full bg-[#FBF7F0]/5 px-3 py-1.5 text-xs font-semibold text-[#2B1A12]/75">
                {result.statistics.total_reviews} avis analysés
              </span>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <AnalysisListCard
              title="Points forts"
              items={result.analysis.strengths}
              emptyText="Aucun point fort clairement identifié."
            />
            <AnalysisListCard
              title="Points à améliorer"
              items={result.analysis.weaknesses}
              emptyText="Aucun point faible clairement identifié."
            />
          </div>

          <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/45">
                Thèmes récurrents
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[#4A2C1D]">
                Ce qui ressort des avis
              </h3>
            </div>

            {result.analysis.recurring_issues.length === 0 ? (
              <p className="mt-5 text-sm text-[#2B1A12]/70">
                Aucun thème récurrent suffisamment clair n’a été identifié.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {result.analysis.recurring_issues.map((issue, index) => (
                  <div
                    key={`${issue.topic}-${index}`}
                    className="rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-[#2B1A12]">{issue.topic}</h4>
                      <span className="rounded-full bg-[#FBF7F0]/5 px-2.5 py-1 text-[10px] font-semibold text-[#2B1A12]/70">
                        {issue.frequency}
                      </span>
                      <span className="rounded-full bg-[#FBF7F0] px-2.5 py-1 text-[10px] font-semibold text-[#4A2C1D]">
                        Priorité : {issue.priority}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#2B1A12]/80">
                      {issue.explanation}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/45">
                Plan d’action
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[#4A2C1D]">
                3 actions prioritaires
              </h3>
              <p className="mt-2 text-sm text-[#2B1A12]/70">
                Les actions proposées sont basées sur les avis analysés et le
                secteur de l’établissement.
              </p>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-3">
              {result.analysis.actions_prioritaires.map((action, index) => (
                <div
                  key={`${action.action}-${index}`}
                  className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FBF7F0] text-sm font-semibold text-[#2B1A12]">
                      {index + 1}
                    </span>
                    <span className="rounded-full bg-[#FBF7F0] px-2.5 py-1 text-[10px] font-semibold text-[#4A2C1D]">
                      {action.priority}
                    </span>
                  </div>

                  <h4 className="mt-4 font-semibold leading-6 text-[#2B1A12]">
                    {action.action}
                  </h4>

                  <p className="mt-3 text-sm leading-6 text-[#2B1A12]/75">
                    <strong className="text-[#2B1A12]/85">Pourquoi :</strong>{' '}
                    {action.reason}
                  </p>

                  <p className="mt-3 text-sm leading-6 text-[#2B1A12]/75">
                    <strong className="text-[#2B1A12]/85">Impact attendu :</strong>{' '}
                    {action.impact}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {result.analysis.recommendations.length > 0 && (
            <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/45">
                Recommandations complémentaires
              </p>
              <div className="mt-4 space-y-3">
                {result.analysis.recommendations.map((recommendation, index) => (
                  <div
                    key={`${recommendation.action}-${index}`}
                    className="rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#FBF7F0]/10 px-2.5 py-1 text-[10px] font-semibold text-[#4A2C1D]">
                        {recommendation.priority}
                      </span>
                      <h4 className="font-semibold text-[#2B1A12]">
                        {recommendation.action}
                      </h4>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#2B1A12]/75">
                      {recommendation.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={analyzeReviews}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-xs font-semibold text-[#2B1A12] transition hover:bg-[#FBF7F0] disabled:opacity-40"
            >
              <RefreshCw size={14} />
              Relancer l’analyse
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AnalysisListCard({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: string[];
  emptyText: string;
}) {
  return (
    <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/45">
        {title}
      </p>

      {items.length === 0 ? (
        <p className="mt-5 text-sm text-[#2B1A12]/70">{emptyText}</p>
      ) : (
        <div className="mt-5 space-y-3">
          {items.map((item, index) => (
            <div
              key={`${item}-${index}`}
              className="flex gap-3 rounded-xl bg-[#FBF7F0] p-4"
            >
              <span className="mt-0.5 text-sm font-semibold text-[#4A2C1D]">
                ✓
              </span>
              <p className="text-sm leading-6 text-[#2B1A12]/85">{item}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   REVIEWS
========================================================= */

type AdminReview = {
  id: string;
  establishment_id: string;
  rating: number;
  type: 'positive' | 'negative';
  comment: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  status: 'Nouveau' | 'En cours' | 'Traité';
  created_at: string;
};

function ReviewsSection({
  establishments,
}: {
  establishments: Establishment[];
}) {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEstablishment, setSelectedEstablishment] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const loadReviews = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('reviews')
      .select(
        'id, establishment_id, rating, type, comment, name, phone, email, status, created_at'
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erreur avis:', error);
      setReviews([]);
    } else {
      setReviews(data ?? []);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadReviews();
  }, []);

  const establishmentMap = useMemo(
    () =>
      new Map(
        establishments.map((establishment) => [
          establishment.id,
          establishment.name,
        ])
      ),
    [establishments]
  );

  const filteredReviews = useMemo(() => {
    return reviews.filter((review) => {
      const establishmentMatch =
        selectedEstablishment === 'all' ||
        review.establishment_id === selectedEstablishment;

      const statusMatch =
        selectedStatus === 'all' || review.status === selectedStatus;

      return establishmentMatch && statusMatch;
    });
  }, [reviews, selectedEstablishment, selectedStatus]);

  const newCount = reviews.filter(
    (review) => review.status === 'Nouveau'
  ).length;

  const positiveCount = reviews.filter(
    (review) => review.type === 'positive'
  ).length;

  const averageRating =
    reviews.length > 0
      ? (
          reviews.reduce((total, review) => total + review.rating, 0) /
          reviews.length
        ).toFixed(1)
      : '0.0';

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(date));

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">
            Réputation
          </p>

          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">
            Avis reçus
          </h2>

          <p className="mt-2 max-w-2xl text-sm text-[#2B1A12]/70">
            Consultez les avis reçus par tous les établissements de la plateforme.
          </p>
        </div>

        <button
          onClick={loadReviews}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-xs font-semibold transition hover:bg-[#FBF7F0]"
        >
          <RefreshCw size={14} />
          Actualiser
        </button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={MessageSquare}
          label="Total avis"
          value={loading ? '—' : reviews.length}
        />

        <StatCard
          icon={CheckCircle2}
          label="Nouveaux"
          value={loading ? '—' : newCount}
        />

        <StatCard
          icon={BarChart3}
          label="Note moyenne"
          value={loading ? '—' : `${averageRating} ★`}
        />

        <StatCard
          icon={MessageSquare}
          label="Avis positifs"
          value={loading ? '—' : positiveCount}
        />
      </div>

      <div className="mb-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-semibold">
              Établissement
            </label>

            <select
              value={selectedEstablishment}
              onChange={(e) => setSelectedEstablishment(e.target.value)}
              className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]"
            >
              <option value="all">Tous les établissements</option>

              {establishments.map((establishment) => (
                <option key={establishment.id} value={establishment.id}>
                  {establishment.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold">
              Statut
            </label>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]"
            >
              <option value="all">Tous les statuts</option>
              <option value="Nouveau">Nouveau</option>
              <option value="En cours">En cours</option>
              <option value="Traité">Traité</option>
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-sm">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#2B1A12]/65">
            Chargement des avis...
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#FBF7F0]/10 text-[#4A2C1D]">
              <MessageSquare size={25} />
            </div>

            <h3 className="mt-5 text-base font-semibold">Aucun avis</h3>

            <p className="mx-auto mt-2 max-w-md text-sm text-[#2B1A12]/70">
              Aucun avis ne correspond aux filtres sélectionnés.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-ink/5">
            {filteredReviews.map((review) => {
              const establishmentName =
                establishmentMap.get(review.establishment_id) ??
                'Établissement inconnu';

              return (
                <div
                  key={review.id}
                  className="p-5 transition hover:bg-[#FBF7F0]"
                >
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[#FBF7F0]/10 px-3 py-1.5 text-xs font-semibold text-[#4A2C1D]">
                          {establishmentName}
                        </span>

                        <span
                          className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${
                            review.type === 'positive'
                              ? 'bg-[#FBF7F0] text-[#4A2C1D]'
                              : 'bg-[#FBF7F0] text-[#4A2C1D]'
                          }`}
                        >
                          {review.type === 'positive' ? 'POSITIF' : 'NÉGATIF'}
                        </span>

                        <span
                          className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${
                            review.status === 'Nouveau'
                              ? 'bg-[#FBF7F0] text-[#4A2C1D]'
                              : review.status === 'En cours'
                              ? 'bg-[#FBF7F0] text-[#4A2C1D]'
                              : 'bg-[#FBF7F0] text-[#4A2C1D]'
                          }`}
                        >
                          {review.status}
                        </span>
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        <div className="flex gap-0.5">
                          {Array.from({ length: 5 }).map((_, index) => (
                            <span
                              key={index}
                              className={
                                index < review.rating
                                  ? 'text-[#4A2C1D]'
                                  : 'text-[#2B1A12]/45'
                              }
                            >
                              ★
                            </span>
                          ))}
                        </div>

                        <span className="text-xs font-semibold text-[#2B1A12]/80">
                          {review.rating}/5
                        </span>
                      </div>

                      {review.comment && (
                        <p className="mt-4 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-[#2B1A12]/85">
                          « {review.comment} »
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#2B1A12]/65">
                        {review.name && (
                          <span>
                            Client :{' '}
                            <strong className="font-medium text-[#2B1A12]/80">
                              {review.name}
                            </strong>
                          </span>
                        )}

                        {review.phone && <span>Tél : {review.phone}</span>}

                        {review.email && <span>Email : {review.email}</span>}

                        <span>{formatDate(review.created_at)}</span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <span className="text-[11px] text-[#2B1A12]/55">
                        Avis #{review.id.slice(0, 8)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {reviews.length > 0 && (
        <p className="mt-4 text-xs text-[#2B1A12]/60">
          {filteredReviews.length} avis affiché
          {filteredReviews.length > 1 ? 's' : ''} sur {reviews.length}.
        </p>
      )}
    </div>
  );
}

/* =========================================================
   PILOTAGE ANALYTICS ADMIN
========================================================= */

function AdminAnalyticsSection({
  establishments,
}: {
  establishments: Establishment[];
}) {
  const [period, setPeriod] = useState<7 | 30 | 90 | 180 | 365>(30);
  const [selectedEstablishment, setSelectedEstablishment] = useState('all');
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Array<{ establishment_id: string; amount: number | null; points: number; created_at: string }>>([]);
  const [redemptions, setRedemptions] = useState<Array<{ establishment_id: string; points_used: number; reward_cost_mad: number | null; created_at: string }>>([]);
  const [reviews, setReviews] = useState<Array<{ establishment_id: string; rating: number; type: string | null; created_at: string }>>([]);
  const [events, setEvents] = useState<Array<{ establishment_id: string; created_at: string }>>([]);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const since = new Date();
      since.setDate(since.getDate() - period);
      const establishmentFilter = selectedEstablishment === 'all' ? null : selectedEstablishment;

      let txQuery = supabase.from('loyalty_transactions').select('establishment_id, amount, points, created_at').gte('created_at', since.toISOString()).eq('type', 'EARN');
      let redemptionQuery = supabase.from('loyalty_redemptions').select('establishment_id, points_used, reward_cost_mad, created_at').gte('created_at', since.toISOString());
      let reviewQuery = supabase.from('reviews').select('establishment_id, rating, type, created_at').gte('created_at', since.toISOString());
      let eventQuery = supabase.from('analytics_events').select('establishment_id, created_at').gte('created_at', since.toISOString());

      if (establishmentFilter) {
        txQuery = txQuery.eq('establishment_id', establishmentFilter);
        redemptionQuery = redemptionQuery.eq('establishment_id', establishmentFilter);
        reviewQuery = reviewQuery.eq('establishment_id', establishmentFilter);
        eventQuery = eventQuery.eq('establishment_id', establishmentFilter);
      }

      const [txResult, redemptionResult, reviewResult, eventResult] = await Promise.all([
        txQuery,
        redemptionQuery,
        reviewQuery,
        eventQuery,
      ]);

      if (txResult.error) throw txResult.error;
      if (redemptionResult.error) throw redemptionResult.error;
      if (reviewResult.error) throw reviewResult.error;
      if (eventResult.error) throw eventResult.error;

      setTransactions(txResult.data ?? []);
      setRedemptions(redemptionResult.data ?? []);
      setReviews(reviewResult.data ?? []);
      setEvents(eventResult.data ?? []);
    } catch (error) {
      console.error('Erreur analytics globales:', error);
      setTransactions([]);
      setRedemptions([]);
      setReviews([]);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [period, selectedEstablishment]);

  const establishmentMap = useMemo(
    () => new Map(establishments.map((item) => [item.id, item.name])),
    [establishments]
  );

  const visibleTransactions = useMemo(
    () => transactions.filter((row) => establishmentMap.has(row.establishment_id)),
    [transactions, establishmentMap]
  );
  const visibleRedemptions = useMemo(
    () => redemptions.filter((row) => establishmentMap.has(row.establishment_id)),
    [redemptions, establishmentMap]
  );
  const visibleReviews = useMemo(
    () => reviews.filter((row) => establishmentMap.has(row.establishment_id)),
    [reviews, establishmentMap]
  );
  const visibleEvents = useMemo(
    () => events.filter((row) => establishmentMap.has(row.establishment_id)),
    [events, establishmentMap]
  );

  const revenue = visibleTransactions.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const transactionCount = visibleTransactions.length;
  const averageTicket = transactionCount > 0 ? revenue / transactionCount : 0;
  const pointsEarned = visibleTransactions.reduce((sum, row) => sum + Number(row.points ?? 0), 0);
  const redemptionCount = visibleRedemptions.length;
  const rewardCost = visibleRedemptions.reduce((sum, row) => sum + Number(row.reward_cost_mad ?? 0), 0);
  const netContribution = revenue - rewardCost;
  const rewardCostRate = revenue > 0 ? (rewardCost / revenue) * 100 : 0;
  const averageRating = visibleReviews.length
    ? visibleReviews.reduce((sum, row) => sum + Number(row.rating ?? 0), 0) / visibleReviews.length
    : 0;
  const positiveReviews = visibleReviews.filter((row) => row.type === 'positive' || Number(row.rating) >= 4).length;
  const negativeReviews = visibleReviews.filter((row) => row.type === 'negative' || Number(row.rating) <= 3).length;

  const byEstablishment = useMemo(() => {
    const map = new Map<string, {
      id: string;
      name: string;
      revenue: number;
      transactions: number;
      rewards: number;
      rewardCost: number;
      reviews: number;
      ratingTotal: number;
      events: number;
      points: number;
    }>();

    for (const establishment of establishments) {
      map.set(establishment.id, {
        id: establishment.id,
        name: establishment.name,
        revenue: 0,
        transactions: 0,
        rewards: 0,
        rewardCost: 0,
        reviews: 0,
        ratingTotal: 0,
        events: 0,
        points: 0,
      });
    }

    for (const row of transactions) {
      const item = map.get(row.establishment_id);
      if (!item) continue;
      item.revenue += Number(row.amount ?? 0);
      item.transactions += 1;
      item.points += Number(row.points ?? 0);
    }
    for (const row of redemptions) {
      const item = map.get(row.establishment_id);
      if (!item) continue;
      item.rewards += 1;
      item.rewardCost += Number(row.reward_cost_mad ?? 0);
    }
    for (const row of reviews) {
      const item = map.get(row.establishment_id);
      if (!item) continue;
      item.reviews += 1;
      item.ratingTotal += Number(row.rating ?? 0);
    }
    for (const row of events) {
      const item = map.get(row.establishment_id);
      if (!item) continue;
      item.events += 1;
    }

    return Array.from(map.values()).filter((item) =>
      selectedEstablishment === 'all'
        ? item.revenue > 0 || item.rewards > 0 || item.reviews > 0 || item.events > 0
        : item.id === selectedEstablishment
    );
  }, [establishments, transactions, redemptions, reviews, events, selectedEstablishment]);

  const formatMad = (value: number) =>
    `${value.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} DH`;

  return (
    <div>
      <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Pilotage</p>
          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Analytics globales</h2>
          <p className="mt-2 max-w-3xl text-sm text-[#2B1A12]/70">
            Une vue consolidée des avis, de la fidélité et des événements enregistrés pour chaque établissement.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select value={selectedEstablishment} onChange={(e) => setSelectedEstablishment(e.target.value)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm font-medium text-[#2B1A12] outline-none focus:border-[#E6D9C4]">
            <option value="all">Tous les établissements</option>
            {establishments.map((establishment) => <option key={establishment.id} value={establishment.id}>{establishment.name}</option>)}
          </select>
          <select value={period} onChange={(e) => setPeriod(Number(e.target.value) as 7 | 30 | 90 | 180 | 365)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm font-medium text-[#2B1A12] outline-none focus:border-[#E6D9C4]">
            <option value={7}>7 derniers jours</option>
            <option value={30}>30 derniers jours</option>
            <option value={90}>3 derniers mois</option>
            <option value={180}>6 derniers mois</option>
            <option value={365}>12 derniers mois</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <AdminAnalyticsCard icon={MessageSquare} label="Avis" value={loading ? '—' : String(visibleReviews.length)} helper={`${positiveReviews} positifs · ${negativeReviews} négatifs`} />
        <AdminAnalyticsCard icon={BarChart3} label="Note moyenne" value={loading ? '—' : `${averageRating.toFixed(1)} ★`} helper="sur 5" />
        <AdminAnalyticsCard icon={DollarSign} label="CA fidélité" value={loading ? '—' : formatMad(revenue)} helper={`${transactionCount} transactions`} />
        <AdminAnalyticsCard icon={TrendingUp} label="Panier moyen" value={loading ? '—' : formatMad(averageTicket)} helper="par transaction" />
        <AdminAnalyticsCard icon={UsersRound} label="Points distribués" value={loading ? '—' : pointsEarned.toLocaleString('fr-FR')} helper="sur la période" />
        <AdminAnalyticsCard icon={Activity} label="Événements" value={loading ? '—' : visibleEvents.length.toLocaleString('fr-FR')} helper="analytics" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-5">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-[#4A2C1D]">Détail par établissement</h3>
            <p className="mt-1 text-xs text-[#2B1A12]/65">Avis, fidélité, récompenses et analytics sur la période sélectionnée.</p>
          </div>
          {loading ? (
            <div className="py-12 text-center text-sm text-[#2B1A12]/65">Chargement…</div>
          ) : byEstablishment.length === 0 ? (
            <div className="rounded-xl bg-[#FBF7F0] p-8 text-center text-sm text-[#2B1A12]/65">Aucune donnée sur cette période.</div>
          ) : (
            <div className="space-y-3">
              {byEstablishment.map((item) => (
                <div key={item.id} className="rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] p-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2B1A12]">{item.name}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#2B1A12]/70">
                        <span>{item.reviews} avis</span>
                        <span>·</span>
                        <span>{item.ratingTotal && item.reviews ? (item.ratingTotal / item.reviews).toFixed(1) : '0.0'} ★</span>
                        <span>·</span>
                        <span>{item.events} événements</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-right text-xs">
                      <span className="text-[#2B1A12]/65">CA fidélité <strong className="ml-1 text-[#4A2C1D]">{formatMad(item.revenue)}</strong></span>
                      <span className="text-[#2B1A12]/65">Transactions <strong className="ml-1 text-[#4A2C1D]">{item.transactions}</strong></span>
                      <span className="text-[#2B1A12]/65">Points <strong className="ml-1 text-[#4A2C1D]">{item.points.toLocaleString('fr-FR')}</strong></span>
                      <span className="text-[#2B1A12]/65">Récompenses <strong className="ml-1 text-[#4A2C1D]">{item.rewards}</strong></span>
                      <span className="text-[#2B1A12]/65">Coût récompenses <strong className="ml-1 text-[#4A2C1D]">{formatMad(item.rewardCost)}</strong></span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-5 text-[#2B1A12]">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2B1A12]/70">Synthèse période</p>
          <h3 className="mt-2 text-xl font-semibold">Vue financière & réputation</h3>
          <div className="mt-6 space-y-4">
            <div><p className="text-xs text-[#2B1A12]/70">CA fidélité</p><p className="mt-1 text-2xl font-semibold">{loading ? '—' : formatMad(revenue)}</p></div>
            <div><p className="text-xs text-[#2B1A12]/70">Coût récompenses</p><p className="mt-1 text-2xl font-semibold">{loading ? '—' : formatMad(rewardCost)}</p></div>
            <div><p className="text-xs text-[#2B1A12]/70">CA après coût récompenses</p><p className="mt-1 text-3xl font-semibold text-[#4A2C1D]">{loading ? '—' : formatMad(netContribution)}</p></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#FBF7F0]/10 px-4 py-3"><p className="text-[11px] text-[#2B1A12]/70">Récompenses</p><p className="mt-1 text-lg font-semibold">{redemptionCount}</p></div>
              <div className="rounded-xl bg-[#FBF7F0]/10 px-4 py-3"><p className="text-[11px] text-[#2B1A12]/70">Part coût</p><p className="mt-1 text-lg font-semibold">{loading ? '—' : `${rewardCostRate.toFixed(1)} %`}</p></div>
            </div>
          </div>
          <p className="mt-6 text-[11px] leading-5 text-[#2B1A12]/65">Les indicateurs sont calculés uniquement à partir des données enregistrées dans les tables consultées. Aucun chiffre d’uptime ou de performance technique n’est inventé.</p>
        </div>
      </div>
    </div>
  );
}

function AdminAnalyticsCard({
  icon: Icon,
  label,
  value,
  helper,
}: {
  icon: typeof BarChart3;
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs font-medium text-[#2B1A12]/70">{label}</p>
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#E6D9C4] text-[#4A2C1D]">
          <Icon size={17} />
        </div>
      </div>
      <p className="mt-5 text-2xl font-semibold text-[#4A2C1D]">{value}</p>
      <p className="mt-1 text-[11px] text-[#2B1A12]/60">{helper}</p>
    </div>
  );
}

/* =========================================================
   CONFIGURATION IA
========================================================= */

function AIConfigurationSection({
  view,
  businessTypes,
  reload,
}: {
  view: 'engine' | 'prompts';
  businessTypes: AIBusinessType[];
  reload: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [prompt, setPrompt] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiSettings, setAISettings] = useState<any>({ provider: 'openai', model: 'gpt-5.6-luna', enabled: true, temperature: 0.2, max_output_tokens: 4000, system_instructions: '', has_api_key: false });
  const [aiApiKey, setAIApiKey] = useState('');
  const [aiSettingsSaving, setAISettingsSaving] = useState(false);
  const [promotionPrompt, setPromotionPrompt] = useState('');
  const [promotionPromptSaving, setPromotionPromptSaving] = useState(false);

  useEffect(() => {
    (async () => { const { data, error } = await supabase.rpc('admin_get_ai_settings'); if (!error && data?.[0]) setAISettings(data[0]); })();
  }, []);

  useEffect(() => {
    const promotionType = businessTypes.find(
      (type) => type.name === 'Promotion IA — Image'
    );
    setPromotionPrompt(promotionType?.ai_prompt ?? '');
  }, [businessTypes]);

  const saveAISettings = async () => {
    if (String(aiSettings.provider ?? '').trim().toLowerCase() !== 'openai') return alert('Le moteur IA actuellement pris en charge par les fonctionnalités KELYANI est OpenAI. Sélectionne OpenAI avant d’enregistrer.');
    if (!aiSettings.model?.trim()) return alert('Le modèle est obligatoire.');
    if (Number(aiSettings.temperature) < 0 || Number(aiSettings.temperature) > 2) return alert('La température doit être entre 0 et 2.');
    if (!Number.isInteger(Number(aiSettings.max_output_tokens)) || Number(aiSettings.max_output_tokens) < 256 || Number(aiSettings.max_output_tokens) > 128000) return alert('Max output tokens invalide.');
    setAISettingsSaving(true);
    const { data, error } = await supabase.rpc('admin_save_ai_settings', { p_provider: aiSettings.provider.trim(), p_model: aiSettings.model.trim(), p_enabled: !!aiSettings.enabled, p_temperature: Number(aiSettings.temperature), p_max_output_tokens: Number(aiSettings.max_output_tokens), p_system_instructions: aiSettings.system_instructions ?? '', p_api_key: aiApiKey.trim() || null });
    setAISettingsSaving(false);
    if (error) return alert(`Impossible d’enregistrer la configuration IA : ${friendlyError(error)}`);
    if (data?.[0]) setAISettings(data[0]);
    setAIApiKey('');
    alert('Configuration IA enregistrée.');
  };

  const savePromotionPrompt = async () => {
    const value = promotionPrompt.trim();
    if (!value) {
      alert('Veuillez saisir le prompt de génération des promotions.');
      return;
    }

    setPromotionPromptSaving(true);

    const existing = businessTypes.find(
      (type) => type.name === 'Promotion IA — Image'
    );

    const result = existing
      ? await supabase
          .from('ai_business_types')
          .update({
            ai_prompt: value,
            active: true,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.id)
      : await supabase
          .from('ai_business_types')
          .insert({
            name: 'Promotion IA — Image',
            description: 'Prompt directeur artistique utilisé pour générer les visuels de promotions.',
            ai_prompt: value,
            active: true,
          });

    setPromotionPromptSaving(false);

    if (result.error) {
      console.error('Erreur prompt promotions IA:', result.error);
      alert(`Impossible d’enregistrer le prompt promotions : ${friendlyError(result.error)}`);
      return;
    }

    alert('Prompt de génération des promotions enregistré.');
    await reload();
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setName('');
    setDescription('');
    setPrompt('');
    setActive(true);
  };

  const startEdit = (type: AIBusinessType) => {
    setEditingId(type.id);
    setName(type.name);
    setDescription(type.description ?? '');
    setPrompt(type.ai_prompt);
    setActive(type.active);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async () => {
    if (!name.trim()) {
      alert('Veuillez saisir le nom du type.');
      return;
    }

    if (!prompt.trim()) {
      alert('Veuillez saisir le prompt IA.');
      return;
    }

    setSaving(true);

    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      ai_prompt: prompt.trim(),
      active,
      updated_at: new Date().toISOString(),
    };

    const result = editingId
      ? await supabase
          .from('ai_business_types')
          .update(payload)
          .eq('id', editingId)
      : await supabase
          .from('ai_business_types')
          .insert(payload);

    setSaving(false);

    if (result.error) {
      console.error('Erreur type IA:', result.error);
      alert(`Impossible d'enregistrer le type : ${friendlyError(result.error)}`);
      return;
    }

    alert(editingId ? 'Type IA modifié avec succès.' : 'Type IA créé avec succès.');
    resetForm();
    await reload();
  };

  const toggleActive = async (type: AIBusinessType) => {
    const { error } = await supabase
      .from('ai_business_types')
      .update({
        active: !type.active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', type.id);

    if (error) {
      console.error('Erreur activation type IA:', error);
      alert(`Impossible de modifier le type : ${friendlyError(error)}`);
      return;
    }

    await reload();
  };

  const deleteType = async (type: AIBusinessType) => {
    if (!window.confirm(
      `Supprimer le type « ${type.name} » ? Les établissements qui l'utilisent conserveront leur lien mais leur type IA deviendra vide.`
    )) {
      return;
    }

    const { error } = await supabase
      .from('ai_business_types')
      .delete()
      .eq('id', type.id);

    if (error) {
      console.error('Erreur suppression type IA:', error);
      alert(`Impossible de supprimer le type : ${friendlyError(error)}`);
      return;
    }

    await reload();
  };

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">
            Intelligence artificielle
          </p>

          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">
            {view === 'engine' ? 'Moteur IA global' : 'Prompts et comportements métier'}
          </h2>

          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#2B1A12]/70">
            {view === 'engine'
              ? 'Configure le fournisseur, le modèle et les paramètres partagés par les fonctionnalités IA compatibles.'
              : 'Gère les prompts des promotions et les comportements métier attribués à chaque type d’établissement.'}
          </p>
        </div>

        {view === 'prompts' && (
          <button
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] transition hover:bg-[#FBF7F0]"
          >
            <Plus size={16} />
            Nouveau type
          </button>
        )}
      </div>

      {view === 'prompts' && (
      <div className="mb-6 rounded-2xl border border-[#4A2C1D]/20 bg-[#FBF7F0] p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">
              Génération des promotions
            </p>
            <h3 className="mt-1 font-display text-2xl text-[#4A2C1D]">
              Prompt IA des visuels promotionnels
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[#2B1A12]/70">
              C’est ici que l’administrateur définit les instructions utilisées par l’IA
              pour créer les images des promotions. Le responsable ne peut pas modifier ce prompt.
            </p>
          </div>
          <span className="rounded-full bg-[#FBF7F0]/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#4A2C1D]">
            Admin uniquement
          </span>
        </div>

        <div className="mt-5">
          <textarea
            value={promotionPrompt}
            onChange={(e) => setPromotionPrompt(e.target.value)}
            rows={10}
            placeholder="Décris le style visuel, la direction artistique, les règles de texte dans l’image et les contraintes à respecter..."
            className="w-full resize-y rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm leading-6 outline-none focus:border-[#E6D9C4]"
          />
        </div>

        <div className="mt-4 flex justify-end">
          <button
            onClick={savePromotionPrompt}
            disabled={promotionPromptSaving}
            className="rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] disabled:opacity-50"
          >
            {promotionPromptSaving ? 'Enregistrement...' : 'Enregistrer le prompt promotions'}
          </button>
        </div>
      </div>

      )}

      {view === 'engine' && (
      <div className="mb-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">Moteur IA global</p><h3 className="mt-1 text-xl font-semibold text-[#4A2C1D]">Provider et modèle utilisés par l’analyse</h3></div><span className={`rounded-full px-3 py-1 text-[10px] font-semibold ${aiSettings.enabled ? 'bg-[#FBF7F0] text-[#4A2C1D]' : 'bg-[#FBF7F0] text-[#4A2C1D]'}`}>{aiSettings.enabled ? 'IA ACTIVE' : 'IA DÉSACTIVÉE'}</span></div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="block"><span className="mb-1 block text-xs font-semibold">Provider / moteur</span><select value={String(aiSettings.provider ?? 'openai').toLowerCase()} onChange={e=>setAISettings((v:any)=>({...v,provider:e.target.value}))} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"><option value="openai">OpenAI</option></select><span className="mt-1 block text-xs text-[#2B1A12]/65">Les fonctionnalités IA connectées à ce moteur utilisent actuellement OpenAI.</span></label>
          <label className="block"><span className="mb-1 block text-xs font-semibold">Modèle</span><input value={aiSettings.model ?? ''} onChange={e=>setAISettings((v:any)=>({...v,model:e.target.value}))} placeholder="gpt-5.6-luna" className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>
          <label className="block"><span className="mb-1 block text-xs font-semibold">Température</span><input type="number" min="0" max="2" step="0.1" value={aiSettings.temperature ?? 0.2} onChange={e=>setAISettings((v:any)=>({...v,temperature:Number(e.target.value)}))} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>
          <label className="block"><span className="mb-1 block text-xs font-semibold">Max output tokens</span><input type="number" value={aiSettings.max_output_tokens ?? 4000} onChange={e=>setAISettings((v:any)=>({...v,max_output_tokens:Number(e.target.value)}))} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>
          <label className="block md:col-span-2"><span className="mb-1 block text-xs font-semibold">Clé API <span className="font-normal text-[#2B1A12]/60">{aiSettings.has_api_key ? '— une clé est déjà enregistrée, vide pour la conserver' : '— aucune clé enregistrée'}</span></span><input type="password" value={aiApiKey} onChange={e=>setAIApiKey(e.target.value)} autoComplete="new-password" className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"/></label>
          <label className="flex items-center gap-3 rounded-xl bg-[#FBF7F0] p-4 md:col-span-2"><input type="checkbox" checked={!!aiSettings.enabled} onChange={e=>setAISettings((v:any)=>({...v,enabled:e.target.checked}))}/><span><strong className="block text-sm text-[#4A2C1D]">Activer l’IA</strong><span className="text-xs text-[#2B1A12]/65">Le moteur global alimente les fonctionnalités IA compatibles de KELYANI, y compris les réponses Google Business.</span></span></label>
          <label className="block md:col-span-2"><span className="mb-1 block text-xs font-semibold">Instructions système globales</span><textarea rows={5} value={aiSettings.system_instructions ?? ''} onChange={e=>setAISettings((v:any)=>({...v,system_instructions:e.target.value}))} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm leading-6"/></label>
        </div>
        <div className="mt-5 flex justify-end"><button onClick={saveAISettings} disabled={aiSettingsSaving} className="rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12]">{aiSettingsSaving ? 'Enregistrement...' : 'Enregistrer le moteur IA'}</button></div>
      </div>

      )}

      {view === 'prompts' && (
        <>
      {showForm && (
        <div className="mb-6 rounded-2xl border border-[#4A2C1D]/20 bg-[#FBF7F0] p-6 shadow-sm">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">
                {editingId ? 'Modification' : 'Nouveau type'}
              </p>
              <h3 className="mt-1 font-display text-2xl text-[#4A2C1D]">
                {editingId ? 'Modifier le type IA' : 'Créer un type IA'}
              </h3>
            </div>

            <button
              onClick={resetForm}
              className="text-[#2B1A12]/65 hover:text-[#2B1A12]"
            >
              <X size={20} />
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-semibold">
                Nom du type
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Restaurant"
                className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold">
                Description
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex : Restaurants, cafés et lounges"
                className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm outline-none focus:border-[#E6D9C4]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-2 block text-xs font-semibold">
                Prompt métier de l’IA
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={9}
                placeholder="Décris comment l’IA doit analyser ce type d’établissement..."
                className="w-full resize-y rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm leading-6 outline-none focus:border-[#E6D9C4]"
              />
              <p className="mt-2 text-[11px] text-[#2B1A12]/60">
                Ce prompt reste dans l’espace Admin et sert de base métier à l’analyse.
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-[#FBF7F0] p-4 md:col-span-2">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-[#7A6556]"
              />
              <span>
                <span className="block text-sm font-semibold text-[#4A2C1D]">
                  Type actif
                </span>
                <span className="mt-1 block text-xs text-[#2B1A12]/65">
                  Un type désactivé ne sera pas proposé lors de l’attribution à un établissement.
                </span>
              </span>
            </label>
          </div>

          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={resetForm}
              disabled={saving}
              className="rounded-xl border border-[#E6D9C4]/10 px-5 py-3 text-sm font-medium"
            >
              Annuler
            </button>

            <button
              onClick={save}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-sm font-semibold text-[#2B1A12] disabled:opacity-50"
            >
              <Save size={16} />
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4">
        {businessTypes.map((type) => (
          <div
            key={type.id}
            className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 shadow-sm"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FBF7F0] text-[#4A2C1D]">
                    <Brain size={18} />
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-[#4A2C1D]">
                      {type.name}
                    </h3>
                    <p className="text-xs text-[#2B1A12]/65">
                      {type.description || 'Aucune description'}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-semibold ${
                      type.active
                        ? 'bg-[#FBF7F0] text-[#4A2C1D]'
                        : 'bg-[#FBF7F0] text-[#4A2C1D]'
                    }`}
                  >
                    {type.active ? 'ACTIF' : 'DÉSACTIVÉ'}
                  </span>
                </div>

                <div className="mt-4 rounded-xl bg-[#FBF7F0] p-4">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#2B1A12]/60">
                    Prompt métier
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-[#2B1A12]/80">
                    {type.ai_prompt}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  onClick={() => startEdit(type)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E6D9C4]/10 px-3 py-2 text-xs font-medium transition hover:bg-[#FBF7F0]"
                >
                  <Pencil size={14} />
                  Modifier
                </button>

                <button
                  onClick={() => toggleActive(type)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    type.active
                      ? 'border-[#E6D9C4] text-[#4A2C1D] hover:bg-[#FBF7F0]'
                      : 'border-[#E6D9C4] text-[#4A2C1D] hover:bg-[#FBF7F0]'
                  }`}
                >
                  <Power size={14} />
                  {type.active ? 'Désactiver' : 'Activer'}
                </button>

                <button
                  onClick={() => deleteType(type)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E6D9C4] px-3 py-2 text-xs font-medium text-[#4A2C1D] transition hover:bg-[#FBF7F0]"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        ))}

        {businessTypes.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#E6D9C4]/15 bg-[#FBF7F0] p-12 text-center">
            <Brain size={32} className="mx-auto text-[#2B1A12]/50" />
            <p className="mt-4 text-sm text-[#2B1A12]/70">
              Aucun type IA configuré.
            </p>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}

/* =========================================================
   RAPPORTS PDF
========================================================= */
function PDFReportsSection({ establishments }: { establishments: Establishment[] }) {
  const [selectedId, setSelectedId] = useState(establishments[0]?.id ?? '');
  const [period, setPeriod] = useState(30);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedId && establishments[0]) setSelectedId(establishments[0].id);
  }, [establishments, selectedId]);

  const selected = establishments.find((e) => e.id === selectedId);

  const printReport = async (kind: 'reviews'|'loyalty'|'team'|'analytics'|'complete') => {
    if (!selected) return alert('Sélectionne un établissement.');
    setLoading(true);

    const since = new Date();
    since.setDate(since.getDate() - period);

    const [{ data: reviews }, { data: tx }, { data: redemptions }, { data: staffRows }, { count: events }] = await Promise.all([
      supabase.from('reviews').select('rating,type,comment,status,created_at').eq('establishment_id', selected.id).gte('created_at', since.toISOString()).order('created_at', { ascending: false }),
      supabase.from('loyalty_transactions').select('amount,points,created_at').eq('establishment_id', selected.id).eq('type','EARN').gte('created_at', since.toISOString()),
      supabase.from('loyalty_redemptions').select('points_used,reward_cost_mad,created_at').eq('establishment_id', selected.id).gte('created_at', since.toISOString()),
      supabase.from('establishment_staff').select('role,active,created_at').eq('establishment_id', selected.id),
      supabase.from('analytics_events').select('id',{count:'exact',head:true}).eq('establishment_id', selected.id).gte('created_at', since.toISOString())
    ]);

    setLoading(false);

    const r = reviews ?? [];
    const t = tx ?? [];
    const red = redemptions ?? [];
    const team = staffRows ?? [];
    const avg = r.length ? (r.reduce((sum:any, x:any) => sum + Number(x.rating || 0), 0) / r.length).toFixed(1) : '—';
    const revenue = t.reduce((sum:any, x:any) => sum + Number(x.amount || 0), 0);
    const points = t.reduce((sum:any, x:any) => sum + Number(x.points || 0), 0);
    const rewardCost = red.reduce((sum:any, x:any) => sum + Number(x.reward_cost_mad || 0), 0);
    const positive = r.filter((x:any) => Number(x.rating) >= 4).length;
    const negative = r.filter((x:any) => Number(x.rating) <= 3).length;
    const title = kind === 'complete' ? 'Rapport de performance' : kind === 'reviews' ? 'Rapport réputation & avis' : kind === 'loyalty' ? 'Rapport fidélité' : kind === 'team' ? 'Rapport équipe' : 'Rapport analytics';
    const generatedAt = new Date();
    const periodLabel = `Du ${since.toLocaleDateString('fr-FR')} au ${generatedAt.toLocaleDateString('fr-FR')}`;

    const reportBlock = (heading:string, content:string) => `<section class="report-section"><div class="section-heading"><span></span><h2>${heading}</h2></div>${content}</section>`;
    const kpi = (label:string, value:string, note:string='') => `<div class="kpi"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div>${note ? `<div class="kpi-note">${note}</div>` : ''}</div>`;

    const reviewRows = r.slice(0, 80).map((x:any) => `
      <tr><td><span class="rating">${Number(x.rating).toFixed(0)}/5</span></td><td>${x.type === 'positive' ? '<span class="badge positive">Positif</span>' : '<span class="badge negative">À surveiller</span>'}</td><td>${new Date(x.created_at).toLocaleDateString('fr-FR')}</td><td>${escapeHtml(x.comment || 'Aucun commentaire')}</td></tr>
    `).join('');

    const reviewContent = `
      <div class="kpi-grid">
        ${kpi('Avis reçus', String(r.length), periodLabel)}
        ${kpi('Note moyenne', avg === '—' ? '—' : avg + ' / 5', 'Sur la période')}
        ${kpi('Avis positifs', String(positive), r.length ? Math.round(positive / r.length * 100) + '% du volume' : '')}
        ${kpi('À surveiller', String(negative), '3/5 ou moins')}
      </div>
      <div class="insight"><strong>Lecture de la période</strong><p>${r.length ? `L’établissement a reçu ${r.length} avis avec une note moyenne de ${avg}/5. ${positive} avis sont à 4/5 ou plus et ${negative} à 3/5 ou moins.` : 'Aucun avis enregistré sur la période sélectionnée.'}</p></div>
      ${reviewRows ? `<div class="table-wrap"><table><thead><tr><th>Note</th><th>Sentiment</th><th>Date</th><th>Commentaire</th></tr></thead><tbody>${reviewRows}</tbody></table></div>` : '<div class="empty">Aucun avis à afficher.</div>'}
    `;

    const loyaltyContent = `
      <div class="kpi-grid">
        ${kpi('CA fidélité', formatReportMad(revenue), 'Transactions EARN')}
        ${kpi('Transactions', String(t.length))}
        ${kpi('Points générés', points.toLocaleString('fr-FR'))}
        ${kpi('Récompenses utilisées', String(red.length))}
        ${kpi('Coût récompenses', formatReportMad(rewardCost))}
      </div>
      <div class="insight"><strong>Programme fidélité</strong><p>${t.length ? `Le programme a généré ${points.toLocaleString('fr-FR')} points sur ${t.length} transactions, pour ${formatReportMad(revenue)} de montant associé.` : 'Aucune transaction fidélité enregistrée sur la période sélectionnée.'}</p></div>
    `;

    const teamContent = `
      <div class="kpi-grid">
        ${kpi('Membres', String(team.length))}
        ${kpi('Actifs', String(team.filter((x:any)=>x.active).length))}
        ${kpi('Responsables', String(team.filter((x:any)=>x.role === 'MANAGER').length))}
        ${kpi('Staff', String(team.filter((x:any)=>x.role === 'STAFF').length))}
      </div>
    `;

    const analyticsContent = `
      <div class="kpi-grid">${kpi('Événements', String(events ?? 0), 'Analytics')}${kpi('Période', period + ' jours')}${kpi('Début', since.toLocaleDateString('fr-FR'))}${kpi('Fin', generatedAt.toLocaleDateString('fr-FR'))}</div>
      <div class="insight"><strong>Activité mesurée</strong><p>${events ?? 0} événements analytics ont été enregistrés sur la période sélectionnée.</p></div>
    `;

    let body = '';
    if (kind === 'reviews') body = reportBlock('Réputation & avis', reviewContent);
    if (kind === 'loyalty') body = reportBlock('Fidélité', loyaltyContent);
    if (kind === 'team') body = reportBlock('Équipe', teamContent);
    if (kind === 'analytics') body = reportBlock('Analytics', analyticsContent);
    if (kind === 'complete') body = reportBlock('Réputation & avis', reviewContent) + reportBlock('Fidélité', loyaltyContent) + reportBlock('Équipe', teamContent) + reportBlock('Analytics', analyticsContent);

    const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(title)} — ${escapeHtml(selected.name)}</title>
<style>
@page{size:A4;margin:16mm 15mm 18mm}
*{box-sizing:border-box}body{margin:0;background:#fff;color:#2B1A12;font-family:Inter,Arial,Helvetica,sans-serif;font-size:11px;line-height:1.55}
.page{max-width:800px;margin:auto}.cover{padding:0 0 26px;border-bottom:2px solid #D8C7AE;margin-bottom:24px}
.brand{display:flex;justify-content:space-between;align-items:center;padding:8px 0 22px;border-bottom:1px solid #E6D9C4}
.brand-logo{display:flex;align-items:center}.brand-logo img{display:block;width:150px;height:auto;max-height:42px;object-fit:contain;object-position:left center}
.doc-type{font-size:9px;text-transform:uppercase;letter-spacing:2px;color:#7A6556;font-weight:700}
h1{font-size:31px;line-height:1.08;letter-spacing:-1.2px;margin:28px 0 8px;color:#7A6556} .subtitle{font-size:13px;color:#7A6556;margin:0}
.meta{display:flex;gap:24px;flex-wrap:wrap;margin-top:20px;color:#7A6556;font-size:10px}.meta strong{display:block;color:#7A6556;font-size:11px;margin-bottom:2px}
.report-section{margin-top:28px;break-inside:auto}.section-heading{display:flex;align-items:center;gap:9px;border-bottom:1px solid #E6D9C4;padding-bottom:9px;margin-bottom:13px}.section-heading span{width:4px;height:20px;border-radius:4px;background:#4A2C1D}.section-heading h2{font-size:18px;color:#7A6556;margin:0}
.kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:12px 0}.kpi{border:1px solid #E6D9C4;border-radius:10px;padding:12px;background:#FBF7F0;min-height:76px}.kpi-label{font-size:8px;text-transform:uppercase;letter-spacing:1px;color:#7A6556;font-weight:700}.kpi-value{font-size:19px;font-weight:800;color:#7A6556;margin-top:5px}.kpi-note{font-size:8px;color:#7A6556;margin-top:2px}
.insight{border-left:3px solid #4A2C1D;background:#FBF7F0;padding:12px 14px;margin:15px 0;border-radius:0 8px 8px 0}.insight strong{color:#7A6556}.insight p{margin:3px 0 0;color:#7A6556}
.table-wrap{border:1px solid #E6D9C4;border-radius:10px;overflow:hidden;margin-top:15px}table{width:100%;border-collapse:collapse}th{background:#E6D9C4;color:#2B1A12;text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.7px;padding:8px}td{padding:8px;border-bottom:1px solid #E6D9C4;font-size:9px;vertical-align:top}tr:last-child td{border-bottom:0}.rating{font-weight:800;color:#7A6556}.badge{display:inline-block;padding:2px 6px;border-radius:99px;font-size:8px;font-weight:700}.positive{background:#FBF7F0;color:#7A6556}.negative{background:#FBF7F0;color:#7A6556}.empty{text-align:center;border:1px dashed #E6D9C4;padding:20px;color:#7A6556;border-radius:9px}
.footer{margin-top:35px;padding-top:12px;border-top:1px solid #E6D9C4;display:flex;justify-content:space-between;color:#7A6556;font-size:8px}.conf{color:#7A6556;font-weight:700}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{display:none!important}.report-section{break-inside:auto}.table-wrap{break-inside:auto}thead{display:table-header-group}}
</style></head><body><div class="page">
<div class="cover"><div class="brand"><div class="brand-logo"><img src="/kelyani-official-app-icon.webp" alt="KELYANI"></div><div class="doc-type">Rapport de performance</div></div>
<h1>${escapeHtml(title)}</h1><p class="subtitle">${escapeHtml(selected.name)}</p>
<div class="meta"><div><strong>Période</strong>${escapeHtml(periodLabel)}</div><div><strong>Généré le</strong>${generatedAt.toLocaleString('fr-FR')}</div><div><strong>Document</strong>Confidentiel</div></div></div>
${body}
<div class="footer"><span><img src="/kelyani-official-app-icon.webp" alt="KELYANI" style="height:18px;width:auto;object-fit:contain;display:block" /></span><span class="conf">${escapeHtml(selected.name)} · Document confidentiel</span></div>
</div></body></html>`;

    const win = window.open('', '_blank', 'width=1000,height=900');
    if (!win) return alert('Autorise les fenêtres popup pour générer le PDF.');
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 350);
  };

  return (
    <div>
      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Reporting</p>
        <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Rapports PDF</h2>
        <p className="mt-2 max-w-2xl text-sm text-[#2B1A12]/70">Générez des rapports structurés avec en-tête, indicateurs, tableaux et synthèse pour chaque établissement.</p>
      </div>
      <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block"><span className="mb-2 block text-xs font-semibold">Établissement</span><select value={selectedId} onChange={e=>setSelectedId(e.target.value)} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm">{establishments.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
          <label className="block"><span className="mb-2 block text-xs font-semibold">Période</span><select value={period} onChange={e=>setPeriod(Number(e.target.value))} className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-sm"><option value={7}>7 jours</option><option value={15}>15 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option><option value={180}>180 jours</option><option value={365}>365 jours</option></select></label>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([['reviews','Avis & réputation'],['loyalty','Fidélité'],['team','Équipe'],['analytics','Analytics'],['complete','Rapport complet']] as const).map(([id,label])=><button key={id} onClick={()=>printReport(id)} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-xs font-semibold text-[#4A2C1D] hover:bg-[#FBF7F0] disabled:opacity-40"><Printer size={15}/>{loading?'Préparation…':label}</button>)}
        </div>
        <p className="mt-5 text-[11px] text-[#2B1A12]/60">Le rapport s’ouvre dans une page imprimable A4 : choisissez « Enregistrer au format PDF » dans l’impression du navigateur.</p>
      </div>
    </div>
  );
}

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char] as string)); }
function formatReportMad(value: number) { return `${value.toLocaleString('fr-FR',{minimumFractionDigits:0,maximumFractionDigits:0})} DH`; }

/* =========================================================
   EMPTY
========================================================= */

function EmptyStaff({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Users;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-12 text-center shadow-sm">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#FBF7F0]/10 text-[#4A2C1D]">
        <Icon size={25} />
      </div>

      <h3 className="mt-5 text-base font-semibold">
        {title}
      </h3>

      <p className="mx-auto mt-2 max-w-md text-sm text-[#2B1A12]/70">
        {description}
      </p>
    </div>
  );
}


/* =========================================================
   BILLING
========================================================= */

function BillingSection({
  establishments,
  billing,
  reload,
}: {
  establishments: Establishment[];
  billing: BillingSnapshot;
  reload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [plan, setPlan] = useState('all');
  const [editingPlan, setEditingPlan] = useState<BillingPlan | null>(null);
  const [showPlanEditor, setShowPlanEditor] = useState(false);
  const [planForm, setPlanForm] = useState({ name: '', price_mad: '', interval: 'month', features: '' });
  const [savingPlan, setSavingPlan] = useState(false);
  const [assignmentEstablishmentId, setAssignmentEstablishmentId] = useState('');
  const [assignmentPlanId, setAssignmentPlanId] = useState('');
  const [assignmentStatus, setAssignmentStatus] = useState<'active' | 'trial'>('active');
  const [assignmentTrialDays, setAssignmentTrialDays] = useState('14');
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [editingSubscription, setEditingSubscription] = useState<BillingSubscription | null>(null);
  const [subscriptionForm, setSubscriptionForm] = useState({
    planId: '',
    status: 'active' as 'active' | 'trial' | 'past_due' | 'unpaid' | 'canceled',
    trialDays: '14',
    startedAt: '',
    periodEnd: '',
  });

  const openPlanEditor = (value?: BillingPlan) => {
    setEditingPlan(value ?? null);
    setShowPlanEditor(true);
    setPlanForm({
      name: value?.name ?? '',
      price_mad: value ? String(value.price_mad) : '',
      interval: value?.interval ?? 'month',
      features: (value?.features ?? []).join('\n'),
    });
  };

  const savePlan = async () => {
    const name = planForm.name.trim();
    const price = Number(planForm.price_mad);
    const features = planForm.features.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!name) return alert('Le nom du plan est obligatoire.');
    if (!Number.isFinite(price) || price < 0) return alert('Le prix doit être un montant valide.');
    setSavingPlan(true);
    const payload = { name, price_mad: price, interval: planForm.interval, features };
    const result = editingPlan
      ? await supabase.from('subscription_plans').update(payload).eq('id', editingPlan.id)
      : await supabase.from('subscription_plans').insert({ ...payload, active: true });
    setSavingPlan(false);
    if (result.error) return alert(`Impossible d'enregistrer le plan : ${friendlyError(result.error)}`);
    setEditingPlan(null);
    setShowPlanEditor(false);
    setPlanForm({ name: '', price_mad: '', interval: 'month', features: '' });
    await reload();
  };

  const togglePlanActive = async (value: BillingPlan) => {
    const { error } = await supabase.from('subscription_plans').update({ active: !value.active }).eq('id', value.id);
    if (error) return alert(`Impossible de modifier le plan : ${friendlyError(error)}`);
    await reload();
  };

  const deletePlan = async (value: BillingPlan) => {
    const used = billing.subscriptions.some((sub) => sub.plan_id === value.id);
    if (used) return alert('Ce plan est utilisé par un abonnement. Désactive-le plutôt que de le supprimer.');
    if (!confirm(`Supprimer le plan « ${value.name} » ?`)) return;
    const { error } = await supabase.from('subscription_plans').delete().eq('id', value.id);
    if (error) return alert(`Impossible de supprimer le plan : ${friendlyError(error)}`);
    await reload();
  };

  const toLocalDateTimeInput = (value: string | null) => {
    if (!value) return '';
    const date = new Date(value);
    const pad = (part: number) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const toIsoDate = (value: string) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  };

  const openSubscriptionEditor = (subscription: BillingSubscription) => {
    setEditingSubscription(subscription);
    setSubscriptionForm({
      planId: subscription.plan_id,
      status: ['active', 'trial', 'past_due', 'unpaid', 'canceled'].includes(subscription.status)
        ? subscription.status as 'active' | 'trial' | 'past_due' | 'unpaid' | 'canceled'
        : 'active',
      trialDays: String(Math.max(1, subscription.trial_days || 14)),
      startedAt: toLocalDateTimeInput(subscription.started_at),
      periodEnd: toLocalDateTimeInput(subscription.current_period_end),
    });
  };

  const closeSubscriptionEditor = () => {
    if (savingAssignment) return;
    setEditingSubscription(null);
  };

  const assignSubscription = async () => {
    if (!assignmentEstablishmentId || !assignmentPlanId) {
      return alert('Sélectionnez un établissement et un pack.');
    }

    const selectedPlan = billing.plans.find((item) => item.id === assignmentPlanId);
    if (!selectedPlan) return alert('Pack introuvable.');

    setSavingAssignment(true);
    const { error } = await supabase.rpc('assign_subscription_to_establishment', {
      p_establishment_id: assignmentEstablishmentId,
      p_plan_id: assignmentPlanId,
      p_status: assignmentStatus,
      p_trial_days: assignmentStatus === 'trial' ? Math.max(1, Number(assignmentTrialDays) || 14) : 0,
    });
    setSavingAssignment(false);

    if (error) {
      return alert(`Impossible d'attribuer le pack : ${friendlyError(error)}`);
    }

    await reload();
    alert(`Le pack « ${selectedPlan.name} » a été attribué à l'établissement.`);
  };

  const saveSubscriptionEdit = async () => {
    if (!editingSubscription || !subscriptionForm.planId) {
      return alert('Sélectionnez un pack.');
    }

    const selectedPlan = billing.plans.find((item) => item.id === subscriptionForm.planId);
    if (!selectedPlan) return alert('Pack introuvable.');

    const startedAt = toIsoDate(subscriptionForm.startedAt);
    const periodEnd = toIsoDate(subscriptionForm.periodEnd);
    if (!startedAt || !periodEnd) {
      return alert('La date de début et la date de fin sont obligatoires.');
    }

    if (new Date(periodEnd).getTime() <= new Date(startedAt).getTime()) {
      return alert('La date de fin doit être postérieure à la date de début.');
    }

    const trialDays = subscriptionForm.status === 'trial'
      ? Math.max(1, Number(subscriptionForm.trialDays) || 14)
      : 0;

    setSavingAssignment(true);
    const { error } = await supabase.rpc('assign_subscription_to_establishment', {
      p_establishment_id: editingSubscription.establishment_id,
      p_plan_id: subscriptionForm.planId,
      p_status: subscriptionForm.status,
      p_trial_days: trialDays,
      p_started_at: startedAt,
      p_period_end: periodEnd,
    });
    setSavingAssignment(false);

    if (error) {
      return alert(`Impossible de modifier l'abonnement : ${friendlyError(error)}`);
    }

    await reload();
    setEditingSubscription(null);
    alert(`L'abonnement de « ${establishmentMap.get(editingSubscription.establishment_id)?.name ?? 'cet établissement'} » a été mis à jour.`);
  };

  const establishmentMap = useMemo(
    () => new Map(establishments.map((e) => [e.id, e])),
    [establishments]
  );

  const filtered = billing.subscriptions.filter((sub) => {
    const e = establishmentMap.get(sub.establishment_id);
    const nameMatch = !search.trim() || e?.name.toLowerCase().includes(search.trim().toLowerCase());
    const statusMatch = status === 'all' || sub.status === status;
    const planMatch = plan === 'all' || sub.plan_id === plan;
    return nameMatch && statusMatch && planMatch;
  });

  const formatDate = (value: string | null) =>
    value ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value)) : '—';

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Business</p>
          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Abonnements & facturation</h2>
          <p className="mt-2 text-sm text-[#2B1A12]/70">Pilotez les plans, abonnements, paiements et échéances de vos commerces clients.</p>
        </div>
        <button onClick={reload} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-3 text-xs font-semibold">Actualiser</button>
      </div>

      {!billing.available ? (
        <div className="mb-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 text-sm text-[#4A2C1D]">
          <strong>Module facturation non configuré.</strong> Les tables d’abonnement doivent être présentes dans Supabase pour activer le suivi réel.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={WalletCards} label="MRR" value={billing.available ? `${billing.mrr.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} MAD` : '—'} />
        <StatCard icon={CreditCard} label="Plans actifs" value={billing.available ? billing.plans.filter((p) => p.active).length : '—'} />
        <StatCard icon={AlertTriangle} label="Paiements échoués" value={billing.available ? billing.failedPayments : '—'} />
        <StatCard icon={CalendarDays} label="Renouvellements < 30 j." value={billing.available ? billing.upcomingRenewals : '—'} />
      </div>

      <div className="mt-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-3 text-[#2B1A12]/55" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un commerce..." className="w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#E6D9C4]" />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm">
            <option value="all">Tous les statuts</option>
            <option value="active">Actif</option>
            <option value="trial">Essai</option>
            <option value="past_due">En retard</option>
            <option value="unpaid">Impayé</option>
            <option value="canceled">Annulé</option>
          </select>
          <select value={plan} onChange={(e) => setPlan(e.target.value)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm">
            <option value="all">Tous les plans</option>
            {billing.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <h3 className="text-sm font-semibold">Attribuer un pack à un établissement</h3>
            <p className="mt-1 text-xs text-[#2B1A12]/70">Le pack devient immédiatement le pack actif de l’établissement. En période d’essai, l’interface responsable conserve le thème standard.</p>
          </div>
          <span className="rounded-full bg-[#FBF7F0]/5 px-3 py-1.5 text-[10px] font-semibold text-[#4A2C1D]">Admin uniquement</span>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-[1.3fr_1fr_.8fr_.7fr_auto]">
          <select value={assignmentEstablishmentId} onChange={(e) => setAssignmentEstablishmentId(e.target.value)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm outline-none focus:border-[#E6D9C4]">
            <option value="">Établissement</option>
            {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <select value={assignmentPlanId} onChange={(e) => setAssignmentPlanId(e.target.value)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm outline-none focus:border-[#E6D9C4]">
            <option value="">Pack</option>
            {billing.plans.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name} · {Number(item.price_mad).toLocaleString('fr-FR')} MAD</option>)}
          </select>
          <select value={assignmentStatus} onChange={(e) => setAssignmentStatus(e.target.value as 'active' | 'trial')} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm outline-none focus:border-[#E6D9C4]">
            <option value="active">Actif</option>
            <option value="trial">Essai</option>
          </select>
          <input type="number" min="1" max="90" value={assignmentTrialDays} onChange={(e) => setAssignmentTrialDays(e.target.value)} disabled={assignmentStatus !== 'trial'} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm outline-none disabled:opacity-40" placeholder="Jours essai" />
          <button type="button" onClick={assignSubscription} disabled={savingAssignment} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50">
            <CheckCircle2 size={14} /> {savingAssignment ? 'Attribution…' : 'Attribuer'}
          </button>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-sm">
        <div className="grid min-w-[760px] grid-cols-[1.5fr_1fr_.8fr_1fr_1fr] gap-4 border-b border-[#E6D9C4] px-5 py-4 text-[10px] font-semibold uppercase tracking-wider text-[#2B1A12]/60">
          <span>Commerce</span><span>Plan</span><span>Statut</span><span>MRR</span><span>Échéance</span>
        </div>
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#2B1A12]/65">Aucun abonnement correspondant.</div>
        ) : (
          filtered.map((sub) => {
            const e = establishmentMap.get(sub.establishment_id);
            return (
              <div key={sub.id} className="grid min-w-[900px] grid-cols-[1.35fr_1fr_.8fr_1fr_1fr_auto] items-center gap-4 border-b border-[#E6D9C4] px-5 py-4 text-sm last:border-0">
                <div><p className="font-semibold">{e?.name ?? 'Établissement supprimé'}</p><p className="text-xs text-[#2B1A12]/60">{e?.city ?? 'Ville non définie'}</p></div>
                <span>{sub.plan?.name ?? '—'}</span>
                <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold ${sub.status === 'active' ? 'bg-[#FBF7F0] text-[#4A2C1D]' : sub.status === 'trial' ? 'bg-[#FBF7F0] text-[#4A2C1D]' : 'bg-[#FBF7F0] text-[#7A6556]'}`}>{sub.status}</span>
                <span className="font-semibold">{Number(sub.plan?.price_mad ?? 0).toLocaleString('fr-FR')} MAD</span>
                <span className="text-[#2B1A12]/70">{formatDate(sub.current_period_end)}</span>
                <button type="button" onClick={() => openSubscriptionEditor(sub)} className="rounded-lg border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2 text-[11px] font-semibold text-[#4A2C1D] transition hover:border-[#4A2C1D] hover:bg-[#FBF7F0]">
                  Modifier
                </button>
              </div>
            );
          })
        )}
      </div>

      {editingSubscription ? (
        <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#FBF7F0]/50 p-4 backdrop-blur-sm sm:p-8">
          <div className="mx-auto min-h-full max-w-4xl flex items-center">
            <div className="w-full overflow-hidden rounded-3xl bg-[#FBF7F0] shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-[#E6D9C4]/10 bg-[#FBF7F0] px-6 py-5 sm:px-8">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Gestion abonnement</p>
                  <h3 className="mt-1 font-display text-2xl text-[#4A2C1D]">Modifier l’abonnement</h3>
                  <p className="mt-1 text-xs text-[#2B1A12]/70">
                    {establishmentMap.get(editingSubscription.establishment_id)?.name ?? 'Établissement'}
                  </p>
                </div>
                <button type="button" onClick={closeSubscriptionEditor} className="grid h-10 w-10 place-items-center rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] text-[#2B1A12]/75 hover:bg-[#FBF7F0]" aria-label="Fermer">
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 sm:p-8">
                <div className="grid gap-5 md:grid-cols-2">
                  <label className="text-xs font-semibold">
                    Pack
                    <select
                      value={subscriptionForm.planId}
                      onChange={(e) => setSubscriptionForm((v) => ({ ...v, planId: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal outline-none focus:border-[#E6D9C4]"
                    >
                      {billing.plans.filter((item) => item.active || item.id === subscriptionForm.planId).map((item) => (
                        <option key={item.id} value={item.id}>{item.name} · {Number(item.price_mad).toLocaleString('fr-FR')} MAD/{item.interval === 'year' ? 'an' : 'mois'}</option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-semibold">
                    Statut
                    <select
                      value={subscriptionForm.status}
                      onChange={(e) => setSubscriptionForm((v) => ({ ...v, status: e.target.value as typeof v.status }))}
                      className="mt-2 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal outline-none focus:border-[#E6D9C4]"
                    >
                      <option value="active">Actif</option>
                      <option value="trial">Période d’essai</option>
                      <option value="past_due">Paiement en retard</option>
                      <option value="unpaid">Impayé</option>
                      <option value="canceled">Annulé</option>
                    </select>
                  </label>

                  <label className="text-xs font-semibold">
                    Date de début
                    <input
                      type="datetime-local"
                      value={subscriptionForm.startedAt}
                      onChange={(e) => setSubscriptionForm((v) => ({ ...v, startedAt: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal outline-none focus:border-[#E6D9C4]"
                    />
                  </label>

                  <label className="text-xs font-semibold">
                    Date de fin / échéance
                    <input
                      type="datetime-local"
                      value={subscriptionForm.periodEnd}
                      onChange={(e) => setSubscriptionForm((v) => ({ ...v, periodEnd: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal outline-none focus:border-[#E6D9C4]"
                    />
                  </label>

                  <label className="text-xs font-semibold">
                    Durée de l’essai
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={subscriptionForm.trialDays}
                      onChange={(e) => setSubscriptionForm((v) => ({ ...v, trialDays: e.target.value }))}
                      disabled={subscriptionForm.status !== 'trial'}
                      className="mt-2 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal outline-none focus:border-[#E6D9C4] disabled:bg-[#FBF7F0]/5 disabled:text-[#2B1A12]/55"
                    />
                    <span className="mt-1 block text-[10px] font-normal text-[#2B1A12]/65">Utilisé lorsque le statut est « Période d’essai ».</span>
                  </label>

                  <div className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-4">
                    <p className="text-xs font-semibold">Prolonger rapidement l’échéance</p>
                    <p className="mt-1 text-[10px] text-[#2B1A12]/65">Ajoute des jours à la date de fin actuelle.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[7, 30, 90].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => {
                            const current = subscriptionForm.periodEnd ? new Date(subscriptionForm.periodEnd) : new Date();
                            current.setDate(current.getDate() + days);
                            setSubscriptionForm((v) => ({ ...v, periodEnd: toLocalDateTimeInput(current.toISOString()) }));
                          }}
                          className="rounded-lg border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2 text-[11px] font-semibold text-[#4A2C1D] hover:border-[#4A2C1D] hover:bg-[#FBF7F0]"
                        >
                          +{days} jours
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl border border-[#4A2C1D]/20 bg-[#FBF7F0] p-4 text-xs text-[#2B1A12]/80">
                  <strong className="text-[#2B1A12]">Modification immédiate :</strong> le responsable verra le nouveau pack et les nouvelles dates dès que son abonnement sera rechargé. Les fonctionnalités restent déterminées par le pack sélectionné.
                </div>

                <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button type="button" onClick={closeSubscriptionEditor} disabled={savingAssignment} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-5 py-3 text-xs font-semibold disabled:opacity-50">
                    Annuler
                  </button>
                  <button type="button" onClick={saveSubscriptionEdit} disabled={savingAssignment} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FBF7F0] px-5 py-3 text-xs font-semibold text-[#2B1A12] disabled:opacity-50">
                    <Save size={14} />
                    {savingAssignment ? 'Enregistrement…' : 'Enregistrer les modifications'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-8 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h3 className="text-sm font-semibold">Plans & fonctionnalités</h3>
            <p className="mt-1 text-xs text-[#2B1A12]/70">Crée, modifie les prix et définis précisément ce que chaque abonnement inclut.</p>
          </div>
          <button onClick={() => openPlanEditor()} className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12]"><Plus size={14} /> Nouveau plan</button>
        </div>

        {showPlanEditor ? (
          <div className="mt-5 rounded-2xl border border-[#E6D9C4]/10 bg-[#FBF7F0] p-5">
            <div className="grid gap-4 md:grid-cols-3">
              <label className="text-xs font-semibold">Nom du plan<input value={planForm.name} onChange={(e) => setPlanForm((v) => ({ ...v, name: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm font-normal outline-none focus:border-[#E6D9C4]" placeholder="Premium" /></label>
              <label className="text-xs font-semibold">Prix (MAD)<input type="number" min="0" value={planForm.price_mad} onChange={(e) => setPlanForm((v) => ({ ...v, price_mad: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm font-normal outline-none focus:border-[#E6D9C4]" placeholder="499" /></label>
              <label className="text-xs font-semibold">Facturation<select value={planForm.interval} onChange={(e) => setPlanForm((v) => ({ ...v, interval: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2.5 text-sm font-normal"><option value="month">Mensuelle</option><option value="year">Annuelle</option></select></label>
            </div>
            <label className="mt-4 block text-xs font-semibold">Fonctionnalités incluses <span className="font-normal text-[#2B1A12]/65">(une fonctionnalité par ligne)</span>
              <textarea rows={6} value={planForm.features} onChange={(e) => setPlanForm((v) => ({ ...v, features: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-3 text-sm font-normal outline-none focus:border-[#E6D9C4]" placeholder={"Page publique\nAvis & réputation\nFidélité\nMenu\nPromotions\nAnalytics\nAssistant IA"} />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => { setEditingPlan(null); setShowPlanEditor(false); setPlanForm({ name: '', price_mad: '', interval: 'month', features: '' }); }} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold">Annuler</button>
              <button onClick={savePlan} disabled={savingPlan} className="inline-flex items-center gap-2 rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50"><Save size={14} /> {savingPlan ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          </div>
        ) : null}

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {billing.plans.map((p) => (
            <div key={p.id} className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
              <div className="flex items-start justify-between gap-3"><div><strong className="text-[#4A2C1D]">{p.name}</strong><p className="mt-1 text-xs text-[#2B1A12]/65">{p.interval === 'year' ? 'Annuel' : 'Mensuel'} · {p.active ? 'Actif' : 'Inactif'}</p></div><span className="text-lg font-semibold">{Number(p.price_mad).toLocaleString('fr-FR')} MAD</span></div>
              <div className="mt-4 space-y-1.5">{(p.features ?? []).length ? (p.features ?? []).map((feature) => <div key={feature} className="flex gap-2 text-xs text-[#2B1A12]/80"><span className="text-[#4A2C1D]">✓</span>{feature}</div>) : <p className="text-xs text-[#2B1A12]/60">Aucune fonctionnalité définie.</p>}</div>
              <div className="mt-5 flex gap-2">
                <button onClick={() => openPlanEditor(p)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2 text-xs font-semibold"><Pencil size={13} /> Modifier</button>
                <button onClick={() => togglePlanActive(p)} className="rounded-xl border border-[#E6D9C4]/10 bg-[#FBF7F0] px-3 py-2 text-xs font-semibold">{p.active ? 'Désactiver' : 'Activer'}</button>
                <button onClick={() => deletePlan(p)} title="Supprimer" className="rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] px-3 py-2 text-[#4A2C1D]"><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function GoogleWalletStagingPanel() {
  const [walletCheck, setWalletCheck] = useState<{ status: 'idle' | 'loading' | 'ok' | 'error'; detail: string; checkedAt?: string }>({ status: 'idle', detail: '' });

  const runWalletCheck = async () => {
    setWalletCheck({ status: 'loading', detail: 'Vérification des secrets et de l’accès Google Wallet…' });
    try {
      const { data, error } = await supabase.functions.invoke('google-wallet-staging-check', { body: {} });
      if (error) throw new Error(friendlyError(error, 'Échec de l’appel Edge Function'));
      if (!data?.success) throw new Error(data?.error || 'La vérification Google Wallet a échoué');
      setWalletCheck({ status: 'ok', detail: data.message || 'Authentification et API Google Wallet accessibles.', checkedAt: new Date().toISOString() });
    } catch (error) {
      setWalletCheck({ status: 'error', detail: friendlyError(error, 'Erreur inconnue'), checkedAt: new Date().toISOString() });
    }
  };

  return (
    <div className="mb-6 rounded-3xl border border-[#D8C7AE]/40 bg-[#FBF7F0] p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2B1A12]/65">Google Wallet · Staging</p>
          <h3 className="mt-2 text-lg font-semibold text-[#2B1A12]">Test de connexion Google Wallet</h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-[#2B1A12]/70">Vérifie les secrets serveur, l’authentification du compte de service et l’accès à l’Issuer. Aucun pass ni donnée client n’est créé ou modifié.</p>
        </div>
        <button type="button" onClick={() => void runWalletCheck()} disabled={walletCheck.status === 'loading'} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-3 text-xs font-semibold text-[#2B1A12] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
          <RefreshCw size={14} className={walletCheck.status === 'loading' ? 'animate-spin' : ''} />
          {walletCheck.status === 'loading' ? 'Test en cours…' : 'Tester Google Wallet'}
        </button>
      </div>
      {walletCheck.status !== 'idle' && (
        <div className="mt-4 rounded-xl border border-[#D8C7AE] bg-[#F4EBDD] p-4 text-xs leading-5 text-[#2B1A12]/85">
          <div className="flex items-center gap-2 font-semibold">
            {walletCheck.status === 'ok' ? <CheckCircle2 size={15} /> : walletCheck.status === 'error' ? <AlertTriangle size={15} /> : <RefreshCw size={15} className="animate-spin" />}
            {walletCheck.status === 'ok' ? 'Connexion validée' : walletCheck.status === 'error' ? 'Test non validé' : 'Vérification en cours'}
          </div>
          <p className="mt-2 break-words">{walletCheck.detail}</p>
          {walletCheck.checkedAt && <p className="mt-2 text-[10px] opacity-60">Dernier test : {new Date(walletCheck.checkedAt).toLocaleString('fr-FR')}</p>}
        </div>
      )}
    </div>
  );
}
function SystemSection({
  billing,
  globalStats,
  establishments,
}: {
  billing: BillingSnapshot;
  globalStats: GlobalStats;
  establishments: Establishment[];
}) {
  const SystemMetric = ({ label, value }: { label: string; value: string | number }) => (
    <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5 shadow-sm">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#2B1A12]/60">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[#4A2C1D]">{value}</p>
    </div>
  );

  type CheckStatus = 'checking' | 'ok' | 'error';

  type Check = {
    label: string;
    status: CheckStatus;
    detail: string;
    icon: typeof ShieldCheck;
  };

  const [checks, setChecks] = useState<Check[]>([]);
  const [checking, setChecking] = useState(false);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const runChecks = async () => {
    setChecking(true);

    const next: Check[] = [
      { label: 'Base de données Supabase', status: 'checking', detail: 'Connexion en cours…', icon: ShieldCheck },
      { label: 'Session administrateur', status: 'checking', detail: 'Vérification en cours…', icon: LockKeyhole },
      { label: 'Configuration IA', status: 'checking', detail: 'Vérification en cours…', icon: Brain },
      { label: 'Fonction Analyse IA', status: 'checking', detail: 'Vérification du service…', icon: Activity },
      { label: 'Établissements', status: 'checking', detail: 'Vérification en cours…', icon: Building2 },
      { label: 'Analytics', status: 'checking', detail: 'Vérification en cours…', icon: TrendingUp },
      { label: 'Facturation', status: 'checking', detail: 'Vérification en cours…', icon: CreditCard },
    ];

    setChecks(next);

    try {
      const { error } = await supabase.from('establishments').select('id', { count: 'exact', head: true });
      next[0] = error
        ? { ...next[0], status: 'error', detail: error.message }
        : { ...next[0], status: 'ok', detail: 'Connexion Supabase opérationnelle' };
    } catch (error) {
      next[0] = { ...next[0], status: 'error', detail: friendlyError(error, 'Erreur inconnue') };
    }

    try {
      const { data, error } = await supabase.auth.getUser();
      next[1] = error || !data.user
        ? { ...next[1], status: 'error', detail: friendlyError(error, 'Aucune session administrateur active') }
        : { ...next[1], status: 'ok', detail: data.user.email ?? 'Session active' };
    } catch (error) {
      next[1] = { ...next[1], status: 'error', detail: friendlyError(error, 'Erreur inconnue') };
    }

    try {
      const { data, error } = await supabase.rpc('admin_get_ai_settings');
      const settings = Array.isArray(data) ? data[0] : data;
      next[2] = error
        ? { ...next[2], status: 'error', detail: error.message }
        : { ...next[2], status: settings ? 'ok' : 'error', detail: settings ? 'Configuration IA accessible' : 'Aucune configuration IA trouvée' };
    } catch (error) {
      next[2] = { ...next[2], status: 'error', detail: friendlyError(error, 'Erreur inconnue') };
    }

    try {
      const { data, error } = await supabase.functions.invoke('analyze-reviews', { body: { health_check: true } });
      if (error) {
        next[3] = { ...next[3], status: 'error', detail: error.message };
      } else if (data?.success === false && data?.error) {
        const noReviews = data.error.includes('Aucun avis');
        next[3] = { ...next[3], status: noReviews ? 'ok' : 'error', detail: noReviews ? 'Fonction accessible (aucun avis à analyser)' : data.error };
      } else {
        next[3] = { ...next[3], status: 'ok', detail: 'Fonction accessible' };
      }
    } catch (error) {
      next[3] = { ...next[3], status: 'error', detail: friendlyError(error, 'Fonction inaccessible') };
    }

    next[4] = {
      ...next[4],
      status: establishments.length > 0 ? 'ok' : 'error',
      detail: establishments.length > 0 ? `${establishments.length} établissement${establishments.length > 1 ? 's' : ''} chargé${establishments.length > 1 ? 's' : ''}` : 'Aucun établissement chargé',
    };
    try {
      const { count, error } = await supabase
        .from('analytics_events')
        .select('id', { count: 'exact', head: true });
      next[5] = error
        ? { ...next[5], status: 'error', detail: error.message }
        : { ...next[5], status: 'ok', detail: `${(count ?? 0).toLocaleString('fr-FR')} événements analytics accessibles` };
    } catch (error) {
      next[5] = { ...next[5], status: 'error', detail: friendlyError(error, 'Erreur inconnue') };
    }
    next[6] = {
      ...next[6],
      status: billing.available ? 'ok' : 'error',
      detail: billing.available ? `${billing.subscriptions.length} abonnement${billing.subscriptions.length > 1 ? 's' : ''} chargé${billing.subscriptions.length > 1 ? 's' : ''}` : 'Tables de facturation indisponibles ou non configurées',
    };
    setChecks(next);
    setLastChecked(new Date().toISOString());
    setChecking(false);
  };

  useEffect(() => {
    void runChecks();
  }, []);

  const okCount = checks.filter((check) => check.status === 'ok').length;
  const errorCount = checks.filter((check) => check.status === 'error').length;

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/50">Plateforme</p>
          <h2 className="font-display text-3xl text-[#4A2C1D] md:text-4xl">Supervision technique</h2>
          <p className="mt-2 max-w-2xl text-sm text-[#2B1A12]/70">Diagnostic en temps réel des services critiques accessibles depuis l’Admin.</p>
        </div>
        <button onClick={() => void runChecks()} disabled={checking} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FBF7F0] px-4 py-3 text-xs font-semibold text-[#2B1A12] disabled:cursor-not-allowed disabled:opacity-50">
          <RefreshCw size={14} className={checking ? 'animate-spin' : ''} />
          {checking ? 'Vérification…' : 'Relancer le diagnostic'}
        </button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <SystemMetric label="Contrôles OK" value={okCount} />
        <SystemMetric label="Erreurs" value={errorCount} />
        <SystemMetric label="Établissements" value={establishments.length} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {checks.map(({ label, status, detail, icon: Icon }) => (
          <div key={label} className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FBF7F0]/10 text-[#4A2C1D]"><Icon size={20} /></div>
              <span className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${
                status === 'ok' ? 'bg-[#FBF7F0] text-[#4A2C1D]' : status === 'error' ? 'bg-[#FBF7F0] text-[#4A2C1D]' : 'bg-[#FBF7F0] text-[#4A2C1D]'
              }`}>{status === 'ok' ? 'Opérationnel' : status === 'error' ? 'Erreur' : 'Vérification…'}</span>
            </div>
            <h3 className="mt-5 text-base font-semibold">{label}</h3>
            <p className="mt-2 break-words text-xs leading-5 text-[#2B1A12]/70">{detail}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-sm">
        <div className="flex items-center gap-3"><Filter size={17} className="text-[#4A2C1D]" /><h3 className="font-semibold">État global</h3></div>
        <div className="mt-4 rounded-xl bg-[#FBF7F0] p-4 text-sm">
          {errorCount === 0 && checks.length > 0 ? <span className="font-semibold text-[#4A2C1D]">Tous les contrôles exécutés sont opérationnels.</span> : <span className="font-semibold text-[#7A6556]">{errorCount} contrôle{errorCount > 1 ? 's' : ''} nécessite{errorCount > 1 ? 'nt' : ''} une vérification.</span>}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <SystemMetric label="Avis" value={globalStats.reviews} />
          <SystemMetric label="Événements" value={globalStats.analyticsEvents} />
          <SystemMetric label="Abonnements" value={billing.available ? billing.subscriptions.length : 0} />
        </div>
        <p className="mt-4 text-xs leading-5 text-[#2B1A12]/65">Dernier diagnostic : {lastChecked ? new Date(lastChecked).toLocaleString('fr-FR') : 'en cours'}. Les métriques d’uptime et de temps de chargement restent distinctes d’un diagnostic fonctionnel.</p>
      </div>
    </div>
  );
}