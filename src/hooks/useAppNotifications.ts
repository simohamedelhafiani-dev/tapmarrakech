import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Language } from '@/contexts/LanguageContext';
import { useWhatsAppLive, type WhatsAppLiveEvent } from '@/hooks/useWhatsAppLive';

export type AppNotification = {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  tone: 'review' | 'alert' | 'info' | 'whatsapp';
  /** In-app page the notification opens, when there is one. */
  href?: string;
};

type Role = 'admin' | 'responsible' | null | undefined;

const REFRESH_MS = 60_000;
const WINDOW_DAYS = 30;

const copy = {
  fr: {
    syncFailed: 'Synchronisation Google en échec',
    newReview: 'Nouvel avis client',
    newCustomer: 'Nouveau client fidélité',
    joined: (name: string) => `${name} a rejoint le programme de fidélité.`,
    someone: 'Un client',
    pointsAdded: 'Points fidélité ajoutés',
    movement: 'Mouvement fidélité',
    newTransaction: 'Nouvelle transaction fidélité',
    points: (n: number) => `${n} point${Math.abs(n) > 1 ? 's' : ''}`,
    rewardUsed: 'Récompense utilisée',
    pointsUsed: (n: number) => `${n} points utilisés`,
    discount: (n: number) => `remise ${n} DH`,
    newEstablishment: 'Nouvel établissement',
    establishmentAdded: (name: string) => `${name} a été ajouté à la plateforme.`,
    rating: (n: number) => `Note ${n}/5`,
    whatsapp: 'Nouveau message WhatsApp',
    order: 'Nouvelle commande WhatsApp',
    whatsappMedia: (type: string) => `[${type}]`,
  },
  en: {
    syncFailed: 'Google sync failed',
    newReview: 'New customer review',
    newCustomer: 'New loyalty member',
    joined: (name: string) => `${name} joined the loyalty program.`,
    someone: 'A customer',
    pointsAdded: 'Loyalty points added',
    movement: 'Loyalty activity',
    newTransaction: 'New loyalty transaction',
    points: (n: number) => `${n} point${Math.abs(n) > 1 ? 's' : ''}`,
    rewardUsed: 'Reward redeemed',
    pointsUsed: (n: number) => `${n} points redeemed`,
    discount: (n: number) => `${n} MAD discount`,
    newEstablishment: 'New establishment',
    establishmentAdded: (name: string) => `${name} was added to the platform.`,
    rating: (n: number) => `Rating ${n}/5`,
    whatsapp: 'New WhatsApp message',
    order: 'New WhatsApp order',
    whatsappMedia: (type: string) => `[${type}]`,
  },
  ar: {
    syncFailed: 'فشلت مزامنة Google',
    newReview: 'تقييم جديد من عميل',
    newCustomer: 'عضو جديد في برنامج الولاء',
    joined: (name: string) => `انضم ${name} إلى برنامج الولاء.`,
    someone: 'عميل',
    pointsAdded: 'تمت إضافة نقاط الولاء',
    movement: 'نشاط الولاء',
    newTransaction: 'معاملة ولاء جديدة',
    points: (n: number) => `${n} نقطة`,
    rewardUsed: 'تم استخدام مكافأة',
    pointsUsed: (n: number) => `تم استخدام ${n} نقطة`,
    discount: (n: number) => `خصم ${n} درهم`,
    newEstablishment: 'مؤسسة جديدة',
    establishmentAdded: (name: string) => `تمت إضافة ${name} إلى المنصة.`,
    rating: (n: number) => `التقييم ${n}/5`,
    whatsapp: 'رسالة واتساب جديدة',
    order: 'طلب واتساب جديد',
    whatsappMedia: (type: string) => `[${type}]`,
  },
} as const;

type OrderRow = { id: string; establishment_id: string; customer_name: string; total: number; created_at: string };

type WhatsAppRow = {
  id: string;
  establishment_id: string;
  conversation_id: string;
  customer_name: string | null;
  customer_phone: string;
  preview: string;
  message_type: string;
  created_at: string;
};

function showWhatsAppSystemNotification(event: WhatsAppLiveEvent, title: string) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
  // The open Inbox already shows the message.
  if (document.visibilityState === 'visible' && window.location.pathname.endsWith('/whatsapp/inbox')) return;
  try {
    const notification = new Notification(title, {
      body: `${event.customer_name || 'Client'} : ${event.preview || `[${event.message_type}]`}`,
      tag: `whatsapp-${event.conversation_id}`,
      icon: '/favicon.ico',
    });
    notification.onclick = () => {
      window.focus();
      window.location.assign('/dashboard/whatsapp/inbox');
      notification.close();
    };
  } catch {
    // Some mobile browsers only allow notifications from a service worker.
  }
}

/** Two short beeps. Silent if the browser has not allowed sound yet. */
function beep() {
  try {
    const audio = new AudioContext();
    for (const start of [0, 0.25]) {
      const tone = audio.createOscillator();
      tone.frequency.value = 880;
      tone.connect(audio.destination);
      tone.start(audio.currentTime + start);
      tone.stop(audio.currentTime + start + 0.15);
    }
    window.setTimeout(() => void audio.close(), 800);
  } catch { /* no sound on this browser */ }
}

const ORDERS_PATH = '/dashboard/whatsapp/assistant';

function showOrderSystemNotification(event: WhatsAppLiveEvent, title: string) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const options = { body: `${event.customer_name || 'Client'} : ${event.preview}`, tag: `order-${event.order_id}`, icon: '/icon-192.png', data: { url: ORDERS_PATH } };
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => { window.focus(); window.location.assign(ORDERS_PATH); notification.close(); };
  } catch {
    // Mobile browsers only allow notifications from the service worker.
    void navigator.serviceWorker?.getRegistration().then((registration) => registration?.showNotification(title, options));
  }
}

/**
 * Notifications for the admin and manager sessions: new reviews, new loyalty members,
 * points movements, redeemed rewards and (admin only) new establishments, over the last
 * 30 days. Refreshes every minute, when the tab regains focus and when the active
 * establishment changes. Read state is kept per user in localStorage.
 */
export function useAppNotifications({ userId, role, language }: { userId?: string | null; role: Role; language: Language }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const storageKey = userId ? `tapmarrakech:notifications:last-seen:${userId}` : null;
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);
  const requestRef = useRef(0);
  const [liveEstablishmentIds, setLiveEstablishmentIds] = useState<string[]>([]);

  useEffect(() => {
    setLastSeenAt(storageKey ? localStorage.getItem(storageKey) : null);
  }, [storageKey]);

  const load = useCallback(async () => {
    if (!userId || !role) {
      setNotifications([]);
      return;
    }
    const request = ++requestRef.current;
    const t = copy[language] ?? copy.fr;
    const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    setLoading(true);

    try {
      const establishmentIds: string[] = [];
      const names = new Map<string, string>();

      if (role === 'responsible') {
        const { data, error } = await supabase.rpc('get_my_establishments');
        if (error) console.error('Erreur notifications établissements:', error);
        for (const item of (data ?? []) as { id?: string; name?: string }[]) {
          if (!item.id) continue;
          establishmentIds.push(item.id);
          if (item.name) names.set(item.id, item.name);
        }
        if (request === requestRef.current) setLiveEstablishmentIds(establishmentIds);
        if (establishmentIds.length === 0) {
          if (request === requestRef.current) setNotifications([]);
          return;
        }
      }

      const scope = <T extends { in: (column: string, values: string[]) => T }>(query: T) =>
        role === 'responsible' ? query.in('establishment_id', establishmentIds) : query;

      const redemptionQuery = (async () => {
        if (role === 'admin') {
          return supabase.rpc('get_loyalty_redemptions_analytics', { p_since: since, p_establishment_id: null });
        }
        const results = await Promise.all(
          establishmentIds.map((id) => supabase.rpc('get_loyalty_redemptions_analytics', { p_since: since, p_establishment_id: id })),
        );
        const failed = results.find((result) => result.error);
        if (failed?.error) return { data: null, error: failed.error };
        return { data: results.flatMap((result) => result.data ?? []), error: null };
      })();

      const [reviews, customers, transactions, redemptions, establishments, syncAlerts, whatsapp, orders] = await Promise.all([
        scope(supabase.from('reviews').select('id,rating,comment,created_at,establishment_id').gte('created_at', since).order('created_at', { ascending: false }).limit(100)),
        scope(supabase.from('loyalty_customers').select('id,first_name,last_name,created_at,establishment_id').gte('created_at', since).order('created_at', { ascending: false }).limit(100)),
        scope(supabase.from('loyalty_transactions').select('id,type,points,description,created_at,establishment_id').gte('created_at', since).order('created_at', { ascending: false }).limit(100)),
        redemptionQuery,
        role === 'admin'
          ? supabase.from('establishments').select('id,name,created_at').order('created_at', { ascending: false }).limit(500)
          : Promise.resolve({ data: [] as { id: string; name: string; created_at: string }[], error: null }),
        role === 'admin'
          ? supabase.from('platform_alerts').select('id,message,created_at').like('category', 'google_sync:%').eq('resolved', false).order('created_at', { ascending: false }).limit(20)
          : Promise.resolve({ data: [] as { id: string; message: string | null; created_at: string }[], error: null }),
        role === 'responsible'
          ? supabase.rpc('get_my_recent_whatsapp_messages', { p_since: since, p_limit: 50 })
          : Promise.resolve({ data: [] as WhatsAppRow[], error: null }),
        role === 'responsible'
          ? supabase.rpc('get_my_recent_whatsapp_orders', { p_since: since })
          : Promise.resolve({ data: [] as OrderRow[], error: null }),
      ]);

      if (request !== requestRef.current) return;
      for (const [label, result] of [['avis', reviews], ['clients', customers], ['transactions', transactions], ['récompenses', redemptions], ['établissements', establishments], ['alertes', syncAlerts], ['WhatsApp', whatsapp], ['commandes', orders]] as const) {
        if (result.error) console.error(`Erreur notifications ${label}:`, result.error);
      }

      for (const item of (establishments.data ?? []) as { id: string; name: string }[]) names.set(item.id, item.name);
      // Only name the establishment when several are in scope.
      const showVenue = role === 'admin' || establishmentIds.length > 1;
      const venue = (id?: string | null) => (showVenue && id && names.get(id) ? `${names.get(id)} · ` : '');

      const list: AppNotification[] = [
        ...((orders.data ?? []) as OrderRow[]).map((order) => ({
          id: `order-${order.id}`,
          title: t.order,
          description: `${venue(order.establishment_id)}${order.customer_name} · ${order.total} MAD`,
          createdAt: order.created_at,
          tone: 'whatsapp' as const,
          href: ORDERS_PATH,
        })),
        ...((whatsapp.data ?? []) as WhatsAppRow[]).map((message) => ({
          id: `whatsapp-${message.id}`,
          title: t.whatsapp,
          description: `${venue(message.establishment_id)}${message.customer_name || message.customer_phone} : ${message.preview || t.whatsappMedia(message.message_type)}`,
          createdAt: message.created_at,
          tone: 'whatsapp' as const,
          href: '/dashboard/whatsapp/inbox',
        })),
        ...((reviews.data ?? []) as { id: string; rating: number; comment: string | null; created_at: string; establishment_id: string }[]).map((review) => ({
          id: `review-${review.id}`,
          title: t.newReview,
          description: `${venue(review.establishment_id)}${t.rating(Number(review.rating))}${review.comment ? ` — ${String(review.comment).slice(0, 90)}` : ''}`,
          createdAt: review.created_at,
          tone: Number(review.rating) <= 3 ? 'alert' as const : 'review' as const,
        })),
        ...((customers.data ?? []) as { id: string; first_name: string | null; last_name: string | null; created_at: string; establishment_id: string }[]).map((customer) => ({
          id: `loyalty-customer-${customer.id}`,
          title: t.newCustomer,
          description: `${venue(customer.establishment_id)}${t.joined([customer.first_name, customer.last_name].filter(Boolean).join(' ') || t.someone)}`,
          createdAt: customer.created_at,
          tone: 'info' as const,
        })),
        ...((transactions.data ?? []) as { id: string; type: string; points: number | null; description: string | null; created_at: string; establishment_id: string }[]).map((transaction) => ({
          id: `loyalty-transaction-${transaction.id}`,
          title: transaction.type === 'EARN' ? t.pointsAdded : t.movement,
          description: `${venue(transaction.establishment_id)}${t.points(Number(transaction.points ?? 0))} · ${transaction.description || t.newTransaction}`,
          createdAt: transaction.created_at,
          tone: 'info' as const,
        })),
        ...((redemptions.data ?? []) as { id: string; points_used: number | null; discount_amount: number | null; created_at: string; establishment_id?: string | null }[]).map((redemption) => ({
          id: `loyalty-redemption-${redemption.id}`,
          title: t.rewardUsed,
          description: `${venue(redemption.establishment_id)}${t.pointsUsed(Number(redemption.points_used ?? 0))}${redemption.discount_amount ? ` · ${t.discount(Number(redemption.discount_amount))}` : ''}`,
          createdAt: redemption.created_at,
          tone: 'review' as const,
        })),
        ...((establishments.data ?? []) as { id: string; name: string; created_at: string }[])
          .filter((item) => item.created_at >= since)
          .map((item) => ({
            id: `establishment-${item.id}`,
            title: t.newEstablishment,
            description: t.establishmentAdded(item.name),
            createdAt: item.created_at,
            tone: 'info' as const,
          })),
      ];

      // Open sync alerts stay on top until the database resolves them.
      const alerts: AppNotification[] = ((syncAlerts.data ?? []) as { id: string; message: string | null; created_at: string }[]).map((alert) => ({
        id: `alert-${alert.id}`,
        title: t.syncFailed,
        description: alert.message ?? '',
        createdAt: alert.created_at,
        tone: 'alert' as const,
      }));

      setNotifications([...alerts, ...list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())].slice(0, 100));
    } catch (error) {
      console.error('Erreur chargement notifications:', error);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [userId, role, language]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    const onFocus = () => { if (document.visibilityState === 'visible') void load(); };
    const onEstablishment = () => void load();
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('tapmarrakech:establishment-changed', onEstablishment);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('tapmarrakech:establishment-changed', onEstablishment);
    };
  }, [load]);

  // A WhatsApp message from a customer refreshes the bell at once and, when the
  // browser allows it, shows a system notification.
  useWhatsAppLive(role === 'responsible' ? liveEstablishmentIds : [], (event: WhatsAppLiveEvent) => {
    if (event.kind === 'order') {
      void load();
      beep();
      showOrderSystemNotification(event, (copy[language] ?? copy.fr).order);
      // The open orders list reloads at once.
      window.dispatchEvent(new Event('kelyani:whatsapp-order'));
      return;
    }
    if (event.kind !== 'message' || event.direction !== 'inbound') return;
    void load();
    showWhatsAppSystemNotification(event, (copy[language] ?? copy.fr).whatsapp);
  });

  const unread = useMemo(
    () => notifications.filter((item) => !lastSeenAt || new Date(item.createdAt).getTime() > new Date(lastSeenAt).getTime()),
    [notifications, lastSeenAt],
  );

  const markRead = useCallback(() => {
    const now = new Date().toISOString();
    if (storageKey) localStorage.setItem(storageKey, now);
    setLastSeenAt(now);
  }, [storageKey]);

  return { notifications, unread, loading, markRead, refresh: load };
}
