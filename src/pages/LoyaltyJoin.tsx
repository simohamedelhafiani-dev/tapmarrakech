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
          <p className="mt-2 text-sm leading-6 text-[#2B1A12]/45">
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
          <p className="mt-2 text-sm leading-6 text-[#2B1A12]/45">{error}</p>
        </div>
      </main>
    );
  }

  const title = isGlobalEnrollment ? 'Bienvenue chez vous' : 'Rejoignez le programme fidélité';
  const description = isGlobalEnrollment
    ? 'Créez votre carte fidélité' + (establishmentName ? ' de ' + establishmentName : '') + ' en quelques secondes.'
    : 'Vous avez été invité par un client. Créez votre carte fidélité pour recevoir vos avantages.';

  return (
    <main className="ky-site-bg min-h-screen bg-[#F4EBDD] px-3 py-5 sm:px-4 sm:py-8">
      <div className="mx-auto max-w-md">
        <section className="overflow-hidden rounded-[2rem] border border-[#2B1A12]/10 bg-[#FBF7F0] shadow-luxury">
          <div className="bg-[#FBF7F0] px-6 py-7 text-[#2B1A12]">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-electric-gradient text-[#FBF7F0]">
                <Gift className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-[#2B1A12]/55">
                  KELYANI · PROGRAMME FIDÉLITÉ
                </p>
                {establishmentName && (
                  <p className="mt-1 truncate text-sm font-semibold text-[#2B1A12]">{establishmentName}</p>
                )}
              </div>
            </div>

            <h1 className="mt-6 font-display text-3xl leading-tight">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-[#2B1A12]/65">{description}</p>
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#2B1A12]/35">Vos coordonnées</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-[#2B1A12]/55">Prénom *<input value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" autoFocus className="mt-1.5 w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-4 py-3 text-sm outline-none focus:border-[#4A2C1D]" placeholder="Prénom" /></label>
                <label className="block text-xs font-semibold text-[#2B1A12]/55">Nom *<input value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" className="mt-1.5 w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-4 py-3 text-sm outline-none focus:border-[#4A2C1D]" placeholder="Nom" /></label>
              </div>
            </div>
            <label className="block text-xs font-semibold text-[#2B1A12]/55">Téléphone *<input value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" className="mt-1.5 w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-4 py-3 text-sm outline-none focus:border-[#4A2C1D]" placeholder="+212 6 12 34 56 78" /></label>
            <label className="block text-xs font-semibold text-[#2B1A12]/55">Email <span className="font-normal text-[#2B1A12]/25">(facultatif)</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-4 py-3 text-sm outline-none focus:border-[#4A2C1D]" placeholder="vous@exemple.com" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[#2B1A12]/55">
                Jour et mois de naissance <span className="font-normal text-[#2B1A12]/25">(facultatif)</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <select
                    value={birthDay}
                    onChange={e => setBirthDay(e.target.value)}
                    className="w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-3 py-3 text-sm outline-none focus:border-[#4A2C1D]"
                  >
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
                    onChange={e => {
                      const month = e.target.value;
                      setBirthMonth(month);
                      if (birthDay && month && Number(birthDay) > new Date(2000, Number(month), 0).getDate()) {
                        setBirthDay('');
                      }
                    }}
                    className="w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-3 py-3 text-sm outline-none focus:border-[#4A2C1D]"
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
              </label>
              <label className="block text-xs font-semibold text-[#2B1A12]/55">Fréquence de visite<select value={visitFrequency} onChange={e => setVisitFrequency(e.target.value as typeof visitFrequency)} className="mt-1.5 w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-3 py-3 text-sm outline-none focus:border-[#4A2C1D]"><option value="">Je ne sais pas</option><option value="WEEKLY">Chaque semaine</option><option value="MONTHLY">Chaque mois</option><option value="OCCASIONAL">Occasionnellement</option></select></label>
            </div>
            <div className="rounded-2xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-4">
              <p className="text-xs font-semibold text-[#2B1A12]">Ce qui vous intéresse</p><p className="mt-1 text-[10px] leading-4 text-[#2B1A12]/35">Choisissez ce que vous souhaitez recevoir. Cela aide l’établissement à vous envoyer des offres plus pertinentes.</p>
              <div className="mt-3 flex flex-wrap gap-2">{interestOptions.map((interest) => { const active = interests.includes(interest); return <button key={interest} type="button" onClick={() => setInterests(current => active ? current.filter(item => item !== interest) : [...current, interest])} className={`rounded-full border px-3 py-2 text-[10px] font-semibold transition ${active ? 'border-[#4A2C1D] bg-[#E6D9C4]/15 text-[#4A2C1D]' : 'border-[#2B1A12]/10 bg-[#EFE4D2] text-[#2B1A12]/45 hover:border-[#4A2C1D]/40'}`}>{interest}</button>; })}</div>
            </div>
            <div className="rounded-2xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-4">
              <p className="text-xs font-semibold text-[#2B1A12]">Notifications</p>
              <label className="mt-3 flex cursor-pointer items-start gap-3 text-[11px] leading-5 text-[#2B1A12]/55"><input type="checkbox" checked={notificationConsent} onChange={e => setNotificationConsent(e.target.checked)} className="mt-1 accent-[#4A2C1D]" /><span>J’accepte de recevoir des notifications et offres personnalisées.</span></label>
              {notificationConsent && <label className="mt-3 block text-[10px] font-semibold text-[#2B1A12]/45">Canal préféré<select value={preferredChannel} onChange={e => setPreferredChannel(e.target.value as typeof preferredChannel)} className="mt-1.5 w-full rounded-xl border border-[#2B1A12]/10 bg-[#EFE4D2] px-3 py-2.5 text-xs text-[#2B1A12] outline-none focus:border-[#4A2C1D]"><option value="WHATSAPP">WhatsApp</option><option value="SMS">SMS</option><option value="EMAIL">Email</option><option value="PUSH">Notifications téléphone</option></select></label>}
              <label className="mt-3 flex cursor-pointer items-start gap-3 text-[11px] leading-5 text-[#2B1A12]/55"><input type="checkbox" checked={marketingConsent} onChange={e => setMarketingConsent(e.target.checked)} className="mt-1 accent-[#4A2C1D]" /><span>J’accepte les communications commerciales et offres promotionnelles.</span></label>
            </div>
            {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-xs leading-5 text-red-700">{error}</div>}
            <label className="flex cursor-pointer items-start gap-3 text-[11px] leading-5 text-[#2B1A12]/60"><input type="checkbox" required checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} className="mt-1 accent-[#4A2C1D]" /><span>J’accepte les <Link to="/legal/cgu" target="_blank" rel="noopener" className="underline">conditions d’utilisation</Link> et la <Link to="/legal/confidentialite" target="_blank" rel="noopener" className="underline">politique de confidentialité</Link>, y compris l’hébergement de mes données hors du Maroc par les prestataires techniques de Kelyani. *</span></label>
            <button type="button" onClick={() => void join()} disabled={!canSubmit || loading} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#E6D9C4] px-5 py-4 text-sm font-bold text-[#FBF7F0] shadow-lg transition hover:bg-[#E6D9C4] disabled:cursor-not-allowed disabled:opacity-40">{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? 'Création de votre carte…' : 'Créer ma carte fidélité'}</button>
            <p className="text-center text-[10px] leading-4 text-[#2B1A12]/25">Les préférences sont facultatives et servent à personnaliser les communications de l’établissement.</p>

          </div>
        </section>
      </div>
    </main>
  );
}
