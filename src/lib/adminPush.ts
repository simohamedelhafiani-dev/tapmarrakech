import { supabase } from '@/lib/supabase';
import { LOYALTY_VAPID_PUBLIC_KEY, getLoyaltyPushSubscription } from '@/lib/loyaltyPush';

function urlBase64ToUint8Array(value: string) {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from([...window.atob(base64)].map((char) => char.charCodeAt(0)));
}

export const adminPushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function isAdminPushEnabled() {
  if (!adminPushSupported() || Notification.permission !== 'granted') return false;
  const subscription = await getLoyaltyPushSubscription();
  if (!subscription) return false;
  const { data, error } = await supabase.from('admin_push_subscriptions').select('id').eq('endpoint', subscription.endpoint).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function enableAdminPush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('permission');
  const registration = await navigator.serviceWorker.ready;
  // Loyalty cards on this device share the same key, so an existing subscription is reused.
  let subscription = await getLoyaltyPushSubscription();
  if (!subscription) {
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(LOYALTY_VAPID_PUBLIC_KEY),
    });
  }
  const { endpoint, keys } = subscription.toJSON();
  const { error } = await supabase.from('admin_push_subscriptions')
    .upsert({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth }, { onConflict: 'endpoint' });
  if (error) throw error;
}
