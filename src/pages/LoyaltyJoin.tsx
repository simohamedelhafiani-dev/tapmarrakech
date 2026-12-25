import { useEffect, useRef, useState } from 'react';
import { Gift, Loader2 } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';
import { enableLoyaltyPush } from '@/lib/loyaltyPush';
import { formatPhoneForDisplay, isValidEmail, normalizePhone, phoneError, suggestEmail, tidyName } from '@/lib/formValidation';

type FieldErrors = Partial<Record<'firstName' | 'lastName' | 'phone' | 'email' | 'terms', string>>;

const SAVED_CARD_KEY = 'tapmarrakech:customer-card-token';

type EnrollmentResult = {
  establishment_name: string;
  access_token: string;
};

type ReferralResult = {
  access_token: string;
};

export default function LoyaltyJoin() {
  const [searchParams] = useSearchParams();
  const referralCode = searchParams.get('ref')?.trim() ?? '';
  const establishmentId = searchParams.get('est')?.trim() ?? '';
  const isGlobalEnrollment = !referralCode && Boolean(establishmentId);

  const [establishmentName, setEstablishmentName] = useState('');
  const [loadingContext, setLoadingContext] = useState(Boolean(isGlobalEnrollment));
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');

  const [birthDay, setBirthDay] = useState('');
  const [birthMonth, setBirthMonth] = useState('');


  const [email, setEmail] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [preferredChannel, setPreferredChannel] = useState<'WHATSAPP' | 'SMS' | 'EMAIL' | 'PUSH' | 'NONE'>('WHATSAPP');
  const [visitFrequency, setVisitFrequency] = useState<'WEEKLY' | 'MONTHLY' | 'OCCASIONAL' | ''>('');
  const [notificationConsent, setNotificationConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [pushOptIn, setPushOptIn] = useState(false);
  const [nearbyOptIn, setNearbyOptIn] = useState(false);
  const [pushHint, setPushHint] = useState('');
  const [nearbyHint, setNearbyHint] = useState('');

  const interestOptions = ['Promotions', 'Nouveautés', 'Événements', 'Récompenses', 'Offres anniversaire', 'Menu & nouveautés', 'Bien-être', 'Sport', 'Beauté'];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [accessToken, setAccessToken] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const savedCardToken = (() => {
    try { return window.localStorage.getItem(SAVED_CARD_KEY) || ''; } catch { return ''; }
  })();

  useEffect(() => {
    if (!isGlobalEnrollment) {
      setLoadingContext(false);
      return;
    }

    let active = true;

    const loadContext = async () => {
      setLoadingContext(true);
      setError('');

      const { data, error: contextError } = await supabase.rpc(
        'get_public_loyalty_enrollment_context',
        { p_establishment_id: establishmentId },
      );

      if (!active) return;

      if (contextError) {
        setError(
          contextError.message === 'loyalty_program_disabled'
            ? 'Le programme fidélité est momentanément indisponible.'
            : 'Ce lien d’inscription est invalide.',
        );
        setLoadingContext(false);
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.establishment_name) {
        setError('Ce lien d’inscription est invalide ou le programme est momentanément indisponible.');
        setLoadingContext(false);
        return;
      }

      setEstablishmentName(row.establishment_name);
      setLoadingContext(false);
    };

    void loadContext();

    return () => {
      active = false;
    };
  }, [establishmentId, isGlobalEnrollment]);

  const linkIsValid = isGlobalEnrollment ? Boolean(establishmentName) : Boolean(referralCode);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (!firstName.trim()) next.firstName = 'Indiquez votre prénom.';
    if (!lastName.trim()) next.lastName = 'Indiquez votre nom.';
    const phoneProblem = phoneError(phone);
    if (phoneProblem) next.phone = phoneProblem;
    if (email.trim() && !isValidEmail(email)) next.email = 'Adresse e-mail invalide. Exemple : vous@exemple.com';
    if (!acceptedTerms) next.terms = 'Cochez cette case pour créer votre carte.';
    return next;
  }

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors(current => (current[field] ? { ...current, [field]: undefined } : current));
  }

  // The browser permission prompts must follow a tap, so they are asked when the box is ticked.
  async function togglePush(checked: boolean) {
    setPushOptIn(checked);
    setPushHint('');
    if (!checked) return;
    if (!('Notification' in window) || !('PushManager' in window)) {
      setPushHint('Sur iPhone, ajoutez ensuite votre carte à l’écran d’accueil, ouvrez-la et touchez « Activer les notifications ».');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setPushOptIn(false);
      setPushHint('Notifications non autorisées. Vous pouvez les autoriser dans les réglages du navigateur.');
    }
  }

  function toggleNearby(checked: boolean) {
    setNearbyOptIn(checked);
    setNearbyHint('');
    if (!checked) return;
    if (!('geolocation' in navigator)) {
      setNearbyOptIn(false);
      setNearbyHint('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    navigator.geolocation.getCurrentPosition(() => {}, problem => {
      if (problem.code !== problem.PERMISSION_DENIED) return;
      setNearbyOptIn(false);
      setNearbyHint('Localisation non autorisée. Vous pouvez l’autoriser dans les réglages du navigateur.');
    }, { timeout: 15000, maximumAge: 60000 });
  }

  // Best effort: the card is already created, so a failure here must never block it.
  async function applyDeviceConsents(token: string) {
    const tasks: PromiseLike<unknown>[] = [];
    if (isGlobalEnrollment && nearbyOptIn) {
      tasks.push(supabase.rpc('set_public_loyalty_gps_consent', { p_access_token: token, p_enabled: true }));
    }
    if (pushOptIn && 'Notification' in window && Notification.permission === 'granted') {
      tasks.push(enableLoyaltyPush(token, `/loyalty/${token}`));
    }
    if (!tasks.length) return;
    await Promise.race([
      Promise.allSettled(tasks),
      new Promise(resolve => window.setTimeout(resolve, 8000)),
    ]);
  }

  async function join(event?: React.FormEvent) {
    event?.preventDefault();
    if (loading || loadingContext || !linkIsValid) return;
    const problems = validate();
    setFieldErrors(problems);
    setAlreadyRegistered(false);
    if (Object.values(problems).some(Boolean)) {
      setError('');
      window.requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        first?.focus({ preventScroll: true });
      });
      return;
    }
    const cleanPhone = normalizePhone(phone);
    const cleanFirstName = tidyName(firstName);
    const cleanLastName = tidyName(lastName);

    // Legacy RPCs still accept a date for compatibility, but the DB stores only day/month.
    const birthDate = birthDay && birthMonth
      ? `2000-${birthMonth.padStart(2, '0')}-${birthDay.padStart(2, '0')}`
      : null;

    setLoading(true);
    setError('');

    try {
      if (isGlobalEnrollment) {
        const { data, error: rpcError } = await supabase.rpc(
          'register_public_loyalty_customer_for_enrollment_v2',
          {
            p_establishment_id: establishmentId,
            p_first_name: cleanFirstName,
            p_last_name: cleanLastName,
            p_phone: cleanPhone,
            p_birth_date: birthDate,
            p_email: email.trim().toLowerCase() || null,
            p_interests: interests,
            // Smart Nearby is only sent to customers who also accept offers and notifications.
            p_marketing_consent: marketingConsent || nearbyOptIn,
            p_notification_consent: notificationConsent || pushOptIn || nearbyOptIn,
            p_preferred_channel: notificationConsent ? preferredChannel : pushOptIn || nearbyOptIn ? 'PUSH' : 'NONE',
            p_visit_frequency: visitFrequency || null,
          },
        );

        if (rpcError) throw rpcError;

        const row = (Array.isArray(data) ? data[0] : data) as EnrollmentResult | null;
        if (!row?.access_token) throw new Error('Impossible de créer votre carte fidélité.');

        setEstablishmentName(row.establishment_name || establishmentName);
        await applyDeviceConsents(String(row.access_token));
        setAccessToken(String(row.access_token));
        return;
      }

      const { data, error: rpcError } = await supabase.rpc(
        'register_public_loyalty_customer_with_referral',
        {
          p_referral_code: referralCode,
          p_first_name: cleanFirstName,
          p_last_name: cleanLastName,
          p_phone: cleanPhone,
          p_birth_date: birthDate,
        },
      );

      if (rpcError) throw rpcError;

      const row = (Array.isArray(data) ? data[0] : data) as ReferralResult | null;
      if (!row?.access_token) throw new Error('Impossible de créer votre carte fidélité.');

      await applyDeviceConsents(String(row.access_token));
      setAccessToken(String(row.access_token));
    } catch (rpcError) {
      const message = rpcError instanceof Error ? rpcError.message : String((rpcError as { message?: unknown })?.message ?? rpcError);
      if (/already_registered|duplicate key|23505|unique/i.test(message)) {
        setAlreadyRegistered(true);
        setError('');
        setFieldErrors({ phone: 'Ce numéro a déjà une carte fidélité ici.' });
      } else {
        setError(
          message === 'loyalty_program_disabled'
            ? 'Le programme fidélité est momentanément indisponible.'
            : message === 'referral_limit_reached'
              ? 'Ce client ne peut plus parrainer de nouveaux membres pour le moment.'
              : friendlyError(rpcError, 'Impossible de créer votre carte fidélité. Réessayez dans un instant.'),
        );
      }
      setLoading(false);
    }
  }

  if (accessToken) {
    return <Navigate to={`/loyalty/${accessToken}?welcome=1`} replace />;
  }


  if (!referralCode && !establishmentId) {
    return (
      <main className="ky-site-bg ky-fluid-shout-bg min-h-dvh bg-[#F4EBDD] px-4 py-8">
        <div className="mx-auto max-w-md rounded-[2rem] bg-[#FBF7F0] p-7 text-center shadow-xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#EFE4D2] text-[#4A2C1D]">
            <Gift className="h-6 w-6" />
          </div>
          <h1 className="mt-5 font-display text-3xl tracking-tight text-[#4A2C1D]">Lien d’inscription invalide</h1>
          <p className="mt-2 text-sm leading-6 text-[#2B1A12]/70">
            Scannez le QR Code ou la plaque NFC de l’établissement pour rejoindre son programme fidélité.
          </p>
        </div>
      </main>
    );
  }

  if (loadingContext) {
    return (
      <main className="ky-site-bg ky-fluid-shout-bg grid min-h-dvh place-items-center bg-[#F4EBDD] px-4">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#4A2C1D] border-t-transparent" />
          <p className="mt-4 text-sm text-[#4A2C1D]/70">Préparation de votre inscription…</p>
        </div>
      </main>
    );
  }

  if (error && isGlobalEnrollment && !establishmentName) {
    return (
      <main className="ky-site-bg ky-fluid-shout-bg grid min-h-dvh place-items-center bg-[#F4EBDD] px-4 py-8">
        <div className="w-full max-w-md rounded-[2rem] bg-[#FBF7F0] p-7 text-center shadow-xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600">
            <Gift className="h-6 w-6" />
          </div>
          <h1 className="mt-5 font-display text-2xl text-[#4A2C1D]">Inscription indisponible</h1>
          <p className="mt-2 text-sm leading-6 text-[#2B1A12]/70">{error}</p>
        </div>
      </main>
    );
  }

  const offersOptIn = notificationConsent && marketingConsent;
  const setOffersOptIn = (value: boolean) => {
    setNotificationConsent(value);
    setMarketingConsent(value);
    setPreferredChannel('WHATSAPP');
  };
  const inputClass = (problem?: string) => `mt-1.5 min-h-[52px] w-full rounded-[14px] border-[1.5px] bg-[#FBF7F0] px-4 text-base font-normal text-[#2B1A12] outline-none transition placeholder:text-[#2B1A12]/60 focus:border-[#4A2C1D] focus:ring-2 focus:ring-[#4A2C1D]/15 ${problem ? 'border-red-400 bg-red-50/40' : 'border-[#E6D9C4]'}`;
  const selectClass = 'min-h-[50px] w-full rounded-[14px] border-[1.5px] border-[#E6D9C4] bg-[#FBF7F0] px-3 text-base text-[#2B1A12] outline-none transition focus:border-[#4A2C1D]';
  const labelClass = 'block text-[13px] font-semibold text-[#2B1A12]';
  const optInClass = 'flex cursor-pointer items-start gap-3 rounded-[14px] bg-[#FBF7F0]/70 px-3 py-3 text-[13px] leading-5 text-[#5A4436]';
  const initial = (establishmentName || 'K').trim().charAt(0).toUpperCase();

  return (
    <main className="ky-site-bg ky-fluid-shout-bg min-h-dvh bg-[#F4EBDD] px-4 py-6">
      <div className="mx-auto max-w-md space-y-5 text-[#2B1A12]">
        <header className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border border-[#E6D9C4] bg-[#FBF7F0] font-display text-xl font-semibold text-[#4A2C1D]">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold">{establishmentName || 'Programme fidélité'}</p>
            <p className="text-xs text-[#6B5444]">{isGlobalEnrollment ? 'Programme fidélité' : 'Vous avez été invité par un client'}</p>
          </div>
        </header>

        <div className="mx-1 -rotate-1 rounded-[24px] bg-[#4A2C1D] p-5 text-[#FBF7F0] shadow-[0_20px_40px_rgba(43,26,18,0.25)]" aria-hidden="true">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#FBF7F0]/75">Membre</p>
              <p className="mt-1 font-display text-[22px] font-semibold">
                {[firstName.trim(), lastName.trim()].filter(Boolean).join(' ') || 'Votre nom ici'}
              </p>
            </div>
            <Gift className="h-5 w-5 text-[#FBF7F0]/85" />
          </div>
          <div className="mt-5 grid grid-cols-10 gap-1.5">
            {Array.from({ length: 10 }, (_, index) => (
              <span key={index} className={`aspect-square rounded-full ${index === 0 ? 'bg-[#FBF7F0]' : 'border-[1.5px] border-[#FBF7F0]/45'}`} />
            ))}
          </div>
        </div>

        <div className="pt-1">
          <h1 className="font-display text-[28px] font-semibold leading-tight">Créez votre carte</h1>
          <p className="mt-1 text-sm text-[#6B5444]">30 secondes. Pas d’application à télécharger.</p>
        </div>

        <form ref={formRef} onSubmit={event => void join(event)} noValidate className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <label className={labelClass}>
              Prénom *
              <input value={firstName} onChange={e => { setFirstName(e.target.value); clearFieldError('firstName'); }} onBlur={() => setFirstName(current => tidyName(current))} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" aria-invalid={Boolean(fieldErrors.firstName)} className={inputClass(fieldErrors.firstName)} placeholder="Ex : Salma" />
              <FieldMessage text={fieldErrors.firstName} />
            </label>
            <label className={labelClass}>
              Nom *
              <input value={lastName} onChange={e => { setLastName(e.target.value); clearFieldError('lastName'); }} onBlur={() => setLastName(current => tidyName(current))} autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" aria-invalid={Boolean(fieldErrors.lastName)} className={inputClass(fieldErrors.lastName)} placeholder="Ex : Benali" />
              <FieldMessage text={fieldErrors.lastName} />
            </label>
          </div>

          <label className={labelClass}>
            Téléphone WhatsApp *
            <input type="tel" value={phone} onChange={e => { setPhone(e.target.value); clearFieldError('phone'); setAlreadyRegistered(false); }} onBlur={() => { if (!phoneError(phone)) setPhone(formatPhoneForDisplay(phone)); }} autoComplete="tel" inputMode="tel" enterKeyHint="next" aria-invalid={Boolean(fieldErrors.phone)} className={inputClass(fieldErrors.phone)} placeholder="06 12 34 56 78" />
            {fieldErrors.phone ? <FieldMessage text={fieldErrors.phone} /> : <span className="mt-1 block text-xs font-normal text-[#7A6556]">Il sert à retrouver votre carte. Numéro étranger : commencez par +indicatif.</span>}
          </label>

          {alreadyRegistered && (
            <div role="status" className="rounded-[16px] border border-[#CDB89C] bg-[#FBF7F0] px-4 py-3 text-[13px] leading-5 text-[#4A2C1D]">
              <p className="font-semibold">Vous êtes déjà membre{establishmentName ? ` chez ${establishmentName}` : ''} 🎉</p>
              <p className="mt-1 text-[#5A4436]">Votre carte existe déjà avec ce numéro. {savedCardToken ? 'Ouvrez-la ci-dessous, ou demandez' : 'Demandez'} au comptoir de vous la renvoyer sur WhatsApp.</p>
              {savedCardToken && (
                <Link to={`/loyalty/${savedCardToken}`} className="mt-3 flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#4A2C1D] px-4 text-sm font-bold text-[#FBF7F0]">Ouvrir la carte enregistrée sur ce téléphone</Link>
              )}
            </div>
          )}

          <label className={labelClass}>
            E-mail <span className="font-normal text-[#7A6556]">(facultatif)</span>
            <input type="email" value={email} onChange={e => { setEmail(e.target.value); clearFieldError('email'); }} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} enterKeyHint="done" aria-invalid={Boolean(fieldErrors.email)} className={inputClass(fieldErrors.email)} placeholder="vous@exemple.com" />
            <FieldMessage text={fieldErrors.email} />
            {!fieldErrors.email && suggestEmail(email) && (
              <button type="button" onClick={() => setEmail(suggestEmail(email))} className="mt-1 block text-left text-[12px] font-normal text-[#4A2C1D] underline underline-offset-2">
                Vouliez-vous dire {suggestEmail(email)} ?
              </button>
            )}
          </label>

          <label className={optInClass}>
            <input type="checkbox" checked={offersOptIn} onChange={e => setOffersOptIn(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
            <span>Je veux recevoir les offres et nouveautés{establishmentName ? ` de ${establishmentName}` : ''} sur WhatsApp. <span className="text-[#7A6556]">Désinscription possible à tout moment.</span></span>
          </label>

          <label className={optInClass}>
            <input type="checkbox" checked={pushOptIn} onChange={e => void togglePush(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
            <span>Activer les notifications sur ce téléphone (récompenses et messages de ma carte).{pushHint && <span role="status" className="mt-1 block text-[#7A6556]">{pushHint}</span>}</span>
          </label>

          {isGlobalEnrollment && (
            <label className={optInClass}>
              <input type="checkbox" checked={nearbyOptIn} onChange={e => toggleNearby(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
              <span><strong>Smart Nearby</strong> : utiliser ma position pour me prévenir quand je suis près de {establishmentName || 'cet établissement'} et m’envoyer ses offres. <span className="text-[#7A6556]">Aucun historique GPS, désactivable à tout moment.</span>{nearbyHint && <span role="status" className="mt-1 block text-[#7A6556]">{nearbyHint}</span>}</span>
            </label>
          )}

          <details className="rounded-[16px] border border-dashed border-[#CDB89C] px-4 py-3">
            <summary className="cursor-pointer text-[13px] font-semibold text-[#4A2C1D]">Ajouter plus d’infos (facultatif)</summary>
            <div className="mt-3 space-y-3">
              <div className={labelClass}>
                Jour et mois de naissance
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <select value={birthDay} onChange={e => setBirthDay(e.target.value)} aria-label="Jour de naissance" className={selectClass}>
                    <option value="">Jour</option>
                    {Array.from(
                      { length: birthMonth ? new Date(2000, Number(birthMonth), 0).getDate() : 31 },
                      (_, index) => {
                        const day = String(index + 1).padStart(2, '0');
                        return <option key={day} value={day}>{index + 1}</option>;
                      },
                    )}
                  </select>
                  <select
                    value={birthMonth}
                    aria-label="Mois de naissance"
                    onChange={e => {
                      const month = e.target.value;
                      setBirthMonth(month);
                      if (birthDay && month && Number(birthDay) > new Date(2000, Number(month), 0).getDate()) {
                        setBirthDay('');
                      }
                    }}
                    className={selectClass}
                  >
                    <option value="">Mois</option>
                    {[
                      ['01', 'Janvier'], ['02', 'Février'], ['03', 'Mars'], ['04', 'Avril'],
                      ['05', 'Mai'], ['06', 'Juin'], ['07', 'Juillet'], ['08', 'Août'],
                      ['09', 'Septembre'], ['10', 'Octobre'], ['11', 'Novembre'], ['12', 'Décembre'],
                    ].map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className={labelClass}>Fréquence de visite<select value={visitFrequency} onChange={e => setVisitFrequency(e.target.value as typeof visitFrequency)} className={'mt-1.5 ' + selectClass}><option value="">Je ne sais pas</option><option value="WEEKLY">Chaque semaine</option><option value="MONTHLY">Chaque mois</option><option value="OCCASIONAL">Occasionnellement</option></select></label>
              <div>
                <p className="text-[13px] font-semibold">Ce qui vous intéresse</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {interestOptions.map((interest) => {
                    const active = interests.includes(interest);
                    return (
                      <button key={interest} type="button" aria-pressed={active} onClick={() => setInterests(current => active ? current.filter(item => item !== interest) : [...current, interest])} className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition ${active ? 'border-[#4A2C1D] bg-[#4A2C1D] text-[#FBF7F0]' : 'border-[#E6D9C4] bg-[#FBF7F0] text-[#5A4436]'}`}>
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </details>

          <div>
            <label className={`flex cursor-pointer items-start gap-3 text-xs leading-5 ${fieldErrors.terms ? 'text-red-700' : 'text-[#5A4436]'}`}>
              <input type="checkbox" checked={acceptedTerms} onChange={e => { setAcceptedTerms(e.target.checked); clearFieldError('terms'); }} aria-invalid={Boolean(fieldErrors.terms)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
              <span>J’accepte les <Link to="/legal/cgu" target="_blank" rel="noopener" className="underline">conditions d’utilisation</Link> et la <Link to="/legal/confidentialite" target="_blank" rel="noopener" className="underline">politique de confidentialité</Link>, y compris l’hébergement de mes données hors du Maroc par les prestataires techniques de Kelyani. *</span>
            </label>
            <FieldMessage text={fieldErrors.terms} />
          </div>

          {error && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] leading-5 text-red-700">{error}</div>}

          <button type="submit" disabled={loading} className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#4A2C1D] px-5 text-base font-bold text-[#FBF7F0] shadow-[0_12px_24px_rgba(43,26,18,0.22)] transition active:scale-[0.99] disabled:cursor-wait disabled:opacity-70">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? 'Création de votre carte…' : 'Créer ma carte'}
          </button>
          <p className="text-center text-xs text-[#7A6556]">Gratuit · Votre carte s’ouvre directement, sans application.</p>
        </form>
      </div>
    </main>
  );
}

function FieldMessage({ text }: { text?: string }) {
  if (!text) return null;
  return <span role="alert" className="mt-1 block text-[12px] font-medium leading-4 text-red-700">{text}</span>;
}
