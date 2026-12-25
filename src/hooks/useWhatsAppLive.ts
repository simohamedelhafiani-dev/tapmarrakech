import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

/** What the database broadcasts for each new WhatsApp message (see migration whatsapp_realtime_notifications). */
export type WhatsAppLiveEvent = {
  establishmentId: string;
  /** message: a WhatsApp message was stored. draft: the AI prepared a reply draft. */
  kind: 'message' | 'draft' | 'order';
  message_id?: string;
  order_id?: string;
  conversation_id: string;
  direction: 'inbound' | 'outbound';
  customer_name: string | null;
  preview: string;
  message_type: string;
  created_at: string;
};

/**
 * Calls onEvent as soon as a WhatsApp message is stored for one of these
 * establishments (private Realtime topic "whatsapp:<id>", readable only by people
 * who can manage that establishment's WhatsApp).
 */
export function useWhatsAppLive(establishmentIds: string[], onEvent: (event: WhatsAppLiveEvent) => void) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const key = [...new Set(establishmentIds.filter(Boolean))].sort().join(',');

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const channels: ReturnType<typeof supabase.channel>[] = [];
    (async () => {
      // Private channels authorize with the user's session token.
      await supabase.realtime.setAuth();
      if (cancelled) return;
      for (const id of key.split(',')) {
        const channel = supabase
          .channel(`whatsapp:${id}`, { config: { private: true } })
          .on('broadcast', { event: 'message' }, ({ payload }) => {
            handler.current({ ...(payload as Omit<WhatsAppLiveEvent, 'establishmentId' | 'kind'>), establishmentId: id, kind: 'message' });
          })
          .on('broadcast', { event: 'draft' }, ({ payload }) => {
            handler.current({ ...(payload as Omit<WhatsAppLiveEvent, 'establishmentId' | 'kind'>), establishmentId: id, kind: 'draft' });
          })
          .on('broadcast', { event: 'order' }, ({ payload }) => {
            handler.current({ ...(payload as Omit<WhatsAppLiveEvent, 'establishmentId' | 'kind'>), establishmentId: id, kind: 'order' });
          })
          .subscribe();
        channels.push(channel);
      }
    })();
    return () => {
      cancelled = true;
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [key]);
}
