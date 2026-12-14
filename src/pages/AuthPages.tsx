import { useEffect, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Loader2, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { isValidEmail, passwordChecks, suggestEmail, tidyName } from '@/lib/formValidation';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import LegalLinks from '@/components/LegalLinks';
import { LEGAL_VERSION } from '@/config/legal';
import { HeroScene } from '@/components/motion/HeroScene';

function AuthShell({ children, title, eyebrow }: { children: React.ReactNode; title: string; eyebrow: string }) {
  return (
    <div className="ky-site-bg ky-fluid-auth relative isolate grid min-h-dvh overflow-hidden bg-[#F4EBDD] lg:grid-cols-[1fr_1.1fr]">
      <HeroScene className="opacity-70" />
      <div className="hidden bg-transparent p-12 text-[#2B1A12] lg:flex lg:flex-col lg:justify-between border-r border-[#4A2C1D]/15">
        <div className="font-display text-2xl tracking-[0.12em] text-[#4A2C1D]">KELYANI</div>
        <div>
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.25em] text-[#4A2C1D]">La voix de vos clients</p>
          <h2 className="ky-gradient-title max-w-md font-display text-5xl leading-[1.1] text-[#4A2C1D]">Transformez chaque retour en fidélité.</h2>
          <p className="mt-6 max-w-sm text-sm leading-7 text-[#2B1A12]/75">Une expérience simple pour vos clients. Des insights précieux pour votre établissement.</p>
        </div>
        <p className="text-xs text-[#2B1A12]/60">© 2026 KELYANI</p>
      </div>
      <div className="flex items-center justify-center bg-[#F4EBDD]/60 px-6 py-12 backdrop-blur-sm">
        <div className="w-full max-w-[420px]">
          <div className="mb-10 lg:hidden"><div className="font-display text-2xl tracking-[0.12em] text-[#4A2C1D]">KELYANI</div></div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#4A2C1D]">{eyebrow}</p>
          <h1 className="ky-gradient-title mt-3 font-display text-4xl text-[#4A2C1D]">{title}</h1>
          {children}
          <LegalLinks className="mt-10 text-[#2B1A12]/70" />
        </div>
      </div>
    </div>
  );
}
function Field({ icon: Icon, label, hint, error, type, ...props }: { icon: typeof Mail; label?: string; hint?: React.ReactNode; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const input = (
    <div className="relative">
      <Icon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4A2C1D]/60" />
      <input
        {...props}
        type={isPassword && visible ? 'text' : type}
        aria-invalid={error ? true : undefined}
        className={`min-h-[52px] w-full rounded-[14px] border-[1.5px] bg-[#FBF7F0] py-3 pl-11 ${isPassword ? 'pr-12' : 'pr-3'} text-base text-[#2B1A12] placeholder:text-[#2B1A12]/40 outline-none transition focus:border-[#4A2C1D] focus:ring-2 focus:ring-[#4A2C1D]/15 ${error ? 'border-red-400' : 'border-[#4A2C1D]/15'}`}
      />
      {isPassword && (
        <button type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-[#4A2C1D]/65 hover:text-[#4A2C1D]">
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
    </div>
  );
  if (!label && !hint && !error) return input;
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-semibold text-[#2B1A12]">{label}</span>}
      {input}
      {error ? <span role="alert" className="mt-1 block text-[12px] font-medium text-red-700">{error}</span> : hint}
    </label>
  );
}
const primaryButton = 'flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#4A2C1D] px-5 text-[15px] font-bold text-[#FBF7F0] shadow-[0_12px_24px_rgba(43,26,18,0.2)] transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60';
export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResendMessage('');
    setNeedsConfirmation(false);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) {
      if (authError.message.toLowerCase().includes('email not confirmed')) {
        setError("Votre adresse e-mail n’est pas encore confirmée.");
        setNeedsConfirmation(true);
      } else {
        setError(authError.message.includes('Invalid login credentials') ? 'Email ou mot de passe incorrect.' : 'Connexion impossible pour le moment. Vérifiez votre connexion internet puis réessayez.');
      }
    } else {
      navigate(location.state?.from?.pathname || '/dashboard');
    }
    setBusy(false);
  };

  const resendConfirmation = async () => {
    setResending(true);
    setResendMessage('');
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResending(false);
    setResendMessage(resendError
      ? "Impossible de renvoyer l’e-mail. Vérifiez l’adresse ou réessayez dans quelques minutes."
      : "Si cette inscription est toujours en attente, un nouvel e-mail de confirmation va être envoyé.");
  };

  return <AuthShell eyebrow="Espace professionnel" title="Bon retour.">
    <form onSubmit={submit} className="mt-9 space-y-4">
      <Field icon={Mail} type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="Adresse e-mail" value={email} onChange={e => setEmail(e.target.value)} />
      <Field icon={LockKeyhole} type="password" required autoComplete="current-password" placeholder="Mot de passe" value={password} onChange={e => setPassword(e.target.value)} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className={primaryButton}>{busy ? <><Loader2 size={16} className="animate-spin" /> Connexion…</> : <>Se connecter <ArrowRight size={16} /></>}</button>
    </form>
    {needsConfirmation && <div className="mt-4 rounded-xl border border-[#4A2C1D]/40 bg-[#FBF7F0] p-4">
      <p className="text-sm text-[#2B1A12]/85">Confirmez votre adresse pour activer votre compte KELYANI.</p>
      <button type="button" disabled={resending || !email.trim()} onClick={resendConfirmation} className="mt-3 w-full rounded-xl border border-[#4A2C1D] px-3 py-2 text-sm font-semibold text-[#4A2C1D] disabled:opacity-50">{resending ? 'Envoi…' : 'Renvoyer l’e-mail de confirmation'}</button>
      {resendMessage && <p role="status" className="mt-3 text-sm text-[#2B1A12]/85">{resendMessage}</p>}
    </div>}
    <div className="mt-5 flex justify-between text-xs"><Link to="/forgot-password" className="text-[#4A2C1D] underline underline-offset-4">Mot de passe oublié ?</Link><Link to="/register" className="font-semibold text-[#4A2C1D]">Créer un compte</Link></div>
  </AuthShell>;
}
export function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'name' | 'email' | 'password' | 'terms', string>>>({});
  const [busy, setBusy] = useState(false);
  const [accountExists, setAccountExists] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [enterExistingCode, setEnterExistingCode] = useState(false);
  const [token, setToken] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState('');
  const checks = passwordChecks(form.password);
  const emailSuggestion = suggestEmail(form.email);

  const update = (key: 'name' | 'email' | 'password', value: string) => {
    setForm(current => ({ ...current, [key]: value }));
    setFieldErrors(current => ({ ...current, [key]: undefined }));
    if (key === 'email') setAccountExists(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setAccountExists(false);
    const problems: typeof fieldErrors = {};
    if (form.name.trim().length < 2) problems.name = 'Indiquez votre nom et prénom.';
    if (!isValidEmail(form.email)) problems.email = 'Adresse e-mail invalide. Exemple : vous@exemple.com';
    if (!checks.every(check => check.ok)) problems.password = 'Choisissez au moins 8 caractères avec une lettre et un chiffre.';
    if (!acceptedTerms) problems.terms = 'Acceptez les conditions pour créer votre compte.';
    setFieldErrors(problems);
    if (Object.values(problems).some(Boolean)) return;

    const email = form.email.trim().toLowerCase();
    const name = tidyName(form.name);
    setForm(current => ({ ...current, email, name }));
    setBusy(true);
    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: { name, terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() },
      },
    });
    if (authError) {
      setBusy(false);
      const raw = `${authError.message} ${(authError as { code?: string }).code ?? ''}`.toLowerCase();
      if (raw.includes('already') || raw.includes('user_already_exists') || raw.includes('email_exists')) {
        setAccountExists(true);
      } else if (raw.includes('weak') || raw.includes('pwned') || raw.includes('leaked') || raw.includes('password')) {
        setFieldErrors({ password: 'Ce mot de passe est trop courant ou trop faible. Choisissez-en un autre, plus unique.' });
      } else if (raw.includes('rate') || raw.includes('429') || raw.includes('security purposes')) {
        setError('Trop de tentatives. Patientez quelques minutes puis réessayez.');
      } else if (raw.includes('invalid') && raw.includes('email')) {
        setFieldErrors({ email: 'Cette adresse e-mail n’est pas acceptée. Vérifiez-la.' });
      } else if (raw.includes('fetch') || raw.includes('network')) {
        setError('Connexion internet instable. Vérifiez votre connexion puis réessayez.');
      } else {
        setError('Impossible de créer le compte pour le moment. Réessayez dans un instant.');
      }
      return;
    }
    // Supabase hides existing accounts: it answers with a user that has no identity.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setBusy(false);
      setAccountExists(true);
      return;
    }
    if (data.user && data.session) {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: data.user.id, email, name,
      }, { onConflict: 'id' });
      setBusy(false);
      if (profileError) {
        setError('Le compte est créé mais le profil n’a pas pu être enregistré. Connectez-vous pour terminer.');
        return;
      }
      navigate('/dashboard/onboarding');
      return;
    }
    setBusy(false);
    setPendingVerification(true);
    setNotice('');
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setVerifying(true);
    const { data, error: verifyError } = await supabase.auth.verifyOtp({
      email: form.email.trim(),
      token: token.trim(),
      type: 'signup',
    });
    setVerifying(false);
    if (verifyError || !data.user) {
      setError('Code invalide ou expiré. Vérifiez le code reçu ou demandez-en un nouveau.');
      return;
    }
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: data.user.id,
      email: form.email.trim(),
      name: form.name.trim() || String(data.user.user_metadata?.name || ''),
    }, { onConflict: 'id' });
    if (profileError) {
      setError('Adresse confirmée, mais le profil n’a pas pu être enregistré. Réessayez de vous connecter.');
      return;
    }
    navigate('/dashboard/onboarding');
  };

  const resendCode = async () => {
    setResending(true);
    setError('');
    setNotice('');
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email: form.email.trim(),
    });
    setResending(false);
    setNotice(resendError
      ? 'Impossible de renvoyer le code pour le moment. Réessayez dans quelques minutes.'
      : 'Si cette inscription est en attente, un nouveau code a été envoyé.');
  };

  return <AuthShell eyebrow={pendingVerification ? 'Vérification sécurisée' : 'Commencer simplement'} title={pendingVerification ? 'Confirmez votre adresse.' : 'Créez votre espace.'}>
    {pendingVerification || enterExistingCode ? (
      <div className="mt-9 space-y-4">
        <p className="text-sm leading-6 text-[#2B1A12]/85">{pendingVerification ? <>Nous venons d’envoyer un e-mail à <strong>{form.email}</strong>. Saisissez le code à 6 chiffres qu’il contient, ou cliquez simplement sur le lien de l’e-mail.</> : 'Vous avez déjà reçu un code ? Saisissez l’adresse e-mail utilisée lors de l’inscription et le code à 6 chiffres.'}</p>
        {enterExistingCode && <Field icon={Mail} type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" placeholder="Adresse e-mail de l’inscription" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />}
        {pendingVerification && <button type="button" onClick={() => { setPendingVerification(false); setToken(''); setError(''); setNotice(''); }} className="text-xs font-semibold text-[#4A2C1D] underline underline-offset-4">Ce n’est pas la bonne adresse ? Modifier</button>}
        <form onSubmit={verify} className="space-y-4">
          <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} minLength={6} required autoFocus aria-label="Code de confirmation à 6 chiffres" placeholder="••••••" value={token} onChange={e => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))} className="min-h-[60px] w-full rounded-[16px] border-[1.5px] border-[#4A2C1D]/20 bg-[#FBF7F0] text-center font-mono text-[28px] tracking-[0.5em] text-[#2B1A12] outline-none focus:border-[#4A2C1D] focus:ring-2 focus:ring-[#4A2C1D]/15" />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="text-sm text-[#2B1A12]/85">{notice}</p>}
          <button disabled={verifying || token.length !== 6} className={primaryButton}>{verifying ? <><Loader2 size={16} className="animate-spin" /> Vérification…</> : <>Confirmer mon adresse <ArrowRight size={16} /></>}</button>
        </form>
        <button type="button" onClick={resendCode} disabled={resending || !form.email.trim()} className="w-full text-center text-sm font-semibold text-[#4A2C1D] disabled:opacity-50">{resending ? 'Envoi…' : 'Renvoyer un code'}</button>
        {!pendingVerification && <button type="button" onClick={() => { setEnterExistingCode(false); setToken(''); setError(''); setNotice(''); }} className="w-full text-center text-xs text-[#2B1A12]/70 hover:text-[#4A2C1D]">Retour à la création du compte</button>}
        <p className="text-center text-xs text-[#2B1A12]/65">Vérifiez également vos courriers indésirables.</p>
      </div>
    ) : (
      <>
        <p className="mt-3 text-sm leading-6 text-[#2B1A12]/75">Gratuit pour démarrer. Votre établissement est configuré juste après, en 2 minutes.</p>
        <form onSubmit={submit} noValidate className="mt-7 space-y-4">
          <Field icon={UserRound} label="Votre nom" autoComplete="name" autoCapitalize="words" enterKeyHint="next" placeholder="Ex : Salma Benali" value={form.name} error={fieldErrors.name} onChange={e => update('name', e.target.value)} />
          <Field
            icon={Mail}
            label="E-mail professionnel"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            placeholder="vous@exemple.com"
            value={form.email}
            error={fieldErrors.email}
            onChange={e => update('email', e.target.value)}
            hint={emailSuggestion ? <button type="button" onClick={() => update('email', emailSuggestion)} className="mt-1 block text-left text-[12px] text-[#4A2C1D] underline underline-offset-2">Vouliez-vous dire {emailSuggestion} ?</button> : undefined}
          />
          {accountExists && (
            <div role="status" className="rounded-[14px] border border-[#4A2C1D]/25 bg-[#FBF7F0] p-4 text-sm text-[#2B1A12]/85">
              <p className="font-semibold text-[#4A2C1D]">Un compte existe déjà avec cet e-mail.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link to="/login" className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#4A2C1D] px-3 text-sm font-bold text-[#FBF7F0]">Se connecter</Link>
                <Link to="/forgot-password" className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#4A2C1D]/30 px-3 text-center text-sm font-semibold text-[#4A2C1D]">Mot de passe oublié</Link>
              </div>
            </div>
          )}
          <Field
            icon={LockKeyhole}
            label="Mot de passe"
            type="password"
            autoComplete="new-password"
            enterKeyHint="done"
            placeholder="Choisissez un mot de passe"
            value={form.password}
            error={fieldErrors.password}
            onChange={e => update('password', e.target.value)}
            hint={
              <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {checks.map(check => (
                  <span key={check.label} className={`inline-flex items-center gap-1.5 text-[12px] ${check.ok ? 'text-[#2F6B3F]' : 'text-[#2B1A12]/55'}`}>
                    <span className={`grid h-4 w-4 place-items-center rounded-full ${check.ok ? 'bg-[#2F6B3F] text-white' : 'border border-[#2B1A12]/25'}`}>{check.ok && <Check size={10} strokeWidth={3} />}</span>
                    {check.label}
                  </span>
                ))}
              </span>
            }
          />
          <div>
            <label className={`flex cursor-pointer items-start gap-3 text-xs leading-5 ${fieldErrors.terms ? 'text-red-700' : 'text-[#2B1A12]/80'}`}>
              <input type="checkbox" checked={acceptedTerms} onChange={e => { setAcceptedTerms(e.target.checked); setFieldErrors(current => ({ ...current, terms: undefined })); }} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
              <span>J’accepte les <Link to="/legal/cgv" target="_blank" rel="noopener" className="font-semibold text-[#4A2C1D] underline">conditions générales de vente</Link> et la <Link to="/legal/confidentialite" target="_blank" rel="noopener" className="font-semibold text-[#4A2C1D] underline">politique de confidentialité</Link>.</span>
            </label>
            {fieldErrors.terms && <span role="alert" className="mt-1 block text-[12px] font-medium text-red-700">{fieldErrors.terms}</span>}
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <button disabled={busy} className={primaryButton}>{busy ? <><Loader2 size={16} className="animate-spin" /> Création du compte…</> : <>Créer mon compte <ArrowRight size={16} /></>}</button>
        </form>
        <button type="button" onClick={() => { setEnterExistingCode(true); setPendingVerification(false); setError(''); setNotice(''); setToken(''); }} className="mt-5 w-full text-center text-sm font-semibold text-[#4A2C1D] hover:text-[#4A2C1D]">J’ai déjà un code de validation</button>
        <p className="mt-4 text-center text-xs text-[#2B1A12]/70">Déjà inscrit ? <Link to="/login" className="font-semibold text-[#4A2C1D]">Se connecter</Link></p>
      </>
    )}
  </AuthShell>;
}

export function ForgotPassword() { const [email, setEmail] = useState(''); const [sent, setSent] = useState(false); const [error, setError] = useState(''); const submit = async (e: React.FormEvent) => { e.preventDefault(); setError(''); const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` }); if (resetError) { setError('Impossible d’envoyer le lien. Vérifiez l’adresse email et réessayez.'); return; } setSent(true); }; return <AuthShell eyebrow="Accès sécurisé" title="Réinitialiser l’accès.">{sent ? <div className="mt-9 rounded-2xl bg-[var(--kelyani-panel)] p-5 text-sm text-[#2B1A12]/85"><Check className="mb-2 text-forest" />Si un compte correspond à cette adresse, vous recevrez un email avec les instructions.</div> : <form onSubmit={submit} className="mt-9 space-y-4"><Field icon={Mail} type="email" required placeholder="Adresse email" value={email} onChange={e => setEmail(e.target.value)} />{error && <p className="text-sm text-red-700">{error}</p>}<button className={primaryButton}>Recevoir le lien</button><Link to="/login" className="block text-center text-xs text-[#4A2C1D]">Retour à la connexion</Link></form>}</AuthShell>; }


export function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [updated, setUpdated] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    if (password !== confirmation) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (updateError) {
      setError('Le lien de réinitialisation est invalide ou expiré. Demandez un nouveau lien.');
      return;
    }

    setUpdated(true);
    setTimeout(() => navigate('/login', { replace: true }), 1200);
  };

  return (
    <AuthShell eyebrow="Accès sécurisé" title="Définir un nouveau mot de passe.">
      {updated ? (
        <div className="mt-9 rounded-2xl bg-[var(--kelyani-panel)] p-5 text-sm text-[#2B1A12]/85">
          <Check className="mb-2 text-forest" />
          Votre mot de passe a été mis à jour. Redirection vers la connexion…
        </div>
      ) : (
        <form onSubmit={submit} className="mt-9 space-y-4">
          <Field icon={LockKeyhole} type="password" minLength={8} required placeholder="Nouveau mot de passe (8 caractères minimum)" value={password} onChange={e => setPassword(e.target.value)} />
          <Field icon={LockKeyhole} type="password" minLength={8} required placeholder="Confirmer le mot de passe" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button disabled={saving} className={primaryButton}>
            {saving ? 'Mise à jour…' : 'Enregistrer le nouveau mot de passe'} <ArrowRight size={16} />
          </button>
        </form>
      )}
    </AuthShell>
  );
}


export function EmailConfirmation() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'checking' | 'success' | 'expired' | 'error'>('checking');
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const finishConfirmation = async () => {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get('token_hash');
      const type = params.get('type');
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errorCode = hash.get('error_code') || params.get('error_code');
      if (errorCode === 'otp_expired' || hash.get('error') === 'access_denied') {
        if (active) setStatus('expired');
        return;
      }
      if (tokenHash && (type === 'signup' || type === 'email')) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (active) setStatus(error ? 'expired' : 'success');
        return;
      }
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session?.user) setStatus('success');
      else if (error) setStatus('error');
      else setStatus('expired');
    };
    void finishConfirmation();
    return () => { active = false; };
  }, []);

  const resend = async (event: React.FormEvent) => {
    event.preventDefault();
    setResending(true);
    setMessage('');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResending(false);
    setMessage(error ? 'Impossible de renvoyer le lien pour le moment. Vérifiez l’adresse et réessayez.' : 'Si cette adresse correspond à une inscription en attente, un nouvel e-mail de confirmation va être envoyé.');
  };

  return (
    <AuthShell eyebrow="Confirmation sécurisée" title={status === 'success' ? 'Adresse confirmée.' : status === 'checking' ? 'Vérification en cours…' : status === 'expired' ? 'Lien expiré.' : 'Confirmation impossible.'}>
      {status === 'checking' ? (
        <div className="mt-9 rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-5 text-sm text-[#2B1A12]/85">Nous vérifions votre adresse e-mail. Veuillez patienter.</div>
      ) : status === 'success' ? (
        <div className="mt-9 rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-5 text-sm text-[#2B1A12]/85">
          <Check className="mb-3 text-forest" />
          Votre adresse e-mail est confirmée. Vous pouvez maintenant vous connecter à KELYANI.
          <button type="button" onClick={() => navigate('/login')} className={`mt-5 ${primaryButton}`}>Se connecter</button>
        </div>
      ) : (
        <div className="mt-9 rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-5">
          <p className="text-sm text-[#2B1A12]/85">Ce lien de confirmation est invalide ou a expiré. Demandez un nouveau lien pour terminer la création de votre compte.</p>
          <form onSubmit={resend} className="mt-5 space-y-3">
            <Field icon={Mail} type="email" required placeholder="Adresse email utilisée à l’inscription" value={email} onChange={e => setEmail(e.target.value)} />
            {message && <p role="status" className="text-sm text-[#2B1A12]/85">{message}</p>}
            <button disabled={resending} className={primaryButton}>{resending ? 'Envoi…' : 'Renvoyer l’e-mail de confirmation'}</button>
          </form>
          <Link to="/login" className="mt-5 block text-center text-xs text-[#4A2C1D]">Retour à la connexion</Link>
        </div>
      )}
    </AuthShell>
  );
}
