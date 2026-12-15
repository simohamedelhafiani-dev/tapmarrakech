import { ArrowLeft } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import KelyaniMark from '@/components/brand/KelyaniMark';

/**
 * Cadre des pages admin qui vivent hors de l'écran /admin (WhatsApp : connexion,
 * boîte, assistant). Même fond, même barre du haut et mêmes styles de thème que
 * l'administration, au lieu d'une page nue sur le fond par défaut.
 */
export function AdminStandaloneLayout() {
  return (
    <div className="admin-depth-shell min-h-dvh bg-[#F4EBDD] text-[#2B1A12]">
      <header className="admin-depth-topbar sticky top-0 z-50 border-b border-[#E6D9C4] px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))] sm:px-5 lg:py-3">
        <div className="mx-auto flex max-w-[1700px] items-center gap-3">
          <Link to="/admin" className="flex shrink-0 items-center gap-3 text-left" aria-label="KELYANI — administration">
            <KelyaniMark size={56} />
            <div className="hidden leading-none sm:block">
              <p className="font-display text-xl font-semibold tracking-[.08em] text-[#4A2C1D]">KELYANI</p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[.22em] text-[#4A2C1D]/70">Administration</p>
            </div>
          </Link>
          <Link
            to="/admin/whatsapp"
            className="ml-auto inline-flex items-center gap-2 rounded-full border border-[#E6D9C4] bg-[#FBF7F0] px-4 py-2 text-xs font-semibold text-[#4A2C1D] transition hover:border-[#4A2C1D]/50"
          >
            <ArrowLeft size={14} />
            Retour à l’administration
          </Link>
        </div>
      </header>
      <div className="admin-depth-main mx-auto w-full max-w-[1700px] px-3 pb-12 pt-3 sm:px-5 md:px-8 md:pt-6 lg:px-10">
        <Outlet />
      </div>
    </div>
  );
}
