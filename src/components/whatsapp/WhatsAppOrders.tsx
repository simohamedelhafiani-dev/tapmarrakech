import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Order = {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  items: Array<{ name: string; qty: number; price: number }>;
  total: number;
  delivery_fee: number;
  fulfilment: 'pickup' | 'delivery';
  address: string | null;
  note: string | null;
  status: 'new' | 'accepted' | 'rejected' | 'done';
  created_at: string;
};

const STATUS: Record<Order['status'], string> = { new: 'Nouvelle', accepted: 'Acceptée', rejected: 'Refusée', done: 'Terminée' };

/** Orders taken by the WhatsApp assistant, refreshed while the page is open. */
export default function WhatsAppOrders({ establishmentId }: { establishmentId: string }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', { body: { action: 'list_orders', establishmentId } });
    if (error || !Array.isArray(data?.orders)) { setNotice('Impossible de charger les commandes.'); return; }
    setNotice((n) => (n === 'Impossible de charger les commandes.' ? '' : n));
    setOrders(data.orders as Order[]);
  }, [establishmentId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 20_000);
    const onOrder = () => void load();
    window.addEventListener('kelyani:whatsapp-order', onOrder);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('kelyani:whatsapp-order', onOrder);
    };
  }, [load]);

  async function setStatus(order: Order, status: 'accepted' | 'rejected' | 'done') {
    if (busy) return;
    if (status === 'rejected' && !window.confirm(`Refuser la commande de ${order.customer_name} ? Le client sera prévenu.`)) return;
    setBusy(order.id); setNotice('');
    const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', { body: { action: 'set_order_status', establishmentId, orderId: order.id, status } });
    setBusy('');
    if (error || !data?.success) { setNotice('Modification impossible. Réessayez.'); return; }
    setOrders(data.orders as Order[]);
    if (data.notified === false) setNotice('Commande mise à jour, mais le message au client n’est pas parti. Prévenez-le depuis la boîte WhatsApp.');
  }

  const button = 'rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40';

  return (
    <section className="mb-4 rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
      <h2 className="font-semibold">Commandes WhatsApp</h2>
      {notice && <p role="status" className="mt-2 rounded-lg bg-[#F6E7CF] p-2 text-xs">{notice}</p>}
      {orders && orders.length === 0 && <p className="mt-2 text-sm text-[#2B1A12]/60">Aucune commande pour le moment.</p>}
      <ul className="mt-3 space-y-2">
        {(orders ?? []).map((o) => (
          <li key={o.id} className={`rounded-xl border p-3 ${o.status === 'new' ? 'border-[#8A5226] bg-[#F4EBDD]' : 'border-[#E6D9C4]'}`}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold">{o.customer_name}{o.customer_phone ? ` · ${o.customer_phone}` : ''}</p>
              <span className="shrink-0 text-xs font-semibold text-[#8A5226]">{STATUS[o.status]}</span>
            </div>
            <p className="text-[11px] text-[#2B1A12]/60">{new Date(o.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · {o.fulfilment === 'delivery' ? 'Livraison' : 'À emporter'}</p>
            <ul className="mt-1 text-sm">
              {o.items.map((i, index) => <li key={index}>{i.qty} × {i.name}</li>)}
            </ul>
            {Number(o.delivery_fee) > 0 && <p className="text-xs">Dont livraison : {o.delivery_fee} MAD</p>}
            <p className="text-sm font-semibold">{o.total} MAD</p>
            {o.address && <p className="break-words text-xs">Adresse : {o.address}</p>}
            {o.note && <p className="break-words text-xs">Note : {o.note}</p>}
            <div className="mt-2 flex gap-2">
              {o.status === 'new' && <>
                <button type="button" disabled={busy === o.id} onClick={() => void setStatus(o, 'accepted')} className={`${button} bg-[#8A5226] text-[#FBF7F0]`}>Accepter</button>
                <button type="button" disabled={busy === o.id} onClick={() => void setStatus(o, 'rejected')} className={`${button} border border-[#D8C7AE]`}>Refuser</button>
              </>}
              {o.status === 'accepted' && <button type="button" disabled={busy === o.id} onClick={() => void setStatus(o, 'done')} className={`${button} border border-[#D8C7AE]`}>Terminée</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
