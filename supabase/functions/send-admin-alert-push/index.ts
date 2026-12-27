// Pushes open Google sync alerts to the administrators' devices. Called by pg_cron.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { answerNow } from '../_shared/background.ts';

const publicKey = 'BP6npYG0iStFDilI-plhetrxJ6msUZGBVgMDP9u7ytndT4QzjD1A2q9taxeRX5bEHCoDBjRYjOUXtd1t2ZuXCWA';
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  const cronSecret = Deno.env.get('KELYANI_CRON_SECRET') ?? '';
  if (!cronSecret || req.headers.get('x-kelyani-cron-secret') !== cronSecret) {
    return json({ success: false, error: 'Non autorisé.' }, 401);
  }
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!privateKey) return json({ success: false, error: 'Configuration Web Push incomplète.' }, 503);
  const body = await req.json().catch(() => ({}));

  return answerNow('send-admin-alert-push', () => pushAlerts(privateKey, body));
});

async function pushAlerts(privateKey: string, body: { test?: boolean }): Promise<Response> {
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let alerts: { id: string | null; title: string; message: string | null }[];
    if (body?.test === true) {
      alerts = [{ id: null, title: 'Test KELYANI', message: 'Les alertes de synchronisation arrivent sur cet appareil.' }];
    } else {
      const { data, error } = await db.from('platform_alerts').select('id,title,message')
        .like('category', 'google_sync:%').eq('resolved', false).is('pushed_at', null).limit(10);
      if (error) throw error;
      alerts = data ?? [];
    }
    if (!alerts.length) return json({ success: true, sent: 0 });

    const { data: admins, error: adminsError } = await db.from('profiles').select('id').eq('role', 'admin');
    if (adminsError) throw adminsError;
    const { data: subscriptions, error: subscriptionsError } = await db.from('admin_push_subscriptions')
      .select('id,endpoint,p256dh,auth').in('user_id', (admins ?? []).map((admin) => admin.id));
    if (subscriptionsError) throw subscriptionsError;

    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:notifications@kelyani.com', publicKey, privateKey);

    let sent = 0;
    let failed = 0;
    for (const alert of alerts) {
      let delivered = 0;
      for (const subscription of subscriptions ?? []) {
        try {
          await webpush.sendNotification(
            { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            JSON.stringify({ title: alert.title, body: alert.message ?? '', tag: `admin-alert-${alert.id ?? 'test'}`, data: { url: '/' } }),
            { TTL: 86400, urgency: 'high' },
          );
          delivered++;
        } catch (error) {
          const statusCode = Number((error as { statusCode?: number })?.statusCode ?? 0);
          if (statusCode === 404 || statusCode === 410) {
            await db.from('admin_push_subscriptions').delete().eq('id', subscription.id);
          } else {
            failed++;
            console.error('Admin push failed', statusCode, error instanceof Error ? error.message : error);
          }
        }
      }
      sent += delivered;
      // An alert nobody received stays pending and is retried on the next run.
      if (delivered && alert.id) {
        const { error } = await db.from('platform_alerts').update({ pushed_at: new Date().toISOString() }).eq('id', alert.id);
        if (error) throw error;
      }
    }
    return json({ success: failed === 0, sent, failed });
  } catch (error) {
    console.error('send-admin-alert-push', error);
    return json({ success: false, error: 'Erreur interne.' }, 500);
  }
}
