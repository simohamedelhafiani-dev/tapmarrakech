import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Établissement pour lequel le scanner est activé (null sinon). */
export function useSkinScannerEnabled(userId: string | undefined) {
  const [state, setState] = useState<{ loading: boolean; establishmentId: string | null }>({ loading: true, establishmentId: null });

  useEffect(() => {
    let active = true;
    let request = 0;
    const load = async () => {
      const id = ++request;
      let establishmentId: string | null = null;
      if (userId) {
        const { data } = await supabase.rpc('get_my_establishments');
        const list = (data ?? []) as { id: string }[];
        let stored: string | null = null;
        try { stored = window.localStorage.getItem(`tapmarrakech:selected-establishment:${userId}`); } catch { /* stockage bloqué */ }
        const selected = list.find((e) => e.id === stored)?.id ?? list[0]?.id;
        if (selected) {
          const { data: setting } = await supabase.from('skin_scanner_settings')
            .select('enabled').eq('establishment_id', selected).maybeSingle();
          if (setting?.enabled) establishmentId = selected;
        }
      }
      if (active && id === request) setState({ loading: false, establishmentId });
    };
    void load();
    const reload = () => void load();
    window.addEventListener('tapmarrakech:establishment-changed', reload);
    return () => {
      active = false;
      window.removeEventListener('tapmarrakech:establishment-changed', reload);
    };
  }, [userId]);

  return state;
}
