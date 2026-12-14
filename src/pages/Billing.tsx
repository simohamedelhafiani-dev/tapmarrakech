import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, MessageCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { BILLING } from '@/config/billing';
import { billingState, formatEndDate, paymentReference, whatsappUrl, type BillingPlan } from '@/lib/billing';
import { useBillingOverview } from '@/components/billing/useBillingOverview';

type Step = 'plans' | 'pay' | 'sent';

const PLAN_DESCRIPTIONS: Record<string, string> = {
  basic: 'Page publique · Avis & réputation · Contact · Fidélité',
  premium: 'Tout Basic + Menu · Promotions · Analytics',
  enterprise: 'Tout Premium + Assistant IA · Gestion avancée',
};

function sentKey(establishmentId: string) {
  return `kelyani:billing-sent:${establishmentId}`;
}

function readSent(establishmentId: string): { plan: string; at: string } | null {
  try {
    const raw = window.localStorage.getItem(sentKey(establishmentId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--kelyani-border)] px-3 text-sm font-semibold text-[var(--kelyani-text)]"
    >
      {copied ? <Check className="h-4 w-4 text-[var(--kelyani-accent)]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      {copied ? 'Copié' : label}
    </button>
  );
}

export default function Billing() {
  const { user } = useAuth();
  const { overview, loading, error, reload } = useBillingOverview(user?.id);
  const [step, setStep] = useState<Step>('plans');
  const [planId, setPlanId] = useState<string | null>(null);

  const subscription = overview?.subscription ?? null;
  const state = billingState(overview);
  const plans = overview?.plans ?? [];
  const selectedPlan: BillingPlan | undefined = plans.find((plan) => plan.id === planId);
  const reference = overview ? paymentReference(overview) : '';

  // Returning after "J'ai payé" shows the pending screen until the admin activates the plan.
  useEffect(() => {
    if (!overview) return;
    const sent = readSent(overview.establishment_id);
    const activeAndPaid = subscription && !subscription.is_expired && subscription.status === 'active';
    if (sent && !activeAndPaid) {
      const plan = plans.find((item) => item.name === sent.plan);
      if (plan) setPlanId(plan.id);
      setStep('sent');
    }
    if (sent && activeAndPaid) {
      try { window.localStorage.removeItem(sentKey(overview.establishment_id)); } catch { /* ignore */ }
    }
  }, [overview]); // eslint-disable-line react-hooks/exhaustive-deps

  const statusLine = useMemo(() => {
    if (!subscription) return 'Aucun abonnement actif.';
    if (state.kind === 'expired') return subscription.status === 'trial' ? 'Votre essai gratuit est terminé.' : 'Votre abonnement n’est plus actif.';
    const end = formatEndDate(subscription.current_period_end);
    if (subscription.status === 'trial') return `Essai gratuit en cours (formule ${subscription.plan_name ?? 'Premium'})${end ? ` jusqu’au ${end}` : ''}.`;
    return `Formule ${subscription.plan_name ?? ''} active${end ? ` jusqu’au ${end}` : ''}.`;
  }, [subscription, state.kind]);

  if (loading) {
    return <div className="grid min-h-[50dvh] place-items-center"><span className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--kelyani-accent)] border-t-transparent" /></div>;
  }

  if (error || !overview) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-6 text-center text-[var(--kelyani-text)]">
        <h1 className="text-lg font-semibold">Abonnement indisponible</h1>
        <p className="mt-2 text-sm text-[var(--kelyani-muted)]">Impossible de charger votre abonnement pour le moment.</p>
        <div className="mt-5 flex flex-col gap-2">
          <button type="button" onClick={reload} className="min-h-[44px] rounded-xl bg-[var(--kelyani-accent)] px-4 text-sm font-semibold text-[var(--kelyani-bg)]">Réessayer</button>
          <a href={whatsappUrl('Bonjour KELYANI, je souhaite régler mon abonnement.')} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--kelyani-border)] px-4 text-sm font-semibold">Écrire sur WhatsApp</a>
        </div>
      </div>
    );
  }

  const receiptMessage = selectedPlan
    ? `Bonjour KELYANI, j’ai réglé mon abonnement.\nÉtablissement : ${overview.establishment_name}\nFormule : ${selectedPlan.name} (${selectedPlan.price_mad} MAD TTC / mois)\nMotif : ${reference}\nJe joins mon reçu.`
    : '';

  return (
    <div className="mx-auto max-w-xl text-[var(--kelyani-text)]">
      {step === 'plans' && (
        <>
          <div className="ky-fluid-hero ky-fluid-page-hero">
            <h1 className="text-2xl font-semibold">Choisir ma formule</h1>
            <p className="mt-1 text-sm text-[var(--kelyani-muted)]">{statusLine} Prix TTC par mois, sans engagement.</p>
          </div>
          <div className="mt-5 space-y-3">
            {plans.map((plan) => {
              const isTrialPlan = subscription?.status === 'trial' && subscription.plan_name === plan.name;
              const description = PLAN_DESCRIPTIONS[plan.name.trim().toLowerCase()] ?? plan.features.join(' · ');
              return (
                <article key={plan.id} className={`rounded-2xl border p-4 ${isTrialPlan ? 'border-[var(--kelyani-accent)] bg-[var(--kelyani-panel)]' : 'border-[var(--kelyani-border)] bg-[var(--kelyani-panel)]'}`}>
                  {isTrialPlan && <span className="mb-2 inline-block rounded-full bg-[var(--kelyani-accent)] px-2 py-1 text-[11px] font-bold tracking-wide text-[var(--kelyani-bg)]">VOTRE FORMULE D’ESSAI</span>}
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-base font-semibold">{plan.name}</h2>
                    <p className="text-xl font-bold">{plan.price_mad} <span className="text-xs font-medium text-[var(--kelyani-muted)]">MAD/mois</span></p>
                  </div>
                  <p className="mt-1 text-sm leading-5 text-[var(--kelyani-muted)]">{description}</p>
                  <button
                    type="button"
                    onClick={() => { setPlanId(plan.id); setStep('pay'); }}
                    className={`mt-3 min-h-[44px] w-full rounded-xl px-4 text-sm font-semibold ${isTrialPlan ? 'bg-[var(--kelyani-accent)] text-[var(--kelyani-bg)]' : 'border border-[var(--kelyani-border)] text-[var(--kelyani-text)]'}`}
                  >
                    {isTrialPlan ? `Continuer en ${plan.name}` : `Choisir ${plan.name}`}
                  </button>
                </article>
              );
            })}
          </div>
          <p className="mt-5 text-center text-xs text-[var(--kelyani-muted)]">Sans engagement · Résiliation par simple message</p>
        </>
      )}

      {step === 'pay' && selectedPlan && (
        <>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setStep('plans')} aria-label="Retour aux formules" className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--kelyani-border)]">
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="text-2xl font-semibold">Régler mon abonnement</h1>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-4">
            <div>
              <p className="text-xs text-[var(--kelyani-muted)]">Formule choisie</p>
              <p className="font-semibold">{selectedPlan.name} · 1 mois</p>
            </div>
            <p className="text-2xl font-bold">{selectedPlan.price_mad} <span className="text-xs font-medium text-[var(--kelyani-muted)]">MAD TTC</span></p>
          </div>

          <section aria-labelledby="pay-transfer" className="mt-3 rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-4">
            <h2 id="pay-transfer" className="font-semibold">1. Virement bancaire</h2>
            <dl className="mt-3 grid grid-cols-[96px_1fr] gap-y-2 text-sm">
              <dt className="text-[var(--kelyani-muted)]">Bénéficiaire</dt><dd className="font-semibold">{BILLING.beneficiary}</dd>
              {BILLING.bankName && <><dt className="text-[var(--kelyani-muted)]">Banque</dt><dd className="font-semibold">{BILLING.bankName}</dd></>}
              {BILLING.rib && <><dt className="text-[var(--kelyani-muted)]">RIB</dt><dd className="font-semibold tabular-nums break-all">{BILLING.rib}</dd></>}
              <dt className="text-[var(--kelyani-muted)]">Motif</dt><dd className="font-bold text-amber-800">{reference}</dd>
            </dl>
            {!BILLING.rib && (
              <p className="mt-3 text-sm text-[var(--kelyani-muted)]">Demandez notre RIB sur WhatsApp : nous vous l’envoyons immédiatement.</p>
            )}
            <div className="mt-3 flex gap-2">
              {BILLING.rib && <CopyButton value={BILLING.rib} label="Copier le RIB" />}
              <CopyButton value={reference} label="Copier le motif" />
            </div>
          </section>

          <section aria-labelledby="pay-cash" className="mt-3 rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-4">
            <h2 id="pay-cash" className="font-semibold">2. Espèces ou chèque</h2>
            <p className="mt-1 text-sm text-[var(--kelyani-muted)]">Convenez d’un rendez-vous avec l’équipe sur WhatsApp.</p>
          </section>

          <a
            href={whatsappUrl(receiptMessage)}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              try {
                window.localStorage.setItem(sentKey(overview.establishment_id), JSON.stringify({ plan: selectedPlan.name, at: new Date().toISOString() }));
              } catch { /* the pending screen still shows for this visit */ }
              setStep('sent');
            }}
            className="mt-5 flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#1F6B4A] px-4 text-[15px] font-semibold text-white"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            J’ai payé : envoyer mon reçu
          </a>
          <p className="mt-2 text-center text-xs text-[var(--kelyani-muted)]">Ouvre WhatsApp avec un message prérempli (formule, montant, motif). Joignez la photo du reçu.</p>
        </>
      )}

      {step === 'sent' && (
        <div className="rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-6">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100">
            <Check className="h-7 w-7 text-[#1F6B4A]" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold">Merci, nous vérifions votre paiement</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--kelyani-muted)]">
            Dès réception, votre abonnement{selectedPlan ? ` ${selectedPlan.name}` : ''} est activé. Vous recevez la confirmation sur WhatsApp et ce bandeau disparaît.
          </p>
          <ol className="mt-5 space-y-3 text-sm">
            <li className="flex items-center gap-3"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#1F6B4A] text-xs font-bold text-white">1</span>Reçu envoyé</li>
            <li className="flex items-center gap-3 font-semibold"><span className="grid h-7 w-7 place-items-center rounded-full bg-amber-300 text-xs font-bold text-black">2</span>Vérification par l’équipe</li>
            <li className="flex items-center gap-3 text-[var(--kelyani-muted)]"><span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--kelyani-panel-raised)] text-xs font-bold">3</span>Abonnement activé</li>
          </ol>
          <div className="mt-6 flex flex-col gap-2">
            <a href={whatsappUrl(`Bonjour KELYANI, une question sur mon paiement (motif ${reference}).`)} target="_blank" rel="noreferrer" className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--kelyani-border)] px-4 text-sm font-semibold">Une question ? WhatsApp</a>
            <button type="button" onClick={() => setStep('plans')} className="min-h-[44px] text-sm text-[var(--kelyani-muted)] underline-offset-4 hover:underline">Revoir les formules</button>
          </div>
        </div>
      )}
    </div>
  );
}
