import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Whether the manager has WhatsApp orders switched on, and how many are waiting. */
export function useOrdersTab(userId?: string | null) {
  const [state, setState] = useState({ enabled: false, pending: 0 });

  useEffect(() => {
    if (!userId) { setState({ enabled: false, pending: 0 }); return; }
    let active = true;
    const load = async () => {
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const [establishments, orders] = await Promise.all([
        supabase.rpc('get_my_order_establishments'),
        supabase.rpc('get_my_recent_whatsapp_orders', { p_since: since }),
      ]);
      if (!active || establishments.error) return;
      const rows = (orders.data ?? []) as { status: string }[];
      setState({ enabled: (establishments.data ?? []).length > 0, pending: rows.filter((o) => o.status === 'new').length });
    };
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    const reload = () => void load();
    const events = ['kelyani:whatsapp-order', 'kelyani:orders-changed'];
    events.forEach((name) => window.addEventListener(name, reload));
    return () => {
      active = false;
      window.clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, reload));
    };
  }, [userId]);

  return state;
}
