import { useEffect, useState } from 'react';
import { getBillingOverview, resolveSelectedEstablishmentId, type BillingOverview } from '@/lib/billing';

type State = { overview: BillingOverview | null; loading: boolean; error: boolean };

/**
 * Billing overview of the selected establishment (or of `establishmentId` when given).
 * Follows the dashboard's establishment switcher. Never throws: on failure the
 * caller simply shows nothing billing-related.
 */
export function useBillingOverview(userId: string | null | undefined, establishmentId?: string | null): State & { reload: () => void } {
  const [state, setState] = useState<State>({ overview: null, loading: true, error: false });
  const [token, setToken] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(establishmentId ?? null);

  useEffect(() => {
    setSelectedId(establishmentId ?? null);
  }, [establishmentId]);

  useEffect(() => {
    if (establishmentId) return undefined;
    const onChange = (event: Event) => {
      const nextId = (event as CustomEvent<{ establishmentId?: string }>).detail?.establishmentId;
      if (nextId) setSelectedId(nextId);
      else setToken((value) => value + 1);
    };
    window.addEventListener('tapmarrakech:establishment-changed', onChange);
    return () => window.removeEventListener('tapmarrakech:establishment-changed', onChange);
  }, [establishmentId]);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setState({ overview: null, loading: false, error: false });
      return () => { active = false; };
    }
    setState((previous) => ({ ...previous, loading: true, error: false }));
    (async () => {
      try {
        const id = selectedId ?? (await resolveSelectedEstablishmentId(userId));
        const overview = id ? await getBillingOverview(id) : null;
        if (active) setState({ overview, loading: false, error: false });
      } catch (error) {
        console.error('Chargement de l’abonnement impossible :', error);
        if (active) setState({ overview: null, loading: false, error: true });
      }
    })();
    return () => { active = false; };
  }, [userId, selectedId, token]);

  return { ...state, reload: () => setToken((value) => value + 1) };
}
