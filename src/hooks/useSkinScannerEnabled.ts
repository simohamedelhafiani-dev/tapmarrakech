import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Établissement pour lequel le scanner est activé (null sinon). */
export function useSkinScannerEnabled(userId: string | undefined) {
  const [state, setState] = useState<{ loading: boolean; establishmentId: string | null; standaloneSlug: string | null }>({ loading: true, establishmentId: null, standaloneSlug: null });

  useEffect(() => {
    let active = true;
    let request = 0;
    const load = async () => {
      const id = ++request;
      let establishmentId: string | null = null;
      let standaloneSlug: string | null = null;
      if (userId) {
        const { data } = await supabase.rpc('get_my_establishments');
        const list = (data ?? []) as { id: string; slug: string }[];
        let stored: string | null = null;
        try { stored = window.localStorage.getItem(`tapmarrakech:selected-establishment:${userId}`); } catch { /* stockage bloqué */ }
        const selected = list.find((e) => e.id === stored) ?? list[0];
        if (selected) {
          const { data: setting } = await supabase.from('skin_scanner_settings')
            .select('enabled, standalone').eq('establishment_id', selected.id).maybeSingle();
          if (setting?.enabled) {
            establishmentId = selected.id;
            if (setting.standalone) standaloneSlug = selected.slug;
          }
        }
      }
      if (active && id === request) setState({ loading: false, establishmentId, standaloneSlug });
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
