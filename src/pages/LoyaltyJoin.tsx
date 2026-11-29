import { useEffect, useMemo, useState } from 'react';
import { Gift, Loader2 } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';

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

  const interestOptions = ['Promotions', 'Nouveautés', 'Événements', 'Récompenses', 'Offres anniversaire', 'Menu & nouveautés', 'Bien-être', 'Sport', 'Beauté'];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [accessToken, setAccessToken] = useState('');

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

  const canSubmit = useMemo(
    () =>
      Boolean(
        !loadingContext &&
        firstName.trim() &&
        lastName.trim() &&
        phone.trim() &&
        acceptedTerms &&
        (isGlobalEnrollment ? Boolean(establishmentName) : Boolean(referralCode)),
      ),
    [loadingContext, firstName, lastName, phone, acceptedTerms, isGlobalEnrollment, referralCode, establishmentName],
  );

  async function join() {
    if (!canSubmit || loading) return;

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
            p_first_name: firstName.trim(),
            p_last_name: lastName.trim(),
            p_phone: phone.trim(),
            p_birth_date: birthMonth && birthDay ? `2000-${birthMonth}-${birthDay}` : null,
            p_email: email.trim() || null,
            p_interests: interests,
            p_marketing_consent: marketingConsent,
            p_notification_consent: notificationConsent,
            p_preferred_channel: notificationConsent ? preferredChannel : 'NONE',
            p_visit_frequency: visitFrequency || null,
          },
        );

        if (rpcError) throw rpcError;

        const row = (Array.isArray(data) ? data[0] : data) as EnrollmentResult | null;
        if (!row?.access_token) throw new Error('Impossible de créer votre carte fidélité.');

        setEstablishmentName(row.establishment_name || establishmentName);
        setAccessToken(String(row.access_token));
        return;
      }

      const { data, error: rpcError } = await supabase.rpc(
        'register_public_loyalty_customer_with_referral',
        {
          p_referral_code: referralCode,
          p_first_name: firstName.trim(),
          p_last_name: lastName.trim(),
          p_phone: phone.trim(),
          p_birth_date: birthMonth && birthDay ? `2000-${birthMonth}-${birthDay}` : null,
        },
      );

      if (rpcError) throw rpcError;

      const row = (Array.isArray(data) ? data[0] : data) as ReferralResult | null;
      if (!row?.access_token) throw new Error('Impossible de créer votre carte fidélité.');

      setAccessToken(String(row.access_token));
    } catch (rpcError) {
      const message = rpcError instanceof Error ? rpcError.message : String(rpcError);
      setError(
        message === 'already_registered'
          ? 'Ce numéro est déjà inscrit dans le programme fidélité.'
          : message === 'loyalty_program_disabled'
            ? 'Le programme fidélité est momentanément indisponible.'
            : message === 'referral_limit_reached'
              ? 'Ce client ne peut plus parrainer de nouveaux membres pour le moment.'
              : message,
      );
      setLoading(false);
    }
  }

  if (accessToken) {
    return <Navigate to={`/loyalty/${accessToken}?welcome=1`} replace />;
  }


  if (!referralCode && !establishmentId) {
    return (
      <main className="ky-site-bg min-h-screen bg-[#F4EBDD] px-4 py-8">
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
      <main className="ky-site-bg grid min-h-screen place-items-center bg-[#F4EBDD] px-4">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#4A2C1D] border-t-transparent" />
          <p className="mt-4 text-sm text-[#4A2C1D]/55">Préparation de votre inscription…</p>
        </div>
      </main>
    );
  }

  if (error && isGlobalEnrollment && !establishmentName) {
    return (
      <main className="ky-site-bg grid min-h-screen place-items-center bg-[#F4EBDD] px-4 py-8">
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
  const inputClass = 'mt-1.5 min-h-[50px] w-full rounded-[14px] border-[1.5px] border-[#E6D9C4] bg-[#FBF7F0] px-4 text-base text-[#2B1A12] outline-none transition focus:border-[#4A2C1D]';
  const selectClass = 'min-h-[50px] w-full rounded-[14px] border-[1.5px] border-[#E6D9C4] bg-[#FBF7F0] px-3 text-base text-[#2B1A12] outline-none transition focus:border-[#4A2C1D]';
  const labelClass = 'block text-[13px] font-semibold text-[#2B1A12]';
  const initial = (establishmentName || 'K').trim().charAt(0).toUpperCase();

  return (
    <main className="ky-site-bg min-h-screen bg-[#F4EBDD] px-4 py-6">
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
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#FBF7F0]/75">Membre</p>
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

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className={labelClass}>Prénom *<input value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" autoFocus className={inputClass} placeholder="Prénom" /></label>
            <label className={labelClass}>Nom *<input value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" className={inputClass} placeholder="Nom" /></label>
          </div>
          <label className={labelClass}>Téléphone (WhatsApp) *<input value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" className={inputClass} placeholder="+212 6 12 34 56 78" /></label>
          <label className={labelClass}>Email <span className="font-normal text-[#7A6556]">(facultatif)</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className={inputClass} placeholder="vous@exemple.com" /></label>

          <label className="flex cursor-pointer items-start gap-3 pt-1 text-[13px] leading-5 text-[#5A4436]">
            <input type="checkbox" checked={offersOptIn} onChange={e => setOffersOptIn(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
            <span>Je veux recevoir les offres et nouveautés{establishmentName ? ` de ${establishmentName}` : ''} sur WhatsApp.</span>
          </label>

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

          {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-xs leading-5 text-red-700">{error}</div>}

          <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-[#5A4436]">
            <input type="checkbox" required checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#4A2C1D]" />
            <span>J’accepte les <Link to="/legal/cgu" target="_blank" rel="noopener" className="underline">conditions d’utilisation</Link> et la <Link to="/legal/confidentialite" target="_blank" rel="noopener" className="underline">politique de confidentialité</Link>, y compris l’hébergement de mes données hors du Maroc par les prestataires techniques de Kelyani. *</span>
          </label>
        </div>

        <button type="button" onClick={() => void join()} disabled={!canSubmit || loading} className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#4A2C1D] px-5 text-base font-bold text-[#FBF7F0] shadow-[0_12px_24px_rgba(43,26,18,0.22)] transition disabled:cursor-not-allowed disabled:opacity-40">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Création de votre carte…' : 'Créer ma carte'}
        </button>
      </div>
    </main>
  );
}
