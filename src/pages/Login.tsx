import { useEffect, useState } from 'react';
import { Globe2, LockKeyhole, UserRound, Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useLanguage, type Language } from '@/contexts/LanguageContext';
import KelyaniMark from '@/components/brand/KelyaniMark';
import { friendlyError } from '@/lib/userError';

type LoginRole = 'admin' | 'responsible' | null;

export default function Login() {
  const navigate = useNavigate();
  const { user, role, loading } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [selectedRole, setSelectedRole] = useState<LoginRole>('responsible');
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

  const roleTab = (role: Exclude<LoginRole, null>, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={selectedRole === role}
      onClick={() => selectRole(role)}
      className={`h-10 rounded-[9px] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel-ink ${
        selectedRole === role ? 'bg-white text-chocolat shadow-sm' : 'text-[#6B5546] hover:text-chocolat'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col bg-papier text-ink lg:flex-row">
      <section className="flex flex-1 flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/')} className="flex items-center gap-3" aria-label="KELYANI">
            <KelyaniMark size={40} />
            <span className="text-lg font-bold text-chocolat">Kelyani</span>
          </button>
          <label className="inline-flex items-center rounded-full border border-lin bg-white px-3 py-2 text-xs font-semibold text-chocolat">
            <Globe2 size={14} className="mr-2" />
            <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Language" className="bg-transparent outline-none">
              <option value="fr">FR</option>
              <option value="en">EN</option>
              <option value="ar">AR</option>
            </select>
          </label>
        </div>

        <div className="mx-auto my-10 w-full max-w-[400px] space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-4xl font-semibold text-ink">Bon retour</h1>
            <p className="text-[15px] text-[#6B5546]">Connectez-vous à votre espace Kelyani.</p>
          </div>

          <div role="tablist" aria-label="Type de compte" className="grid grid-cols-2 gap-1 rounded-xl bg-[#F4EBDD] p-1">
            {roleTab('responsible', 'Responsable')}
            {roleTab('admin', 'Administrateur')}
          </div>

          {error && <div role="alert" className="rounded-xl border border-[#A3321F]/30 bg-[#A3321F]/5 px-4 py-3 text-sm text-[#7A2415]">{error}</div>}

          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); handleLogin(); }}>
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-[13px] font-semibold">{t.email}</label>
              <div className="relative">
                <UserRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6B5546]" aria-hidden="true" />
                <input id="login-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={t.emailPlaceholder} className="h-12 w-full rounded-xl border border-lin bg-white pl-11 pr-4 text-[15px] text-ink outline-none placeholder:text-[#6B5546]/60 focus:border-caramel-ink focus:ring-2 focus:ring-caramel-ink/30" />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-[13px] font-semibold">{t.password}</label>
                <Link to="/forgot-password" className="text-[13px] font-semibold text-caramel-ink hover:text-chocolat">{t.forgot}</Link>
              </div>
              <div className="relative">
                <LockKeyhole size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6B5546]" aria-hidden="true" />
                <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t.passwordPlaceholder} className="h-12 w-full rounded-xl border border-lin bg-white pl-11 pr-12 text-[15px] text-ink outline-none placeholder:text-[#6B5546]/60 focus:border-caramel-ink focus:ring-2 focus:ring-caramel-ink/30" />
                <button type="button" aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onClick={() => setShowPassword(value => !value)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#6B5546] hover:text-chocolat">
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={saving} className="h-12 w-full rounded-xl bg-chocolat text-[15px] font-semibold text-white transition-colors hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel-ink focus-visible:ring-offset-2 disabled:opacity-50">
              {saving ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>

          <p className="text-center text-sm text-[#6B5546]">
            Pas encore de compte ? <Link to="/register" className="font-semibold text-caramel-ink hover:text-chocolat">{t.createAccount}</Link>
          </p>
        </div>

        <p className="text-xs text-[#6B5546]">© Kelyani</p>
      </section>

      <aside className="hidden flex-1 flex-col justify-center gap-8 bg-chocolat px-16 py-16 text-cream lg:flex" aria-hidden="true">
        <h2 className="max-w-[460px] font-display text-[44px] font-semibold leading-[1.1]">Faites de chaque client un client régulier.</h2>
        <div className="max-w-[400px] space-y-4 rounded-[20px] bg-papier p-6 text-ink">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-xl font-semibold">Carte de fidélité</span>
            <span className="text-[13px] text-[#6B5546]">7 sur 10</span>
          </div>
          <div className="grid grid-cols-5 justify-items-center gap-y-3.5">
            {Array.from({ length: 10 }, (_, i) =>
              i < 7 ? <span key={i} className="h-[34px] w-[34px] rounded-full bg-chocolat" />
              : i < 9 ? <span key={i} className="h-[34px] w-[34px] rounded-full border-2 border-dashed border-caramel-ink" />
              : <span key={i} className="grid h-[34px] w-[34px] place-items-center rounded-full bg-caramel text-[13px] font-bold text-ink">1</span>
            )}
          </div>
          <p className="text-sm text-[#4A3A30]">Plus que 3 passages pour offrir un café.</p>
        </div>
      </aside>
    </div>
  );
}
