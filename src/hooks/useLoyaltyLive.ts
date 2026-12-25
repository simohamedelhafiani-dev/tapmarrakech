import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Calls onChange as soon as a loyalty customer or transaction changes for one of
 * these establishments (row level security limits what each account receives).
 */
export function useLoyaltyLive(establishmentIds: string[], onChange: () => void) {
  const handler = useRef(onChange);
  handler.current = onChange;
  const key = [...new Set(establishmentIds.filter(Boolean))].sort().join(',');

  useEffect(() => {
    if (!key) return;
    let timer: number | undefined;
    // One scan writes several rows: reload once for the whole burst.
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => handler.current(), 300);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') schedule(); };
    let wasDown = false;
    let channel = supabase.channel(`loyalty-live:${key}:${Math.random().toString(36).slice(2)}`);
    for (const id of key.split(',')) {
      for (const table of ['loyalty_customers', 'loyalty_transactions']) {
        channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `establishment_id=eq.${id}` }, schedule);
      }
    }
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') wasDown = true;
      // Catch up on whatever was missed while the connection was down.
      else if (wasDown) { wasDown = false; schedule(); }
    });
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [key]);
}
