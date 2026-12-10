import { useState } from 'react';
import { AlertTriangle, Bell, Building2, Check, MessageCircle, RefreshCw } from 'lucide-react';
import type { AppNotification } from '@/hooks/useAppNotifications';
import type { Language } from '@/contexts/LanguageContext';
import { AdminPushToggle } from '@/components/AdminPushToggle';

const labels = {
  fr: { title: 'Notifications', recent: (n: number) => `${n} activité${n > 1 ? 's' : ''} récente${n > 1 ? 's' : ''}`, markAll: 'Tout marquer comme lu', empty: 'Aucune notification', upToDate: 'Tout est à jour.', close: 'Fermer les notifications', refresh: 'Actualiser', loading: 'Chargement…' },
  en: { title: 'Notifications', recent: (n: number) => `${n} recent ${n > 1 ? 'activities' : 'activity'}`, markAll: 'Mark all as read', empty: 'No notifications', upToDate: 'You are all caught up.', close: 'Close notifications', refresh: 'Refresh', loading: 'Loading…' },
  ar: { title: 'الإشعارات', recent: (n: number) => `${n} نشاط حديث`, markAll: 'تحديد الكل كمقروء', empty: 'لا توجد إشعارات', upToDate: 'كل شيء محدّث.', close: 'إغلاق الإشعارات', refresh: 'تحديث', loading: 'جارٍ التحميل…' },
} as const;

/** Bell button + dropdown shared by the manager layout and the admin console. */
export function NotificationBell({ notifications, unreadCount, loading, onMarkRead, onRefresh, language, adminAlerts }: {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  onMarkRead: () => void;
  onRefresh: () => void;
  language: Language;
  adminAlerts?: boolean;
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
            <div className="max-h-[min(520px,70dvh)] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <Check size={22} className="mx-auto text-[#4A2C1D]/50" />
                  <p className="mt-2 text-sm font-medium text-[#2B1A12]">{loading ? t.loading : t.empty}</p>
                  {!loading && <p className="mt-1 text-[11px] text-[#2B1A12]/60">{t.upToDate}</p>}
                </div>
              ) : notifications.map((notification) => (
                <div key={notification.id} className="flex gap-3 border-b border-[#E6D9C4] px-4 py-3.5 last:border-0">
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${notification.tone === 'alert' ? 'bg-[#7A2E1D]/10 text-[#7A2E1D]' : 'bg-[#E6D9C4]/40 text-[#4A2C1D]'}`}>
                    {notification.tone === 'alert' ? <AlertTriangle size={16} /> : notification.tone === 'review' ? <MessageCircle size={16} /> : <Building2 size={16} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#2B1A12]">{notification.title}</p>
                    <p className="mt-1 text-[11px] leading-4 text-[#2B1A12]/70">{notification.description}</p>
                    <p className="mt-1 text-[9px] text-[#2B1A12]/55">{new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(notification.createdAt))}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
