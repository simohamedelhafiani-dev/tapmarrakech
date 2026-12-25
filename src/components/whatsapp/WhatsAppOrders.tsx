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

/** YYYY-MM-DD in Morocco. */
const localDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date(iso));
const dayLabel = (key: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${key}T12:00:00Z`));

/** Orders taken by the WhatsApp assistant, refreshed while the page is open. */
export default function WhatsAppOrders({ establishmentId }: { establishmentId: string }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<'new' | 'all'>('all');
  const [day, setDay] = useState('');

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
    window.dispatchEvent(new Event('kelyani:orders-changed'));
    if (data.notified === false) setNotice('Commande mise à jour, mais le message au client n’est pas parti. Prévenez-le depuis la boîte WhatsApp.');
  }

  // Agenda: one block per day, newest first.
  const shown = (orders ?? []).filter((o) => (view === 'all' || o.status === 'new') && (!day || localDay(o.created_at) === day));
  const days = [...new Set(shown.map((o) => localDay(o.created_at)))];
  const pending = (orders ?? []).filter((o) => o.status === 'new').length;

  const button = 'rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40';

  return (
    <section className="mb-4 rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
      <div className="flex flex-wrap items-center gap-2">
        {([['all', 'Toutes'], ['new', `À traiter (${pending})`]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
            className={`${button} ${view === value ? 'bg-[#8A5226] text-[#FBF7F0]' : 'border border-[#D8C7AE]'}`}>{label}</button>
        ))}
        <input type="date" aria-label="Filtrer par date" value={day} onChange={(e) => setDay(e.target.value)} className="rounded-lg border border-[#D8C7AE] bg-[#F4EBDD] px-2 py-1 text-xs" />
        {day && <button type="button" onClick={() => setDay('')} className={`${button} border border-[#D8C7AE]`}>Toutes les dates</button>}
      </div>
      {notice && <p role="status" className="mt-2 rounded-lg bg-[#F6E7CF] p-2 text-xs">{notice}</p>}
      {orders && shown.length === 0 && <p className="mt-3 text-sm text-[#2B1A12]/60">Aucune commande.</p>}
      {days.map((key) => (
      <div key={key} className="mt-4">
      <h3 className="text-sm font-semibold first-letter:uppercase">{dayLabel(key)}</h3>
      <ul className="mt-2 space-y-2">
        {shown.filter((o) => localDay(o.created_at) === key).map((o) => (
          <li key={o.id} className={`rounded-xl border p-3 ${o.status === 'new' ? 'border-[#8A5226] bg-[#F4EBDD]' : 'border-[#E6D9C4]'}`}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold">{o.customer_name}
                {o.customer_phone && <> · <a href={`tel:+${o.customer_phone.replace(/\D/g, '')}`} className="underline">+{o.customer_phone.replace(/\D/g, '')}</a></>}
              </p>
              <span className="shrink-0 text-xs font-semibold text-[#8A5226]">{STATUS[o.status]}</span>
            </div>
            <p className="text-[11px] text-[#2B1A12]/60">{new Date(o.created_at).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })} · {o.fulfilment === 'delivery' ? 'Livraison' : 'À emporter'}</p>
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
      </div>
      ))}
    </section>
  );
}
