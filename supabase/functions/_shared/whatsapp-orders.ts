// Pure helpers for orders taken by the WhatsApp assistant. Prices and totals always
// come from the establishment's menu, never from the model.

export type OrderItem = { id: string; name: string; price: number };
export type OrderOptions = { pickup: boolean; delivery: boolean; deliveryFee: number };
export type OrderContext = OrderOptions & { items: OrderItem[] };
export type OrderRequest = {
  lines: Array<{ ref: string; qty: number }>;
  fulfilment: 'pickup' | 'delivery';
  address: string;
  customer_name: string;
  note: string;
  confirmed: boolean;
};
export type PricedOrder = { items: Array<{ name: string; qty: number; price: number }>; total: number; deliveryFee: number };

export const MAX_ORDER_ITEMS = 120;
const text = (value: unknown, max: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Menu rows that can be ordered: a name and a positive price. */
export function orderableItems(rows: Array<{ id: string; name: string | null; price: number | string | null }>): OrderItem[] {
  return rows
    .map((r) => ({ id: r.id, name: text(r.name, 80), price: Number(r.price) }))
    .filter((r) => r.name && Number.isFinite(r.price) && r.price > 0)
    .slice(0, MAX_ORDER_ITEMS);
}

export function formatOrderCatalogue(ctx: OrderContext): string {
  const ways = [ctx.pickup ? 'à emporter (pickup)' : '', ctx.delivery ? 'livraison (delivery)' : ''].filter(Boolean).join(' ou ');
  const fee = ctx.delivery ? [`Frais de livraison : ${ctx.deliveryFee > 0 ? `${ctx.deliveryFee} MAD, ajoutés automatiquement au total` : 'offerts'}`] : ['Pas de livraison'];
  return [`Modes possibles : ${ways}`, ...fee, ...ctx.items.map((item, i) => `A${i + 1} — ${item.name} — ${item.price} MAD`)].join('\n');
}

export function parseOrderRequest(raw: unknown): OrderRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const lines = (Array.isArray(o.lines) ? o.lines : [])
    .map((l) => ({ ref: text((l as Record<string, unknown>)?.ref, 8).toUpperCase(), qty: Number((l as Record<string, unknown>)?.qty) }))
    .filter((l) => /^A\d{1,3}$/.test(l.ref) && Number.isInteger(l.qty) && l.qty >= 1 && l.qty <= 50);
  if (!lines.length || lines.length > 30) return null;
  return {
    lines,
    fulfilment: o.fulfilment === 'delivery' ? 'delivery' : 'pickup',
    address: text(o.address, 300),
    customer_name: text(o.customer_name, 80),
    note: text(o.note, 300),
    confirmed: o.confirmed === true,
  };
}

/** Null when a reference is unknown. */
export function priceOrder(ctx: OrderContext, order: OrderRequest): PricedOrder | null {
  const items: PricedOrder['items'] = [];
  for (const line of order.lines) {
    const item = ctx.items[Number(line.ref.slice(1)) - 1];
    if (!item) return null;
    items.push({ name: item.name, qty: line.qty, price: item.price });
  }
  const deliveryFee = order.fulfilment === 'delivery' && ctx.delivery ? ctx.deliveryFee : 0;
  const total = Math.round((items.reduce((sum, i) => sum + i.price * i.qty, 0) + deliveryFee) * 100) / 100;
  return { items, total, deliveryFee };
}

export function formatRecap(priced: PricedOrder): string {
  return [
    ...priced.items.map((i) => `• ${i.qty} × ${i.name} — ${Math.round(i.price * i.qty * 100) / 100} MAD`),
    ...(priced.deliveryFee > 0 ? [`• Livraison — ${priced.deliveryFee} MAD`] : []),
    `Total : ${priced.total} MAD`,
  ].join('\n');
}

/** True when one of the establishment's earlier messages showed this total, so a "oui" refers to it. */
export function recapWasShown(history: Array<{ direction: string; body: string | null }>, total: number): boolean {
  return history.some((m) => m.direction === 'outbound' && String(m.body ?? '').includes(`Total : ${total} MAD`));
}

/** What is still missing before a confirmed order can be recorded. */
export function orderProblem(ctx: OrderContext, order: OrderRequest): string | null {
  if (order.fulfilment === 'delivery' ? !ctx.delivery : !ctx.pickup) return ctx.delivery ? 'Nous proposons uniquement la livraison. Quelle est votre adresse ?' : 'Nous proposons uniquement les commandes à emporter. Cela vous convient ?';
  if (!order.customer_name) return 'À quel nom dois-je noter la commande ?';
  if (order.fulfilment === 'delivery' && !order.address) return 'Quelle est votre adresse de livraison ?';
  return null;
}
