import { useEffect, useState } from 'react';
import { HeroScene } from '@/components/motion/HeroScene';
import {
  Star,
  Heart,
  BarChart3,
  Globe2,
  TrendingUp,
  UsersRound,
  MessageSquareText,
  ArrowRight,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useLanguage, type Language } from '@/contexts/LanguageContext';
import KelyaniMark from '@/components/brand/KelyaniMark';
import { friendlyError } from '@/lib/userError';

type LoginRole = 'admin' | 'responsible' | null;

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // L'accès administrateur n'est proposé qu'à l'adresse /login?admin.
  const showAdminAccess = searchParams.has('admin');
  const { user, role, loading } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [selectedRole, setSelectedRole] = useState<LoginRole>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    if (role === 'admin') navigate('/admin', { replace: true });
    if (role === 'responsible') navigate('/dashboard', { replace: true });
  }, [loading, user, role, navigate]);

  function selectRole(nextRole: LoginRole) {
    setError('');
    setEmail('');
    setPassword('');
    setSelectedRole(nextRole);
  }

  async function handleLogin() {
    setError('');
    if (!email.trim() || !password) {
      setError('Veuillez saisir votre email et votre mot de passe.');
      return;
    }

    setSaving(true);
    const { data, error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (loginError || !data.user) {
      setSaving(false);
      setError(friendlyError(loginError, 'Email ou mot de passe incorrect.'));
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setSaving(false);
      setError('Impossible de déterminer votre accès.');
      return;
    }

    if (selectedRole === 'admin' && profile.role !== 'admin') {
      await supabase.auth.signOut();
      setSaving(false);
      setError('Ce compte n’est pas un compte administrateur.');
      return;
    }

    if (selectedRole === 'responsible' && profile.role !== 'responsible') {
      await supabase.auth.signOut();
      setSaving(false);
      setError('Ce compte n’est pas un compte responsable.');
      return;
    }

    setSaving(false);
    if (profile.role === 'admin') navigate('/admin', { replace: true });
    else if (profile.role === 'responsible') navigate('/dashboard', { replace: true });
    else navigate('/login', { replace: true });
  }

  return (
    <div className="ky-site-bg min-h-dvh bg-[#F4EBDD] text-[#2B1A12]">
      <div className="mx-auto flex min-h-dvh max-w-[1600px] flex-col lg:flex-row">
        <section className="relative isolate flex flex-col overflow-hidden border-b border-[#2B1A12]/[0.07] px-5 py-6 sm:px-8 lg:min-h-dvh lg:w-[54%] lg:border-b-0 lg:border-r lg:border-[#2B1A12]/[0.07] lg:px-12 lg:py-8 xl:px-16">
          <HeroScene />
          <div className="pointer-events-none absolute -left-28 -top-28 h-72 w-72 rounded-full border border-[#4A2C1D]/10" />
          <div className="pointer-events-none absolute right-[-20%] top-[18%] h-[520px] w-[520px] rounded-full border border-[#4A2C1D]/[0.07]" />
          <div className="pointer-events-none absolute bottom-[-20%] left-[20%] h-[480px] w-[480px] rounded-full bg-[#E6D9C4]/[0.035] blur-[100px]" />

          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => navigate('/')} className="group flex items-center gap-4 text-left transition-transform duration-300 hover:-translate-y-0.5 active:translate-y-0" aria-label="KELYANI">
                <div className="relative shrink-0">
                  <div className="absolute inset-0 rounded-[18px] bg-[#E6D9C4]/10 blur-xl shadow-[0_0_35px_rgba(138,82,38,0.08)] transition group-hover:bg-[#E6D9C4]/20" />
                  <KelyaniMark size={72} className="relative" />
                </div>
                <div className="leading-none">
                  <p className="font-display text-[22px] font-semibold tracking-[0.07em] text-[#4A2C1D]">KELYANI</p>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-[0.28em] text-[#4A2C1D]">L’art de la relation client</p>
                  <p className="mt-2 max-w-[270px] text-xs leading-4 text-[#2B1A12]/85">Transformez vos clients de passage en clients habituels.</p>
                </div>
              </button>
              <label className="inline-flex shrink-0 items-center rounded-full border border-[#E6D9C4] bg-[#FBF7F0]/80 px-3 py-2 text-xs font-semibold text-[#4A2C1D]/70 backdrop-blur-xl shadow-[0_10px_30px_rgba(74,44,29,0.122)] transition-all duration-300 hover:border-[#4A2C1D]/25 hover:shadow-[0_14px_38px_rgba(74,44,29,0.158)]">
                <Globe2 size={14} className="mr-2 text-[#4A2C1D]" />
                <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Language" className="bg-transparent pr-1 outline-none" style={{ minWidth: '3.5rem' }}>
                  <option className="bg-[#FBF7F0]" value="fr">FR</option>
                  <option className="bg-[#FBF7F0]" value="en">EN</option>
                  <option className="bg-[#FBF7F0]" value="ar">AR</option>
                </select>
              </label>
            </div>

            <div className="relative mt-auto hidden max-w-3xl pb-2 pt-12 lg:block lg:pt-8 xl:pt-4">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#4A2C1D]/25 bg-[#E6D9C4]/[0.06] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.24em] text-[#4A2C1D] shadow-[0_8px_28px_rgba(138,82,38,0.08)] backdrop-blur-xl">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E6D9C4]" />
                Plateforme client 2026
              </div>

              <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#4A2C1D]">
                {language === 'fr' ? 'Réputation · Fidélité · Relation client' : language === 'en' ? 'Reputation · Loyalty · Customer relationship' : 'السمعة · الولاء · علاقة العملاء'}
              </p>

              <h1 className="mt-4 max-w-3xl font-display text-[40px] leading-[1.02] tracking-[-0.045em] sm:text-6xl xl:text-[68px] 2xl:text-[74px]">
                Faites de chaque client
                <span className="block text-[#4A2C1D]">un client régulier.</span>
              </h1>

              <p className="mt-6 max-w-xl text-sm leading-6 text-[#4A2C1D]/70 sm:text-base">
                KELYANI réunit vos avis, votre fidélité et votre expérience client dans un seul espace de pilotage.
              </p>

              <div className="kelyani-hero-stage mt-7 max-w-2xl" aria-label="Aperçu de la plateforme KELYANI">
                <div className="kelyani-orbit kelyani-orbit-one" />
                <div className="kelyani-orbit kelyani-orbit-two" />
                <div className="kelyani-glow-point" />
                <div className="kelyani-dashboard-3d">
                  <div className="kelyani-dashboard-top">
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-8 w-8 place-items-center rounded-xl border border-[#4A2C1D]/25 bg-[#E6D9C4]/10 text-[#4A2C1D]"><BarChart3 size={16} /></div>
                      <div>
                        <p className="text-xs font-bold tracking-[0.12em] text-[#2B1A12]">KELYANI <span className="text-[#4A2C1D]">/ INSIGHTS</span></p>
                        <p className="mt-0.5 text-xs text-[#2B1A12]/70">Customer intelligence</p>
                      </div>
                    </div>
                    <div className="kelyani-live-pill"><span /> LIVE</div>
                  </div>
                  <div className="kelyani-dashboard-body">
                    <div className="kelyani-kpi-tile">
                      <div className="flex items-center justify-between"><span>RÉPUTATION</span><Star size={13} className="text-[#4A2C1D]" /></div>
                      <div className="mt-2 flex items-baseline gap-1.5"><strong>4.9</strong><span className="text-xs text-[#4A2C1D]">/ 5</span></div>
                      <div className="mt-1 flex gap-0.5 text-[#4A2C1D]">{[1,2,3,4,5].map((n) => <Star key={n} size={9} fill="currentColor" />)}</div>
                    </div>
                    <div className="kelyani-kpi-tile kelyani-kpi-featured">
                      <div className="flex items-center justify-between"><span>FIDÉLITÉ</span><Heart size={13} className="text-[#4A2C1D]" /></div>
                      <div className="mt-2 flex items-baseline gap-1.5"><strong>+28%</strong><span className="text-xs text-emerald-700">↗</span></div>
                      <p className="mt-1 text-xs text-[#2B1A12]/70">Clients qui reviennent</p>
                    </div>
                    <div className="kelyani-chart-tile">
                      <div className="flex items-center justify-between"><span>ENGAGEMENT CLIENT</span><span className="text-xs text-[#4A2C1D]">30 jours ↗</span></div>
                      <svg viewBox="0 0 320 68" className="mt-2 h-[58px] w-full overflow-visible" role="img" aria-label="Courbe illustrative de progression">
                        <defs><linearGradient id="kelyaniChartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4A2C1D" stopOpacity=".3" /><stop offset="100%" stopColor="#4A2C1D" stopOpacity="0" /></linearGradient></defs>
                        <path d="M0 58 C24 52 28 45 48 48 S76 53 96 35 S126 42 145 29 S173 38 196 20 S230 29 250 15 S287 18 320 3 L320 68 L0 68 Z" fill="url(#kelyaniChartFill)" />
                        <path d="M0 58 C24 52 28 45 48 48 S76 53 96 35 S126 42 145 29 S173 38 196 20 S230 29 250 15 S287 18 320 3" fill="none" stroke="#4A2C1D" strokeWidth="2" strokeLinecap="round" />
                        <circle cx="250" cy="15" r="4" fill="#4A2C1D" stroke="#FBF7F0" strokeWidth="2" />
                      </svg>
                    </div>
                  </div>
                  <div className="kelyani-dashboard-footer"><span><span className="kelyani-footer-dot" /> Vue unifiée</span><span>RÉPUTATION · FIDÉLITÉ · CROISSANCE</span></div>
                </div>
                <div className="kelyani-float-chip kelyani-float-review"><div className="kelyani-float-icon"><Star size={14} fill="currentColor" /></div><div><p>Nouvel avis</p><span>Excellent service !</span></div><span className="kelyani-float-check">✓</span></div>
                <div className="kelyani-float-chip kelyani-float-loyalty"><div className="kelyani-loyalty-symbol">K</div><div><p>Client fidèle</p><span>Récompense débloquée</span></div><Heart size={14} className="text-[#4A2C1D]" />
                </div>
              </div>
              <div className="mt-4 flex max-w-2xl items-center gap-3 rounded-2xl border border-[#2B1A12]/[0.055] bg-[#2B1A12]/[0.018] px-4 py-3.5">
                <div className="h-2 w-2 shrink-0 rounded-full bg-[#E6D9C4] shadow-[0_0_14px_rgba(138,82,38,0.7)]" />
                <p className="text-xs leading-5 text-[#2B1A12]/70">Une plateforme pensée pour transformer chaque interaction en relation durable.</p>
              </div>

              <div className="mt-8 hidden items-center gap-4 text-xs uppercase tracking-[0.16em] text-[#4A2C1D]/70 lg:flex">
                <span>Simple</span><span className="h-px w-8 bg-[#EFE4D2]" /><span>Rapide</span><span className="h-px w-8 bg-[#EFE4D2]" /><span>Orienté client</span>
              </div>
            </div>
          </div>
        </section>

        <section className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-8 sm:px-8 lg:px-10 xl:px-14"><div className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#E6D9C4]/[0.025] blur-[100px]" />
          <div className="relative z-10 w-full max-w-[460px]">
            <div className="mb-5 rounded-[26px] border border-[#2B1A12]/[0.075] bg-gradient-to-br from-[#FBF7F0] to-[#F4EBDD] p-6 shadow-[0_24px_70px_rgba(74,44,29,0.133),inset_0_1px_0_rgba(43,26,18,0.04)] sm:p-7">
              <p className="text-xs font-bold uppercase tracking-[0.26em] text-[#4A2C1D]">Espace sécurisé</p>
              <h2 className="mt-2 font-display text-3xl tracking-[-0.035em] text-[#2B1A12] sm:text-4xl">
                {selectedRole ? 'Bienvenue dans KELYANI' : 'Accédez à votre espace'}
              </h2>
              <p className="mt-2 text-sm text-[#4A2C1D]/70">
                {selectedRole ? 'Connectez-vous pour continuer.' : 'Choisissez votre profil pour commencer.'}
              </p>
            </div>

            {!selectedRole ? (
              <div className="space-y-3">
                {showAdminAccess && (
                <button type="button" onClick={() => selectRole('admin')} className="group flex w-full items-center gap-4 rounded-[24px] border border-[#2B1A12]/[0.075] bg-gradient-to-r from-[#FBF7F0] to-[#FBF7F0] p-4 text-left shadow-[0_16px_45px_rgba(74,44,29,0.098),inset_0_1px_0_rgba(43,26,18,0.035)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#4A2C1D]/40 hover:from-[#FBF7F0] hover:to-[#FBF7F0] hover:shadow-[0_24px_55px_rgba(74,44,29,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A2C1D]/60 active:translate-y-0">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#E6D9C4]/10 text-[#4A2C1D]"><ShieldCheck size={21} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4A2C1D]/70">Plateforme</p>
                    <p className="mt-1 font-display text-xl text-[#2B1A12]">Administrateur</p>
                    <p className="mt-1 text-xs text-[#4A2C1D]/70">Vue globale et pilotage KELYANI</p>
                  </div>
                  <ArrowRight size={18} className="text-[#4A2C1D] transition-transform group-hover:translate-x-1" />
                </button>
                )}

                <button type="button" onClick={() => selectRole('responsible')} className="group flex w-full items-center gap-4 rounded-[24px] border border-[#2B1A12]/[0.075] bg-gradient-to-r from-[#FBF7F0] to-[#FBF7F0] p-4 text-left shadow-[0_16px_45px_rgba(74,44,29,0.084),inset_0_1px_0_rgba(43,26,18,0.025)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#4A2C1D]/40 hover:from-[#FBF7F0] hover:to-[#FBF7F0] hover:shadow-[0_24px_55px_rgba(74,44,29,0.133)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A2C1D]/60 active:translate-y-0">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#E6D9C4]/10 text-[#4A2C1D]"><UserRound size={21} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4A2C1D]/70">Établissement</p>
                    <p className="mt-1 font-display text-xl text-[#2B1A12]">Responsable</p>
                    <p className="mt-1 text-xs text-[#4A2C1D]/70">Clients, avis et fidélité</p>
                  </div>
                  <ArrowRight size={18} className="text-[#4A2C1D] transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            ) : (
              <div className="rounded-[28px] border border-[#E6D9C4] bg-[#FBF7F0]/90 p-5 shadow-[0_30px_100px_rgba(74,44,29,0.168),inset_0_1px_0_rgba(43,26,18,0.04)] backdrop-blur-xl sm:p-6">
                <div className="mb-6 flex items-center gap-3">
                  <KelyaniMark size={38} />
                  <div>
                    <p className="text-xs font-semibold text-[#2B1A12]">{selectedRole === 'admin' ? 'Administrateur' : 'Responsable'}</p>
                    <p className="text-xs text-[#4A2C1D]/70">Connexion sécurisée</p>
                  </div>
                  <button type="button" onClick={() => selectRole(null)} className="ml-auto rounded-full border border-[#E6D9C4] px-3 py-1.5 text-xs font-semibold text-[#4A2C1D]/70 hover:text-[#4A2C1D]">Changer</button>
                </div>

                {error && <div className="mb-4 rounded-2xl border border-[#4A2C1D]/20 bg-[#E6D9C4]/[0.06] px-4 py-3 text-xs text-[#4A2C1D]">{error}</div>}

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/70">{t.email}</label>
                    <div className="relative">
                      <UserRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#4A2C1D]/50" />
                      <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleLogin(); }} placeholder={t.emailPlaceholder} className="w-full rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] py-3.5 pl-11 pr-4 text-sm text-[#2B1A12] outline-none shadow-[inset_0_1px_0_rgba(43,26,18,0.025),0_10px_25px_rgba(74,44,29,0.098)] transition-all duration-300 placeholder:text-[#4A2C1D]/60 hover:border-[#E6D9C4] hover:shadow-[inset_0_1px_0_rgba(43,26,18,0.04),0_14px_32px_rgba(74,44,29,0.119)] focus:border-[#4A2C1D]/55 focus:ring-4 focus:ring-[#4A2C1D]/[0.07]" />
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]/70">{t.password}</label>
                      <Link to="/forgot-password" className="text-xs font-semibold text-[#4A2C1D] hover:underline">{t.forgot}</Link>
                    </div>
                    <div className="relative">
                      <LockKeyhole size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#4A2C1D]/50" />
                      <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleLogin(); }} placeholder={t.passwordPlaceholder} className="w-full rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] py-3.5 pl-11 pr-11 text-sm text-[#2B1A12] outline-none shadow-[inset_0_1px_0_rgba(43,26,18,0.025),0_10px_25px_rgba(74,44,29,0.098)] transition-all duration-300 placeholder:text-[#4A2C1D]/60 hover:shadow-[inset_0_1px_0_rgba(43,26,18,0.04),0_14px_32px_rgba(74,44,29,0.119)] focus:border-[#4A2C1D]/55 focus:ring-4 focus:ring-[#4A2C1D]/[0.07]" />
                      <button type="button" onClick={() => setShowPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl p-2 text-[#4A2C1D]/70 hover:text-[#4A2C1D]">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                    </div>
                  </div>
                  <button onClick={handleLogin} disabled={saving} className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-[#E6D9C4] py-3.5 text-sm font-bold text-[#2B1A12] shadow-[0_14px_34px_rgba(138,82,38,0.18),inset_0_1px_0_rgba(43,26,18,0.22)] transition-all duration-300 hover:bg-[#E6D9C4] hover:-translate-y-0.5 hover:shadow-[0_20px_42px_rgba(138,82,38,0.24),inset_0_1px_0_rgba(43,26,18,0.28)] active:translate-y-0 active:shadow-[0_10px_24px_rgba(138,82,38,0.16)] disabled:opacity-50">
                    {saving ? 'Connexion…' : 'Entrer dans KELYANI'} {!saving && <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />}
                  </button>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#E6D9C4] pt-4">
                  <Link to="/register" className="text-xs font-semibold text-[#4A2C1D]/70 hover:text-[#4A2C1D]">{t.createAccount}</Link>
                  <Link to="/forgot-password" className="text-xs font-semibold text-[#4A2C1D]/70 hover:text-[#4A2C1D]">{t.forgot}</Link>
                </div>
              </div>
            )}

            {selectedRole === null && (
              <div className="mt-6">
                <Link
                  to="/register"
                  className="group flex w-full items-center gap-4 rounded-[24px] border border-[#2B1A12]/[0.075] bg-gradient-to-r from-[#FBF7F0] to-[#FBF7F0] p-4 text-left shadow-[0_16px_45px_rgba(74,44,29,0.084),inset_0_1px_0_rgba(43,26,18,0.025)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#4A2C1D]/40 hover:from-[#FBF7F0] hover:to-[#FBF7F0] hover:shadow-[0_24px_55px_rgba(74,44,29,0.133)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A2C1D]/60 active:translate-y-0"
                >
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#E6D9C4]/10 text-[#4A2C1D]"><UserRound size={21} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4A2C1D]/70">Nouveau sur KELYANI</p>
                    <p className="mt-1 font-display text-xl text-[#2B1A12]">Créer votre compte</p>
                    <p className="mt-1 text-xs text-[#4A2C1D]/70">Créer votre espace et commencer</p>
                  </div>
                  <ArrowRight size={18} className="text-[#4A2C1D] transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            )}

            <div className="mt-7 flex items-center justify-center gap-5 text-xs uppercase tracking-[0.12em] text-[#4A2C1D]/70">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} /> Sécurisé</span>
              <span className="inline-flex items-center gap-1.5"><Heart size={13} /> Client d’abord</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
