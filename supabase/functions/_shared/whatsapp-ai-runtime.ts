// Runtime side of the WhatsApp AI assistant: loads data, calls OpenAI, stores
// drafts and (only in "auto" mode) sends replies. Used by whatsapp-webhook and
// whatsapp-ai-assistant. All callers pass a service-role client.
import {
  type AgendaResource,
  type AgendaService,
  type AgendaSettings,
  type BookingRequest,
  type BusyPeriod,
  computeFreeSlots,
  isTableBusiness,
  MAX_AI_PARTY_SIZE,
  formatAvailability,
  formatLocalDay,
  matchSlot,
  normalizeAgendaPhone,
  normalizeAgendaSettings,
} from './agenda.ts';
import {
  type AiDecision,
  type BookingMode,
  buildKnowledge,
  buildSystemPrompt,
  buildUserPrompt,
  type ChatLine,
  formatDocuments,
  HANDOFF_FALLBACK,
  MAX_AI_DOCUMENTS,
  parseAiDecision,
  wantsHuman,
} from './whatsapp-ai.ts';
import { formatOrderCatalogue, formatRecap, type OrderContext, orderableItems, orderProblem, type OrderRequest, priceOrder, recapWasShown } from './whatsapp-orders.ts';

// deno-lint-ignore no-explicit-any
type Db = any;

export type AiSettings = {
  enabled: boolean; mode: 'draft' | 'auto'; custom_notes: string;
  booking_enabled: boolean; orders_enabled: boolean; order_pickup: boolean; order_delivery: boolean; delivery_fee: number;
};
export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: false, mode: 'draft', custom_notes: '', booking_enabled: true, orders_enabled: false, order_pickup: true, order_delivery: false, delivery_fee: 0,
};
const MAX_AI_REPLIES_PER_CONVERSATION_PER_DAY = 30;
const HUMAN_PAUSE_HOURS = 12;

export async function loadAiSettings(db: Db, establishmentId: string): Promise<AiSettings> {
  const { data, error } = await db.from('whatsapp_ai_settings')
    .select('enabled,mode,custom_notes,booking_enabled,orders_enabled,order_pickup,order_delivery,delivery_fee').eq('establishment_id', establishmentId).maybeSingle();
  if (error) throw new Error('ai_settings_lookup_failed');
  if (!data) return { ...DEFAULT_AI_SETTINGS };
  return {
    enabled: data.enabled === true, mode: data.mode === 'auto' ? 'auto' : 'draft', custom_notes: String(data.custom_notes ?? ''),
    booking_enabled: data.booking_enabled !== false, orders_enabled: data.orders_enabled === true,
    order_pickup: data.order_pickup !== false, order_delivery: data.order_delivery === true,
    delivery_fee: Math.max(Number(data.delivery_fee) || 0, 0),
  };
}

export async function loadKnowledge(db: Db, establishmentId: string) {
  const nowIso = new Date().toISOString();
  const [est, cats, items, promos, loyalty, rewards] = await Promise.all([
    db.from('establishments').select('name,business_type,description,address,city,phone,email,website_url,whatsapp_number,instagram_url,facebook_url,tiktok_url,opening_hours').eq('id', establishmentId).maybeSingle(),
    db.from('menu_categories').select('id,name,description').eq('establishment_id', establishmentId).eq('active', true).order('display_order'),
    db.from('menu_items').select('category_id,name,description,price').eq('establishment_id', establishmentId).eq('active', true).order('display_order').limit(400),
    db.from('promotions').select('name,description,normal_price,promo_price,start_at,end_at').eq('establishment_id', establishmentId).eq('active', true).order('display_order'),
    db.from('loyalty_settings').select('enabled,program_type,points_per_currency,currency,stamp_goal,stamp_reward_name').eq('establishment_id', establishmentId).maybeSingle(),
    db.from('loyalty_rewards').select('name,description,points_required').eq('establishment_id', establishmentId).eq('active', true).order('points_required'),
  ]);
  if (est.error || !est.data) throw new Error('establishment_lookup_failed');
  const promotions = (promos.data ?? []).filter((p: { start_at?: string | null; end_at?: string | null }) =>
    (!p.start_at || p.start_at <= nowIso) && (!p.end_at || p.end_at >= nowIso));
  return buildKnowledge({
    establishment: est.data,
    categories: cats.data ?? [],
    items: items.data ?? [],
    promotions,
    loyalty: loyalty.data ?? null,
    rewards: rewards.data ?? [],
  });
}

/** True when the global OpenAI configuration (Admin → Configuration IA) is usable. Never returns the key. */
export async function aiProviderReady(db: Db): Promise<boolean> {
  const { data } = await db.from('ai_global_settings').select('provider,model,api_key,enabled').eq('id', true).maybeSingle();
  return data?.enabled === true && String(data?.provider ?? '').toLowerCase() === 'openai' && Boolean(String(data?.model ?? '').trim()) && Boolean(String(data?.api_key ?? '').trim());
}

export type AgendaContext = {
  establishmentId: string;
  settings: AgendaSettings;
  mode: Exclude<BookingMode, 'off'>;
  tableBooking: boolean;
  services: AgendaService[];
  resources: AgendaResource[];
  text: string;
};

const PROMPT_DAYS = 7;
const MAX_PROMPT_SERVICES = 12;
const MAX_ACTIVE_AI_BOOKINGS_PER_CONVERSATION = 3;
export const BOOKING_UNAVAILABLE_REPLY = "Désolé, ce créneau vient d'être pris. Voulez-vous que je vous propose un autre horaire ?";

async function loadBusy(db: Db, establishmentId: string, from: Date, to: Date): Promise<BusyPeriod[]> {
  const [appointments, blocks] = await Promise.all([
    db.from('agenda_appointments').select('resource_id,starts_at,ends_at')
      .eq('establishment_id', establishmentId).in('status', ['pending', 'confirmed'])
      .lt('starts_at', to.toISOString()).gt('ends_at', from.toISOString()).limit(5000),
    db.from('agenda_blocks').select('resource_id,starts_at,ends_at')
      .eq('establishment_id', establishmentId)
      .lt('starts_at', to.toISOString()).gt('ends_at', from.toISOString()).limit(2000),
  ]);
  if (appointments.error || blocks.error) throw new Error('agenda_lookup_failed');
  return [...(appointments.data ?? []), ...(blocks.data ?? [])];
}

/**
 * Agenda data for the AI: bookable services and free slots for the next days.
 * Returns null when the agenda or AI booking is off, or nothing is bookable.
 * Only free/busy times are exposed — never other customers' names or details.
 */
export async function loadAgendaContext(db: Db, establishmentId: string, conversationId: string | null, now = new Date()): Promise<AgendaContext | null> {
  const { data: row, error } = await db.from('agenda_settings').select('*').eq('establishment_id', establishmentId).maybeSingle();
  if (error) throw new Error('agenda_lookup_failed');
  const settings = normalizeAgendaSettings(row);
  if (!settings.enabled || !settings.ai_booking_enabled) return null;

  const [services, resources] = await Promise.all([
    db.from('agenda_services').select('id,name,description,duration_minutes,buffer_minutes,price_mad')
      .eq('establishment_id', establishmentId).eq('active', true).eq('bookable_by_ai', true)
      .order('display_order').order('name').limit(MAX_PROMPT_SERVICES),
    db.from('agenda_resources').select('id,name')
      .eq('establishment_id', establishmentId).eq('active', true).order('display_order').order('name'),
  ]);
  if (services.error || resources.error) throw new Error('agenda_lookup_failed');
  const serviceRows = (services.data ?? []) as AgendaService[];
  const resourceRows = (resources.data ?? []) as AgendaResource[];
  if (!serviceRows.length || !resourceRows.length) return null;

  const days = Math.min(PROMPT_DAYS, settings.max_days_ahead + 1);
  const busy = await loadBusy(db, establishmentId, now, new Date(now.getTime() + (days + 1) * 86400000));
  const slotsByService = new Map(serviceRows.map((service) => [service.id, computeFreeSlots({ settings, service, resources: resourceRows, busy, now, days })]));
  const nowLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: settings.timezone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(now);
  let text = formatAvailability(serviceRows, slotsByService, { nowLabel });
  if (days < settings.max_days_ahead + 1) text += `\n(Réservations possibles jusqu'à ${settings.max_days_ahead} jours à l'avance : au-delà de cette liste, passe la main à l'équipe.)`;

  if (conversationId) {
    const { data: existing } = await db.from('agenda_appointments').select('service_name,starts_at,status')
      .eq('establishment_id', establishmentId).eq('whatsapp_conversation_id', conversationId)
      .in('status', ['pending', 'confirmed']).gte('starts_at', now.toISOString()).order('starts_at').limit(5);
    if (existing?.length) {
      text += '\n\nRendez-vous déjà pris par CE client :\n' + existing.map((a: { service_name: string; starts_at: string; status: string }) => {
        const p = new Intl.DateTimeFormat('fr-FR', { timeZone: settings.timezone, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(a.starts_at));
        return `- ${a.service_name} · ${p} · ${a.status === 'pending' ? 'en attente de confirmation' : 'confirmé'}`;
      }).join('\n');
    }
  }
  const { data: establishment } = await db.from('establishments').select('business_type').eq('id', establishmentId).maybeSingle();
  const tableBooking = isTableBusiness(establishment?.business_type);
  return { establishmentId, settings, mode: settings.ai_booking_mode, tableBooking, services: serviceRows, resources: resourceRows, text };
}

/** Human-readable summary of a booking request, for previews and logs. */
export function describeBooking(ctx: AgendaContext, booking: BookingRequest): string {
  const service = ctx.services[Number(booking.service.slice(1)) - 1];
  const party = ctx.tableBooking && booking.party_size ? ` · ${booking.party_size} pers.` : '';
  return `${service?.name ?? booking.service}${party} · ${formatLocalDay(booking.date)} à ${booking.time} · ${booking.customer_name}`;
}

/**
 * Re-validates the slot against fresh data and creates the appointment.
 * The exclusion constraint is the final guard against a concurrent booking.
 */
export async function createBookingFromAi(db: Db, ctx: AgendaContext, booking: BookingRequest, opts: {
  conversationId: string;
  customerPhone: string | null;
  autoMode: boolean;
  now?: Date;
}): Promise<{ ok: true; appointmentId: string; status: 'pending' | 'confirmed' } | { ok: false; reason: string }> {
  const now = opts.now ?? new Date();
  const service = ctx.services[Number(booking.service.slice(1)) - 1];
  if (!service) return { ok: false, reason: 'unknown_service' };
  const partySize = ctx.tableBooking ? booking.party_size : undefined;
  if (ctx.tableBooking && !partySize) return { ok: false, reason: 'party_size_missing' };
  if (partySize && partySize > MAX_AI_PARTY_SIZE) return { ok: false, reason: 'party_too_large' };

  const { count } = await db.from('agenda_appointments').select('id', { count: 'exact', head: true })
    .eq('establishment_id', ctx.establishmentId).eq('whatsapp_conversation_id', opts.conversationId)
    .in('status', ['pending', 'confirmed']).gte('starts_at', now.toISOString());
  if ((count ?? 0) >= MAX_ACTIVE_AI_BOOKINGS_PER_CONVERSATION) return { ok: false, reason: 'too_many_bookings' };

  const days = ctx.settings.max_days_ahead + 1;
  const busy = await loadBusy(db, ctx.establishmentId, now, new Date(now.getTime() + (days + 1) * 86400000));
  const slot = matchSlot(computeFreeSlots({ settings: ctx.settings, service, resources: ctx.resources, busy, now, days }), booking);
  if (!slot) return { ok: false, reason: 'slot_unavailable' };

  const status = opts.autoMode && ctx.mode === 'confirm' ? 'confirmed' : 'pending';
  const { data, error } = await db.from('agenda_appointments').insert({
    establishment_id: ctx.establishmentId,
    resource_id: slot.resourceId,
    service_id: service.id,
    service_name: partySize ? `${service.name.slice(0, 105)} · ${partySize} pers.` : service.name.slice(0, 120),
    note: partySize ? `${partySize} personne(s)` : null,
    customer_name: booking.customer_name.slice(0, 120),
    customer_phone: normalizeAgendaPhone(opts.customerPhone),
    starts_at: slot.start.toISOString(),
    ends_at: slot.end.toISOString(),
    status,
    source: 'whatsapp_ai',
    whatsapp_conversation_id: opts.conversationId,
  }).select('id').single();
  if (error || !data) return { ok: false, reason: error?.code === '23P01' ? 'slot_unavailable' : 'booking_insert_failed' };
  return { ok: true, appointmentId: data.id, status };
}

/** The establishment's reference documents, formatted for the prompt. A lookup failure means no documents, never no answer. */
export async function loadDocuments(db: Db, establishmentId: string): Promise<string> {
  const { data, error } = await db.from('whatsapp_ai_documents').select('file_name,content')
    .eq('establishment_id', establishmentId).order('created_at').limit(MAX_AI_DOCUMENTS);
  if (error) {
    console.error('WhatsApp AI documents lookup failed', error.message);
    return '';
  }
  return formatDocuments(data ?? []);
}

export async function generateDecision(db: Db, establishmentName: string, knowledge: string, notes: string, history: ChatLine[], agenda: AgendaContext | null = null, documents = '', orders: OrderContext | null = null): Promise<AiDecision> {
  const { data: settings, error } = await db.from('ai_global_settings')
    .select('provider,model,api_key,enabled,temperature,max_output_tokens').eq('id', true).maybeSingle();
  if (error) throw new Error('ai_provider_lookup_failed');
  const provider = String(settings?.provider ?? '').trim().toLowerCase();
  const model = String(settings?.model ?? '').trim();
  const apiKey = String(settings?.api_key ?? '').trim();
  if (settings?.enabled !== true || provider !== 'openai' || !model || !apiKey) throw new Error('ai_provider_not_configured');
  const temperature = Number(settings?.temperature);
  const maxTokens = Math.min(Math.max(Number(settings?.max_output_tokens) || 1500, 400), 2500);
  const isReasoning = /^(gpt-5|o\d)/i.test(model);

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: [{ type: 'input_text', text: buildSystemPrompt(establishmentName, agenda?.mode ?? 'off', agenda?.tableBooking ?? false, Boolean(orders)) }] },
        { role: 'user', content: [{ type: 'input_text', text: buildUserPrompt(knowledge, notes, history, agenda?.text ?? '', documents, orders ? formatOrderCatalogue(orders) : '') }] },
      ],
      max_output_tokens: maxTokens,
      ...(isReasoning ? { reasoning: { effort: 'low' } } : Number.isFinite(temperature) ? { temperature: Math.min(Math.max(temperature, 0), 1) } : {}),
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`ai_provider_error_${response.status}`);
  const fromOutput = Array.isArray(data?.output)
    ? data.output.flatMap((item: { content?: Array<{ text?: string }> }) => Array.isArray(item?.content) ? item.content.map((part) => part?.text ?? '') : []).join('\n').trim()
    : '';
  const decision = parseAiDecision(String(data?.output_text ?? fromOutput));
  // Without an agenda or a catalogue in the prompt, such an object can only be a hallucination.
  if (!agenda) delete decision.booking;
  if (!orders) delete decision.order;
  return decision;
}

/** Null when orders are off or nothing on the menu has a price. */
export async function loadOrderContext(db: Db, establishmentId: string, settings: AiSettings): Promise<OrderContext | null> {
  if (!settings.orders_enabled || (!settings.order_pickup && !settings.order_delivery)) return null;
  const { data, error } = await db.from('menu_items').select('id,name,price')
    .eq('establishment_id', establishmentId).eq('active', true).order('display_order').order('id').limit(400);
  if (error) throw new Error('menu_lookup_failed');
  const items = orderableItems(data ?? []);
  return items.length ? { items, pickup: settings.order_pickup, delivery: settings.order_delivery, deliveryFee: settings.delivery_fee } : null;
}

const MAX_NEW_ORDERS_PER_CONVERSATION = 3;
const itemsKey = (items: unknown) => Array.isArray(items) ? items.map((i) => `${i.qty}×${i.name}`).sort().join('|') : '';

/** Adds the server-priced recap to the reply and records the order once the customer has confirmed it. */
export async function applyOrder(db: Db, ctx: OrderContext, order: OrderRequest, decision: AiDecision, opts: {
  establishmentId: string; conversationId: string; customerPhone: string; history: ChatLine[];
}): Promise<AiDecision> {
  const handoff = (reason: string): AiDecision => ({ reply: HANDOFF_FALLBACK, handoff: true, reason });
  const priced = priceOrder(ctx, order);
  if (!priced) return handoff('article_inconnu');
  const problem = orderProblem(ctx, order);
  if (problem) return { reply: problem, handoff: false, reason: null };
  const withRecap = { reply: `${decision.reply}\n\n${formatRecap(priced)}`.slice(0, 4096), handoff: false, reason: null };
  if (!order.confirmed) return withRecap;
  if (!recapWasShown(opts.history, priced.total)) {
    return { reply: `Voici votre commande, vous confirmez ?\n\n${formatRecap(priced)}`, handoff: false, reason: null };
  }

  const { data: recent, error } = await db.from('whatsapp_orders').select('items,status,created_at')
    .eq('conversation_id', opts.conversationId).order('created_at', { ascending: false }).limit(10);
  if (error) return handoff('commande_non_enregistree');
  const rows = (recent ?? []) as Array<{ items: unknown; status: string; created_at: string }>;
  // A second "oui" must not create the same order twice.
  if (rows.some((r) => Date.now() - Date.parse(r.created_at) < 15 * 60_000 && itemsKey(r.items) === itemsKey(priced.items))) return withRecap;
  if (rows.filter((r) => r.status === 'new').length >= MAX_NEW_ORDERS_PER_CONVERSATION) return handoff('commandes_multiples');
  const { error: insertError } = await db.from('whatsapp_orders').insert({
    establishment_id: opts.establishmentId,
    conversation_id: opts.conversationId,
    customer_name: order.customer_name,
    customer_phone: opts.customerPhone,
    items: priced.items,
    total: priced.total,
    delivery_fee: priced.deliveryFee,
    fulfilment: order.fulfilment,
    address: order.fulfilment === 'delivery' ? order.address : null,
    note: order.note || null,
  });
  return insertError ? handoff('commande_non_enregistree') : withRecap;
}

type Connection = { id: string; establishment_id: string; phone_number_id: string; access_token_secret_id: string | null; token_expires_at?: string | null; status: string };

/** Sends a text through the Cloud API and records it. requestId makes it idempotent. */
export async function sendWhatsAppText(db: Db, connection: Connection, conversationId: string, customerPhone: string, text: string, requestId: string, metadata: Record<string, unknown>) {
  const graphVersion = Deno.env.get('META_GRAPH_API_VERSION') ?? '';
  if (!/^v[0-9]{2,3}\.[0-9]+$/.test(graphVersion)) throw new Error('graph_version_invalid');
  if (connection.status !== 'active' || !/^\d{5,32}$/.test(connection.phone_number_id) || !connection.access_token_secret_id) throw new Error('whatsapp_not_connected');
  if (connection.token_expires_at && Date.parse(connection.token_expires_at) <= Date.now() + 60_000) throw new Error('whatsapp_token_expired');

  const { data: queued, error: queueError } = await db.from('whatsapp_messages').insert({
    establishment_id: connection.establishment_id,
    conversation_id: conversationId,
    client_request_id: requestId,
    direction: 'outbound',
    message_type: 'text',
    body: text,
    delivery_status: 'queued',
    raw_metadata: { recipient: customerPhone, ...metadata },
  }).select('id').single();
  if (queueError || !queued) {
    if (queueError?.code === '23505') return { duplicate: true };
    throw new Error('message_queue_failed');
  }
  const { data: token, error: tokenError } = await db.rpc('whatsapp_read_secret', { p_secret_id: connection.access_token_secret_id });
  if (tokenError || typeof token !== 'string' || !token) {
    await db.from('whatsapp_messages').update({ delivery_status: 'failed', raw_metadata: { recipient: customerPhone, ...metadata, error: 'token_read_failed' } }).eq('id', queued.id);
    throw new Error('whatsapp_token_unavailable');
  }
  let res: Response;
  try {
    res = await fetch(`https://graph.facebook.com/${graphVersion}/${connection.phone_number_id}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: customerPhone, type: 'text', text: { body: text } }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    await db.from('whatsapp_messages').update({ raw_metadata: { recipient: customerPhone, ...metadata, error: 'provider_network_error', delivery_unknown: true } }).eq('id', queued.id);
    return { pending: true };
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    await db.from('whatsapp_messages').update({ delivery_status: 'failed', raw_metadata: { recipient: customerPhone, ...metadata, error_code: payload?.error?.code ?? null } }).eq('id', queued.id);
    throw new Error('meta_send_rejected');
  }
  const providerMessageId = String(payload?.messages?.[0]?.id ?? '').trim();
  if (providerMessageId) await db.from('whatsapp_messages').update({ provider_message_id: providerMessageId }).eq('id', queued.id);
  await db.from('whatsapp_messages').update({ delivery_status: 'sent' }).eq('id', queued.id).eq('delivery_status', 'queued');
  await db.from('whatsapp_conversations').update({ last_message_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', conversationId);
  return { sent: true };
}

/** Pauses the assistant on a conversation because a team member answered by hand. */
export async function pauseAiForHuman(db: Db, conversationId: string) {
  const until = new Date(Date.now() + HUMAN_PAUSE_HOURS * 3600_000).toISOString();
  await db.from('whatsapp_conversations').update({ ai_paused_until: until, updated_at: new Date().toISOString() }).eq('id', conversationId);
  await db.from('whatsapp_conversations').update({ status: 'open' }).eq('id', conversationId).eq('status', 'waiting_human');
  await db.from('whatsapp_ai_drafts').update({ status: 'superseded', updated_at: new Date().toISOString() }).eq('conversation_id', conversationId).eq('status', 'pending');
}

/**
 * Handles one new inbound customer message: drafts a reply (draft mode) or
 * sends it (auto mode). Never throws to the caller; failures are logged.
 */
export async function handleInboundForAi(db: Db, connection: Connection, conversationId: string, messageId: string, messageType: string, body: string) {
  try {
    if (messageType !== 'text' || !body.trim()) return;
    const settings = await loadAiSettings(db, connection.establishment_id);
    if (!settings.enabled) return;

    const { data: conversation } = await db.from('whatsapp_conversations')
      .select('id,customer_phone,status,ai_paused_until').eq('id', conversationId).maybeSingle();
    if (!conversation) return;
    if (conversation.status === 'waiting_human') return;
    if (conversation.ai_paused_until && Date.parse(conversation.ai_paused_until) > Date.now()) return;

    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { count } = await db.from('whatsapp_ai_drafts').select('id', { count: 'exact', head: true })
      .eq('conversation_id', conversationId).gte('created_at', since);
    if ((count ?? 0) >= MAX_AI_REPLIES_PER_CONVERSATION_PER_DAY) return;

    let decision: AiDecision;
    let agenda: AgendaContext | null = null;
    let orders: OrderContext | null = null;
    let lines: ChatLine[] = [];
    if (wantsHuman(body)) {
      decision = { reply: HANDOFF_FALLBACK, handoff: true, reason: 'demande_client' };
    } else {
      const { data: history } = await db.from('whatsapp_messages').select('direction,body')
        .eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(12);
      lines = [...(history ?? [])].reverse();
      const [knowledge, documents] = await Promise.all([
        loadKnowledge(db, connection.establishment_id),
        loadDocuments(db, connection.establishment_id),
      ]);
      const name = knowledge.text.split('\n')[0].replace(/^#\s*/, '');
      try {
        orders = await loadOrderContext(db, connection.establishment_id, settings);
      } catch (error) {
        console.error('WhatsApp AI menu lookup failed', error instanceof Error ? error.message : error);
      }
      try {
        agenda = settings.booking_enabled ? await loadAgendaContext(db, connection.establishment_id, conversationId) : null;
      } catch (error) {
        console.error('WhatsApp AI agenda lookup failed', error instanceof Error ? error.message : error);
        agenda = null; // answer without booking rather than not at all
      }
      try {
        decision = await generateDecision(db, name, knowledge.text, settings.custom_notes, lines, agenda, documents, orders);
      } catch (error) {
        console.error('WhatsApp AI generation failed', error instanceof Error ? error.message : error);
        return; // no draft: the team answers manually as before
      }
    }

    const { data: draft, error: draftError } = await db.from('whatsapp_ai_drafts').insert({
      establishment_id: connection.establishment_id,
      conversation_id: conversationId,
      inbound_message_id: messageId,
      body: decision.reply.slice(0, 4096),
      needs_handoff: decision.handoff,
      handoff_reason: decision.reason,
    }).select('id').single();
    if (draftError || !draft) return; // duplicate webhook delivery or write failure

    // The draft row above deduplicates webhook retries, so a booking is attempted once per inbound message.
    if (agenda && decision.booking) {
      let booked: Awaited<ReturnType<typeof createBookingFromAi>>;
      try {
        booked = await createBookingFromAi(db, agenda, decision.booking, {
          conversationId,
          customerPhone: String(conversation.customer_phone ?? ''),
          autoMode: settings.mode === 'auto',
        });
      } catch (error) {
        booked = { ok: false, reason: error instanceof Error ? error.message : 'booking_failed' };
      }
      if (booked.ok) {
        await db.from('whatsapp_ai_drafts').update({ appointment_id: booked.appointmentId, updated_at: new Date().toISOString() }).eq('id', draft.id);
      } else {
        console.error('WhatsApp AI booking refused', booked.reason);
        decision = booked.reason === 'too_many_bookings'
          ? { reply: HANDOFF_FALLBACK, handoff: true, reason: 'reservations_multiples' }
          : booked.reason === 'party_too_large'
          ? { reply: HANDOFF_FALLBACK, handoff: true, reason: 'groupe' }
          : booked.reason === 'party_size_missing'
          ? { reply: 'Pour combien de personnes souhaitez-vous réserver ?', handoff: false, reason: null }
          : { reply: BOOKING_UNAVAILABLE_REPLY, handoff: false, reason: null };
        await db.from('whatsapp_ai_drafts').update({ body: decision.reply, needs_handoff: decision.handoff, handoff_reason: decision.reason, updated_at: new Date().toISOString() }).eq('id', draft.id);
      }
    }
    // Same deduplication as bookings: one attempt per inbound message.
    if (orders && decision.order) {
      decision = await applyOrder(db, orders, decision.order, decision, {
        establishmentId: connection.establishment_id,
        conversationId,
        customerPhone: String(conversation.customer_phone ?? ''),
        history: lines,
      });
      await db.from('whatsapp_ai_drafts').update({ body: decision.reply, needs_handoff: decision.handoff, handoff_reason: decision.reason, updated_at: new Date().toISOString() }).eq('id', draft.id);
    }
    await db.from('whatsapp_ai_drafts').update({ status: 'superseded', updated_at: new Date().toISOString() })
      .eq('conversation_id', conversationId).eq('status', 'pending').neq('id', draft.id);

    if (decision.handoff) {
      await db.from('whatsapp_handoff_requests').insert({ establishment_id: connection.establishment_id, conversation_id: conversationId, reason: decision.reason ?? 'ia' });
      await db.from('whatsapp_conversations').update({ status: 'waiting_human', updated_at: new Date().toISOString() }).eq('id', conversationId);
    }

    if (settings.mode === 'auto') {
      try {
        await sendWhatsAppText(db, connection, conversationId, String(conversation.customer_phone), decision.reply, draft.id, { ai_generated: true, ai_draft_id: draft.id });
        await db.from('whatsapp_ai_drafts').update({ status: 'auto_sent', updated_at: new Date().toISOString() }).eq('id', draft.id);
      } catch (error) {
        console.error('WhatsApp AI auto-send failed', error instanceof Error ? error.message : error);
        // Keep it as a pending draft so the team can still send it by hand.
      }
    }
  } catch (error) {
    console.error('WhatsApp AI handling failed', error instanceof Error ? error.message : error);
  }
}
