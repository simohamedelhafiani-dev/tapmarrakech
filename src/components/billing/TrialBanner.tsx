import { Link, useLocation } from 'react-router-dom';
import { Clock3, Lock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { BILLING_PATH, billingState, whatsappUrl } from '@/lib/billing';
import { useBillingOverview } from './useBillingOverview';

/** Dashboard-wide notice: trial ending soon (J-7) or subscription expired. Responsible users only. */
export function TrialBanner() {
  const { user, role } = useAuth();
  const { pathname } = useLocation();
  const { overview } = useBillingOverview(role === 'responsible' ? user?.id : null);
  const state = billingState(overview);

  if (role !== 'responsible' || state.kind === 'none' || pathname.startsWith(BILLING_PATH)) return null;

  if (state.kind === 'trial-ending') {
    const title = state.daysLeft <= 0
      ? 'Votre essai se termine aujourd’hui'
      : state.daysLeft === 1
        ? 'Plus qu’1 jour d’essai'
        : `Plus que ${state.daysLeft} jours d’essai`;
    return (
      <section aria-label="Fin de votre essai" className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div className="flex gap-3">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-amber-100">{title}</p>
            <p className="mt-1 text-sm leading-5 text-amber-100/80">
              Votre essai gratuit se termine{state.endLabel ? <> le <strong>{state.endLabel}</strong></> : ' bientôt'}. Choisissez votre formule pour continuer sans interruption : vos clients et leurs points sont conservés.
            </p>
          </div>
        </div>
        <div className="mt-3 flex shrink-0 flex-wrap gap-2 sm:mt-0">
          <Link to={BILLING_PATH} className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--kelyani-accent)] px-4 text-sm font-semibold text-[var(--kelyani-bg)]">
            Choisir ma formule
          </Link>
          <a
            href={whatsappUrl(`Bonjour KELYANI, j’ai une question sur mon abonnement (${overview?.establishment_name ?? ''}).`)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-300/40 px-4 text-sm font-semibold text-amber-100"
          >
            Une question ?
          </a>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Abonnement inactif" className="mb-5 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
      <div className="flex gap-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-300" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-red-100">{state.wasTrial ? 'Votre essai gratuit est terminé' : 'Aucun abonnement actif'}</p>
          <p className="mt-1 text-sm leading-5 text-red-100/80">Vos clients, leurs points et vos avis sont conservés. Réglez votre formule pour tout réactiver.</p>
        </div>
      </div>
      <Link to={BILLING_PATH} className="mt-3 inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-[var(--kelyani-accent)] px-4 text-sm font-semibold text-[var(--kelyani-bg)] sm:mt-0">
        Réactiver mon compte
      </Link>
    </section>
  );
}
