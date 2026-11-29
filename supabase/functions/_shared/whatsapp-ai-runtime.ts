// Runtime side of the WhatsApp AI assistant: loads data, calls OpenAI, stores
// drafts and (only in "auto" mode) sends replies. Used by whatsapp-webhook and
// whatsapp-ai-assistant. All callers pass a service-role client.
import {
  type AiDecision,
  buildKnowledge,
  buildSystemPrompt,
  buildUserPrompt,
  type ChatLine,
  HANDOFF_FALLBACK,
  parseAiDecision,
  wantsHuman,
} from './whatsapp-ai.ts';

// deno-lint-ignore no-explicit-any
type Db = any;

export type AiSettings = { enabled: boolean; mode: 'draft' | 'auto'; custom_notes: string };
export const DEFAULT_AI_SETTINGS: AiSettings = { enabled: false, mode: 'draft', custom_notes: '' };
const MAX_AI_REPLIES_PER_CONVERSATION_PER_DAY = 30;
const HUMAN_PAUSE_HOURS = 12;

export async function loadAiSettings(db: Db, establishmentId: string): Promise<AiSettings> {
  const { data, error } = await db.from('whatsapp_ai_settings')
    .select('enabled,mode,custom_notes').eq('establishment_id', establishmentId).maybeSingle();
  if (error) throw new Error('ai_settings_lookup_failed');
  if (!data) return { ...DEFAULT_AI_SETTINGS };
  return { enabled: data.enabled === true, mode: data.mode === 'auto' ? 'auto' : 'draft', custom_notes: String(data.custom_notes ?? '') };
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

export async function generateDecision(db: Db, establishmentName: string, knowledge: string, notes: string, history: ChatLine[]): Promise<AiDecision> {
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
        { role: 'system', content: [{ type: 'input_text', text: buildSystemPrompt(establishmentName) }] },
        { role: 'user', content: [{ type: 'input_text', text: buildUserPrompt(knowledge, notes, history) }] },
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
  return parseAiDecision(String(data?.output_text ?? fromOutput));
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
    if (wantsHuman(body)) {
      decision = { reply: HANDOFF_FALLBACK, handoff: true, reason: 'demande_client' };
    } else {
      const { data: history } = await db.from('whatsapp_messages').select('direction,body')
        .eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(12);
      const knowledge = await loadKnowledge(db, connection.establishment_id);
      const name = knowledge.text.split('\n')[0].replace(/^#\s*/, '');
      try {
        decision = await generateDecision(db, name, knowledge.text, settings.custom_notes, (history ?? []).reverse());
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
