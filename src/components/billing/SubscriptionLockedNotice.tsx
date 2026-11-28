import { Link } from 'react-router-dom';
import { Check, Lock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { BILLING_PATH, billingState, whatsappUrl } from '@/lib/billing';
import { useBillingOverview } from './useBillingOverview';

/**
 * Shown by SubscriptionGuard when a module is not available. Explains WHY:
 * trial over / no active subscription (with the way to pay), or module not in
 * the current plan (with the way to upgrade).
 */
export function SubscriptionLockedNotice({ establishmentId, hasActiveAccess }: { establishmentId: string; hasActiveAccess: boolean }) {
  const { user, role } = useAuth();
  const { overview, loading } = useBillingOverview(user?.id, establishmentId);
  const state = billingState(overview);
  const isResponsible = role === 'responsible';

  if (loading) {
    return <div className="grid min-h-[180px] place-items-center"><span className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--kelyani-accent)] border-t-transparent" /></div>;
  }

  if (!hasActiveAccess && state.kind === 'expired') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-panel)] p-6 text-[var(--kelyani-text)]">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--kelyani-panel-raised)]">
          <Lock className="h-6 w-6 text-[var(--kelyani-accent)]" aria-hidden="true" />
        </div>
        <h2 className="mt-5 text-2xl font-semibold">{state.wasTrial ? 'Votre essai gratuit est terminé' : 'Aucun abonnement actif'}</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--kelyani-muted)]">
          {state.wasTrial ? 'Merci d’avoir testé KELYANI. ' : ''}Pour réactiver ce module, choisissez une formule et réglez votre mois.
        </p>
        <ul className="mt-5 space-y-3 rounded-2xl border border-[var(--kelyani-border)] bg-[var(--kelyani-bg)] p-4 text-sm">
          {['Vos clients, leurs points et vos avis sont conservés.', 'Tout repart où vous l’avez laissé, dès l’activation.', 'Sans engagement : résiliable à tout moment.'].map((line) => (
            <li key={line} className="flex gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--kelyani-accent)]" aria-hidden="true" />{line}</li>
          ))}
        </ul>
        {isResponsible && (
          <div className="mt-5 flex flex-col gap-2">
            <Link to={BILLING_PATH} className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[var(--kelyani-accent)] px-4 text-sm font-semibold text-[var(--kelyani-bg)]">
              Choisir ma formule — dès 399 MAD
            </Link>
            <a
              href={whatsappUrl(`Bonjour KELYANI, je souhaite réactiver mon compte (${overview?.establishment_name ?? ''}).`)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--kelyani-border)] px-4 text-sm font-semibold text-[var(--kelyani-text)]"
            >
              Parler à l’équipe sur WhatsApp
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-6 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#f5f0df] text-forest">🔒</div>
      <h3 className="mt-4 text-sm font-semibold text-ink">Fonctionnalité non incluse</h3>
      <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-ink/50">
        Cette fonctionnalité n’est pas incluse dans l’abonnement actuel de cet établissement.
      </p>
      {isResponsible && (
        <Link to={BILLING_PATH} className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--kelyani-accent)] px-4 text-xs font-semibold text-[var(--kelyani-bg)]">
          Voir les formules
        </Link>
      )}
    </div>
  );
}
