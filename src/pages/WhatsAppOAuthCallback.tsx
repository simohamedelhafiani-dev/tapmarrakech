import { useMemo } from 'react';
import { Link } from 'react-router-dom';

export default function WhatsAppOAuthCallback() {
  const status = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('error')) return 'error';
    if (params.has('code')) return 'received';
    return 'missing';
  }, []);

  return (
    <main className="ky-site-bg ky-fluid-shout-bg min-h-dvh grid place-items-center bg-[#F4EBDD] px-6">
      <section className="w-full max-w-lg rounded-2xl border border-[#D8C7AE] bg-[#FBF7F0] p-8 text-center text-[#2B1A12] shadow-xl">
        <h1 className="text-2xl font-semibold">Connexion WhatsApp — KELYANI</h1>
        {status === 'error' ? (
          <>
            <p className="mt-4 text-sm text-[#2B1A12]/75">Meta a interrompu ou refusé la connexion. Vous pouvez fermer cette fenêtre et réessayer.</p>
          </>
        ) : status === 'received' ? (
          <>
            <p className="mt-4 text-sm text-[#2B1A12]/75">Retour Meta reçu. La finalisation sécurisée côté serveur n’est pas encore configurée; aucun token n’a été enregistré.</p>
          </>
        ) : (
          <p className="mt-4 text-sm text-[#2B1A12]/75">Aucun retour de connexion Meta détecté dans cette adresse.</p>
        )}
        <Link className="mt-6 inline-flex rounded-lg bg-[#E6D9C4] px-4 py-2 text-[#2B1A12] hover:opacity-90" to="/login">Retour à KELYANI</Link>
      </section>
    </main>
  );
}
