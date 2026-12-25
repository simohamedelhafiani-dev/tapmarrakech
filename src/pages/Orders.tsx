import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import WhatsAppOrders from '@/components/whatsapp/WhatsAppOrders';

/** The "Commandes" tab: the agenda of orders taken on WhatsApp. */
export default function Orders() {
  const [establishments, setEstablishments] = useState<{ id: string; name: string }[] | null>(null);
  const [establishmentId, setEstablishmentId] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('get_my_order_establishments');
      if (!alive) return;
      if (error) { setFailed(true); return; }
      const rows = (data ?? []) as { id: string; name: string }[];
      setEstablishments(rows);
      setEstablishmentId(rows[0]?.id ?? '');
    })();
    return () => { alive = false; };
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl p-4 text-[#2B1A12] md:p-8">
      <h1 className="mb-4 text-2xl font-semibold">Commandes</h1>
      {failed && <p role="status" className="text-sm">Impossible de charger les commandes. Rechargez la page.</p>}
      {establishments && establishments.length === 0 && (
        <p className="text-sm">Les commandes ne sont pas activées. <Link to="/dashboard/whatsapp/assistant" className="underline">Activer dans l’assistant WhatsApp</Link></p>
      )}
      {establishments && establishments.length > 1 && (
        <select aria-label="Établissement" value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className="mb-4 w-full rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-3 text-sm">
          {establishments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      {establishmentId && <WhatsAppOrders key={establishmentId} establishmentId={establishmentId} />}
    </main>
  );
}
