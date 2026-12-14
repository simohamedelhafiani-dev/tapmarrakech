/** Indicateur affiché pendant le chargement d'une page. */
export function PageLoader({ inline = false }: { inline?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`ky-page-loader grid place-items-center ${inline ? 'min-h-[50dvh]' : 'min-h-dvh bg-[var(--kelyani-bg)]'}`}
    >
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#4A2C1D]/20 border-t-[#4A2C1D]" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
