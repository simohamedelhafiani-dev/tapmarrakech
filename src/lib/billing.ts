import { supabase } from '@/lib/supabase';
import { BILLING } from '@/config/billing';

export type BillingPlan = {
  id: string;
  name: string;
  price_mad: number;
  features: string[];
};

export type BillingSubscription = {
  status: string;
  plan_name: string | null;
  plan_price_mad: number;
  current_period_end: string | null;
  trial_days: number;
  is_expired: boolean;
};

export type BillingOverview = {
  establishment_id: string;
  establishment_name: string;
  establishment_slug: string | null;
  subscription: BillingSubscription | null;
  plans: BillingPlan[];
};

export const BILLING_PATH = '/dashboard/abonnement';

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function getBillingOverview(establishmentId: string): Promise<BillingOverview | null> {
  const { data, error } = await supabase.rpc('get_my_billing_overview', {
    p_establishment_id: establishmentId,
  });
  if (error) throw error;
  const parsed = parseJson(data);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const overview = parsed as BillingOverview;
  return {
    ...overview,
    plans: Array.isArray(overview.plans)
      ? overview.plans.map((plan) => ({
          ...plan,
          price_mad: Number(plan.price_mad) || 0,
          features: Array.isArray(plan.features) ? plan.features.map(String) : [],
        }))
      : [],
  };
}

/** Same selection rule as the dashboard: stored choice if still accessible, else the first establishment. */
export async function resolveSelectedEstablishmentId(userId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_establishments');
  if (error) throw error;
  const ids = ((data ?? []) as { id?: string }[]).map((row) => row.id).filter(Boolean) as string[];
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(`tapmarrakech:selected-establishment:${userId}`);
  } catch {
    stored = null;
  }
  return stored && ids.includes(stored) ? stored : ids[0] ?? null;
}

export function daysLeft(periodEnd: string | null, now = Date.now()): number | null {
  if (!periodEnd) return null;
  const end = new Date(periodEnd).getTime();
  if (Number.isNaN(end)) return null;
  return Math.ceil((end - now) / 86_400_000);
}

export function formatEndDate(periodEnd: string | null): string {
  if (!periodEnd) return '';
  const date = new Date(periodEnd);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

/** Short, stable transfer reference so a payment can be matched to its establishment. */
export function paymentReference(overview: Pick<BillingOverview, 'establishment_id' | 'establishment_slug'>): string {
  const slugPart = (overview.establishment_slug ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  const idPart = overview.establishment_id.replace(/-/g, '').slice(0, 4).toUpperCase();
  return ['KLY', slugPart, idPart].filter(Boolean).join('-');
}

export function whatsappUrl(message: string): string {
  return `https://wa.me/${BILLING.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export type BillingState =
  | { kind: 'none' }
  | { kind: 'trial-ending'; daysLeft: number; endLabel: string }
  | { kind: 'expired'; wasTrial: boolean };

export function billingState(overview: BillingOverview | null, now = Date.now()): BillingState {
  const sub = overview?.subscription;
  if (!overview) return { kind: 'none' };
  if (!sub) return { kind: 'expired', wasTrial: false };
  if (sub.is_expired) return { kind: 'expired', wasTrial: sub.status === 'trial' };
  if (sub.status === 'trial') {
    const left = daysLeft(sub.current_period_end, now);
    if (left !== null && left <= BILLING.trialWarningDays) {
      return { kind: 'trial-ending', daysLeft: Math.max(left, 0), endLabel: formatEndDate(sub.current_period_end) };
    }
  }
  return { kind: 'none' };
}
