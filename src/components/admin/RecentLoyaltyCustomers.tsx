import { RefreshCw, UserPlus } from 'lucide-react';
import type { RecentLoyaltyCustomer } from '@/hooks/useRecentLoyaltyCustomers';

type RecentLoyaltyCustomersProps = {
  customers: RecentLoyaltyCustomer[];
  loading: boolean;
  error: Error | null;
  onRetry: () => void | Promise<void>;
};

function formatDate(createdAt: string): string {
  const timestamp = Date.parse(createdAt);

  if (Number.isNaN(timestamp)) {
    return 'Date inconnue';
  }

  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(timestamp));
}

function getCustomerName(customer: RecentLoyaltyCustomer): string {
  return [customer.first_name, customer.last_name]
    .filter(Boolean)
    .join(' ')
    .trim() || 'Client';
}

export default function RecentLoyaltyCustomers({
  customers,
  loading,
  error,
  onRetry,
}: RecentLoyaltyCustomersProps) {
  return (
    <section
      className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 shadow-soft"
      aria-labelledby="recent-loyalty-customers-title"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]/45">
            Fidélité
          </p>
          <h3
            id="recent-loyalty-customers-title"
            className="mt-1 text-lg font-semibold text-[#2B1A12]"
          >
            Clients récents
          </h3>
        </div>

        {!loading && !error && customers.length > 0 && (
          <span className="rounded-full bg-[#E6D9C4]/5 px-3 py-1.5 text-[10px] font-semibold text-[#4A2C1D]">
            {customers.length} client{customers.length > 1 ? 's' : ''}
          </span>
        )}
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="space-y-2" aria-label="Chargement des clients fidélité récents">
            {[1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-2xl border border-[#E6D9C4] p-3"
              >
                <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-[#EFE4D2]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3 w-36 animate-pulse rounded bg-[#EFE4D2]" />
                  <div className="h-2.5 w-48 max-w-full animate-pulse rounded bg-[#EFE4D2]" />
                </div>
                <div className="h-6 w-20 animate-pulse rounded-full bg-[#EFE4D2]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 text-center">
            <p className="text-sm font-semibold text-[#2B1A12]">
              Impossible de charger les clients fidélité récents.
            </p>
            <button
              type="button"
              onClick={() => void onRetry()}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] transition hover:bg-[#E6D9C4]-light"
            >
              <RefreshCw size={14} />
              Réessayer
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E6D9C4] bg-[#FBF7F0] p-8 text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-[#E6D9C4]/5 text-[#4A2C1D]">
              <UserPlus size={18} />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#2B1A12]">
              Aucun client fidélité récent
            </p>
            <p className="mt-1 text-xs text-[#2B1A12]/65">
              Les nouveaux membres du programme apparaîtront ici.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {customers.map((customer) => {
              const visitLabel =
                customer.visit_count === 1
                  ? '1 visite'
                  : `${customer.visit_count} visites`;

              return (
                <div
                  key={customer.id}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6D9C4] p-3 transition hover:border-[#E6D9C4] hover:bg-[#FBF7F0]"
                >
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E6D9C4]/10 text-[#4A2C1D]">
                    <UserPlus size={17} strokeWidth={1.9} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#2B1A12]">
                      {getCustomerName(customer)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#2B1A12]/65">
                      {customer.establishment_name} · membre depuis{' '}
                      {formatDate(customer.created_at)}
                    </p>
                  </div>

                  <span
                    className={
                      customer.visit_count > 0
                        ? 'shrink-0 rounded-full bg-[#E6D9C4]/10 px-2.5 py-1.5 text-[10px] font-semibold text-[#4A2C1D]'
                        : 'shrink-0 rounded-full bg-[#EFE4D2] px-2.5 py-1.5 text-[10px] font-medium text-[#2B1A12]/65'
                    }
                  >
                    {visitLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

