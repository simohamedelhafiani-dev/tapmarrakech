import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, BellRing, Building2, Check, MessageCircle, MessageSquareText, RefreshCw } from 'lucide-react';
import type { AppNotification } from '@/hooks/useAppNotifications';
import type { Language } from '@/contexts/LanguageContext';
import { AdminPushToggle } from '@/components/AdminPushToggle';

const labels = {
  fr: { title: 'Notifications', recent: (n: number) => `${n} activité${n > 1 ? 's' : ''} récente${n > 1 ? 's' : ''}`, markAll: 'Tout marquer comme lu', empty: 'Aucune notification', upToDate: 'Tout est à jour.', close: 'Fermer les notifications', refresh: 'Actualiser', loading: 'Chargement…', enableWhatsApp: 'Recevoir une alerte sur cet appareil à chaque message WhatsApp', blockedWhatsApp: 'Alertes bloquées par le navigateur : autorisez les notifications pour ce site dans ses réglages.' },
  en: { title: 'Notifications', recent: (n: number) => `${n} recent ${n > 1 ? 'activities' : 'activity'}`, markAll: 'Mark all as read', empty: 'No notifications', upToDate: 'You are all caught up.', close: 'Close notifications', refresh: 'Refresh', loading: 'Loading…', enableWhatsApp: 'Get an alert on this device for each WhatsApp message', blockedWhatsApp: 'Alerts are blocked by the browser: allow notifications for this site in its settings.' },
  ar: { title: 'الإشعارات', recent: (n: number) => `${n} نشاط حديث`, markAll: 'تحديد الكل كمقروء', empty: 'لا توجد إشعارات', upToDate: 'كل شيء محدّث.', close: 'إغلاق الإشعارات', refresh: 'تحديث', loading: 'جارٍ التحميل…', enableWhatsApp: 'تلقي تنبيه على هذا الجهاز مع كل رسالة واتساب', blockedWhatsApp: 'التنبيهات محظورة من المتصفح: اسمح بالإشعارات لهذا الموقع من الإعدادات.' },
} as const;

/** Bell button + dropdown shared by the manager layout and the admin console. */
function WhatsAppAlertsToggle({ label, blocked }: { label: string; blocked: string }) {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied');
  if (!supported || permission === 'granted') return null;
  if (permission === 'denied') return <p className="border-b border-[#E6D9C4] px-4 py-2 text-[10px] text-[#2B1A12]/60">{blocked}</p>;
  return (
    <button type="button" onClick={() => void Notification.requestPermission().then(setPermission)}
      className="flex w-full items-center gap-2 border-b border-[#E6D9C4] px-4 py-2.5 text-start text-[11px] font-semibold text-[#4A2C1D] hover:bg-[#E6D9C4]/30">
      <BellRing size={14} className="shrink-0" />{label}
    </button>
  );
}

export function NotificationBell({ notifications, unreadCount, loading, onMarkRead, onRefresh, language, adminAlerts, whatsappAlerts }: {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  onMarkRead: () => void;
  onRefresh: () => void;
  language: Language;
  adminAlerts?: boolean;
  whatsappAlerts?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const t = labels[language] ?? labels.fr;
  const locale = language === 'ar' ? 'ar-MA' : language === 'en' ? 'en-GB' : 'fr-FR';

  return (
    <div className="relative" data-i18n-ignore>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            onRefresh();
            onMarkRead();
          }
        }}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-[#E6D9C4] bg-[#FBF7F0] text-[#2B1A12]/85 transition hover:border-[#4A2C1D]/60 hover:text-[#4A2C1D]"
        aria-label={t.title}
        aria-expanded={open}
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-[#4A2C1D] px-1 text-[9px] font-bold text-[#FBF7F0]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label={t.close} onClick={() => setOpen(false)} />
          <div className="fixed inset-x-3 top-20 z-50 overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-[0_24px_80px_rgba(74,44,29,0.193)] sm:absolute sm:inset-x-auto sm:end-0 sm:top-12 sm:w-[360px]">
            <div className="flex items-center justify-between gap-2 border-b border-[#E6D9C4] px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#2B1A12]">{t.title}</p>
                <p className="text-[10px] text-[#2B1A12]/65">{loading && notifications.length === 0 ? t.loading : t.recent(notifications.length)}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onRefresh} className="grid h-8 w-8 place-items-center rounded-full text-[#4A2C1D] hover:bg-[#E6D9C4]/50" aria-label={t.refresh}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
                {notifications.length > 0 && (
                  <button type="button" onClick={onMarkRead} className="text-[10px] font-semibold text-[#4A2C1D]">{t.markAll}</button>
                )}
              </div>
            </div>
            {adminAlerts && <AdminPushToggle language={language} />}
            {whatsappAlerts && <WhatsAppAlertsToggle label={t.enableWhatsApp} blocked={t.blockedWhatsApp} />}
            <div className="max-h-[min(520px,70dvh)] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <Check size={22} className="mx-auto text-[#4A2C1D]/50" />
                  <p className="mt-2 text-sm font-medium text-[#2B1A12]">{loading ? t.loading : t.empty}</p>
                  {!loading && <p className="mt-1 text-[11px] text-[#2B1A12]/60">{t.upToDate}</p>}
                </div>
              ) : notifications.map((notification) => {
                const body = (
                  <>
                    <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${notification.tone === 'alert' ? 'bg-[#7A2E1D]/10 text-[#7A2E1D]' : notification.tone === 'whatsapp' ? 'bg-[#2F6B3A]/10 text-[#2F6B3A]' : 'bg-[#E6D9C4]/40 text-[#4A2C1D]'}`}>
                      {notification.tone === 'alert' ? <AlertTriangle size={16} /> : notification.tone === 'whatsapp' ? <MessageSquareText size={16} /> : notification.tone === 'review' ? <MessageCircle size={16} /> : <Building2 size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#2B1A12]">{notification.title}</p>
                      <p className="mt-1 text-[11px] leading-4 text-[#2B1A12]/70">{notification.description}</p>
                      <p className="mt-1 text-[9px] text-[#2B1A12]/55">{new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(notification.createdAt))}</p>
                    </div>
                  </>
                );
                const rowClass = 'flex gap-3 border-b border-[#E6D9C4] px-4 py-3.5 last:border-0';
                return notification.href
                  ? <Link key={notification.id} to={notification.href} onClick={() => setOpen(false)} className={`${rowClass} hover:bg-[#E6D9C4]/30`}>{body}</Link>
                  : <div key={notification.id} className={rowClass}>{body}</div>;
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
