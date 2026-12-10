import { useEffect, useState } from 'react';
import { adminPushSupported, enableAdminPush, isAdminPushEnabled } from '@/lib/adminPush';
import type { Language } from '@/contexts/LanguageContext';

const labels = {
  fr: { enable: 'Recevoir les alertes sur ce téléphone', enabled: 'Alertes activées sur cet appareil ✓', error: 'Activation impossible. Vérifiez que les notifications sont autorisées.' },
  en: { enable: 'Get alerts on this phone', enabled: 'Alerts enabled on this device ✓', error: 'Could not enable. Check that notifications are allowed.' },
  ar: { enable: 'استلام التنبيهات على هذا الهاتف', enabled: 'التنبيهات مفعلة على هذا الجهاز ✓', error: 'تعذر التفعيل. تأكد من السماح بالإشعارات.' },
} as const;

/** Admin-only row in the notification dropdown to subscribe this device to sync alerts. */
export function AdminPushToggle({ language }: { language: Language }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = labels[language] ?? labels.fr;

  useEffect(() => {
    isAdminPushEnabled().then(setEnabled).catch(() => setEnabled(false));
  }, []);

  if (!adminPushSupported()) return null;

  const enable = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await enableAdminPush();
      setEnabled(true);
    } catch (error) {
      console.error('Erreur activation alertes:', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-b border-[#E6D9C4] px-4 py-3">
      {enabled ? (
        <p className="text-[11px] text-[#2B1A12]/70">{t.enabled}</p>
      ) : (
        <button type="button" disabled={busy} onClick={() => void enable()} className="w-full rounded-full bg-[#4A2C1D] px-3 py-2 text-[11px] font-semibold text-[#FBF7F0] disabled:opacity-60">
          {t.enable}
        </button>
      )}
      {failed && <p className="mt-1 text-[10px] text-[#7A2E1D]">{t.error}</p>}
    </div>
  );
}
