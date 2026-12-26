import { useState } from 'react';
import { Copy, ScanLine, Send, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

/** The counter scanner link of a business, to send to its employees: it opens without any sign-in. */
export default function ShareScannerButton({ establishmentId }: { establishmentId: string }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');

  async function show() {
    setOpen(true);
    setLink('');
    setNote('Préparation du lien…');
    const { data, error } = await supabase
      .from('establishment_scanner_links')
      .select('access_token')
      .eq('establishment_id', establishmentId)
      .maybeSingle();
    if (error || !data?.access_token) {
      setNote('Aucun lien scanner pour cet établissement. Contactez KELYANI.');
      return;
    }
    setLink(`${window.location.origin}/employee?scanner=${encodeURIComponent(data.access_token)}`);
    setNote('');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNote('Lien copié.');
    } catch {
      setNote('Copie impossible : appuyez longuement sur le lien.');
    }
  }

  const message = `Scanner fidélité de la boutique.\n1. Ouvrez ce lien : ${link}\n2. Installez-le : sur iPhone, Safari → Partager → Sur l’écran d’accueil ; sur Android, menu ⋮ → Installer.`;

  return (
    <>
      <button type="button" onClick={() => void show()} disabled={!establishmentId}
        className="flex items-center gap-2 rounded-xl border border-[#4A2C1D]/30 bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold text-[#4A2C1D] disabled:opacity-40">
        <ScanLine size={16} />
        Scanner employés
      </button>
      {open && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 text-[#2B1A12] shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-semibold">Scanner des employés</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer"><X size={18} /></button>
            </div>
            <p className="mt-2 text-sm text-[#2B1A12]/70">
              Envoyez ce lien à vos employés. Ils l’installent sur leur téléphone, sans compte ni mot de passe,
              et les points arrivent directement dans l’application.
            </p>
            {link && (
              <>
                <p className="mt-4 select-all break-all rounded-xl border border-[#E6D9C4] p-3 text-xs">{link}</p>
                <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#4A2C1D] px-4 py-3 text-sm font-semibold text-[#FBF7F0]">
                  <Send size={16} /> Envoyer par WhatsApp
                </a>
                <button type="button" onClick={() => void copy()}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-[#4A2C1D]/30 px-4 py-3 text-sm font-semibold">
                  <Copy size={16} /> Copier le lien
                </button>
                <p className="mt-3 text-xs text-[#2B1A12]/60">Toute personne qui a ce lien peut ajouter des points : ne le donnez qu’à votre équipe.</p>
              </>
            )}
            {note && <p className="mt-3 text-sm" role="status">{note}</p>}
          </div>
        </div>
      )}
    </>
  );
}
