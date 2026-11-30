import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { sanitizeUserMessage } from '@/lib/userError';

type Tone = 'success' | 'error' | 'info';
type Toast = { id: number; message: string; tone: Tone };

const listeners = new Set<(toast: Toast) => void>();
let nextId = 1;

function guessTone(message: string): Tone {
  if (/impossible|erreur|échec|invalide|refus|introuvable|expiré|insuffisant|manquant|n’est pas|n'est pas|déjà/i.test(message)) return 'error';
  if (/succès|validé|enregistré|ajouté|copié|publié|créé|mis à jour|appliqué|✅|🎉/i.test(message)) return 'success';
  return 'info';
}

/** Shows a short in-app message (replaces the browser alert box). */
export function showToast(message: unknown, tone?: Tone) {
  const text = sanitizeUserMessage(message);
  if (!text) return;
  const toast = { id: nextId++, message: text, tone: tone ?? guessTone(text) };
  listeners.forEach((listener) => listener(toast));
}

/**
 * The app used window.alert() for feedback in many places. Native alert boxes block the
 * page, look like a browser error in the installed app and print technical details; they
 * are routed to the in-app toaster instead.
 */
export function installAlertReplacement() {
  window.alert = (message?: unknown) => showToast(message);
}

export default function AppToaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const onToast = (toast: Toast) => {
      setToasts((current) => [...current.filter((item) => item.message !== toast.message), toast].slice(-3));
      window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== toast.id)), toast.tone === 'error' ? 7000 : 4500);
    };
    listeners.add(onToast);
    return () => { listeners.delete(onToast); };
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[200] flex flex-col items-center gap-2 px-3" aria-live="polite" role="status">
      {toasts.map((toast) => {
        const Icon = toast.tone === 'error' ? AlertTriangle : toast.tone === 'success' ? CheckCircle2 : Info;
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-[0_18px_50px_rgba(43,26,18,0.18)] ${toast.tone === 'error' ? 'border-[#B4533A]/30 bg-[#FFF4F0] text-[#5A2414]' : toast.tone === 'success' ? 'border-[#4A2C1D]/20 bg-[#FBF7F0] text-[#2B1A12]' : 'border-[#E6D9C4] bg-[#FBF7F0] text-[#2B1A12]'}`}
          >
            <Icon size={18} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1 leading-5">{toast.message.split('\n').filter(Boolean).map((line, index) => <span key={index} className="block">{line}</span>)}</p>
            <button type="button" onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))} className="shrink-0 opacity-60 hover:opacity-100" aria-label="Fermer">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
