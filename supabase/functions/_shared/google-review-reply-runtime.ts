// Runtime side of AI replies to Google reviews: loads context and settings,
// calls OpenAI and stores drafts. All callers pass a service-role client.
import {
  buildReplyPrompt,
  clean,
  DEFAULT_REPLY_SETTINGS,
  type ReplyContext,
  type ReplySettings,
  reviewerFirstName,
  SEO_REPLY_SYSTEM,
} from './google-review-reply.ts';

// deno-lint-ignore no-explicit-any
type Db = any;

const SETTINGS_COLUMNS = 'auto_reply_enabled,require_approval,auto_reply_min_rating,auto_reply_language,auto_reply_tone,auto_reply_activated_at';

export async function loadReplyContext(db: Db, establishmentId: unknown, reviewerName: unknown, anonymous: unknown): Promise<ReplyContext> {
  const ctx: ReplyContext = { name: '', city: '', businessType: '', description: '', address: '', reviewer: reviewerFirstName(reviewerName, anonymous) };
  const id = String(establishmentId ?? '');
  if (!id) return ctx;
  try {
    const { data, error } = await db.from('establishments').select('name,city,business_type,description,address').eq('id', id).maybeSingle();
    if (error) throw error;
    if (data) {
      ctx.name = clean(data.name, 120);
      ctx.city = clean(data.city, 80);
      ctx.businessType = clean(data.business_type, 80);
      ctx.description = clean(data.description, 400);
      ctx.address = clean(data.address, 160);
    }
  } catch (e) {
    console.warn('Contexte établissement indisponible pour la réponse IA', e);
  }
  return ctx;
}

/**
 * Reply settings of a mapped establishment. An establishment that never saved
 * its own gets the default ("Avec validation") row; inserting it starts the
 * activation cutoff now, so its historical reviews are never answered.
 */
export async function loadOrCreateReplySettings(db: Db, establishmentId: string): Promise<ReplySettings | null> {
  const { data, error } = await db.from('google_business_settings').select(SETTINGS_COLUMNS).eq('establishment_id', establishmentId).maybeSingle();
  if (error) throw error;
  if (data) return data;
  const { error: insertError } = await db.from('google_business_settings')
    .upsert({ establishment_id: establishmentId, ...DEFAULT_REPLY_SETTINGS }, { onConflict: 'establishment_id', ignoreDuplicates: true });
  if (insertError) throw insertError;
  const { data: created, error: reloadError } = await db.from('google_business_settings').select(SETTINGS_COLUMNS).eq('establishment_id', establishmentId).maybeSingle();
  if (reloadError) throw reloadError;
  return created ?? null;
}

export async function generateReviewReply(db: Db, input: {
  comment: string;
  rating: unknown;
  language: string;
  tone: string;
  context: ReplyContext;
}): Promise<string> {
  const { data: settings, error: settingsError } = await db.from('ai_global_settings')
    .select('provider,model,api_key,enabled,temperature,max_output_tokens,system_instructions').eq('id', true).maybeSingle();
  if (settingsError) throw settingsError;
  const provider = String(settings?.provider ?? '').trim().toLowerCase();
  const model = String(settings?.model ?? '').trim();
  const apiKey = String(settings?.api_key ?? '').trim();
  const temperature = Number(settings?.temperature);
  const maxOutputTokens = Number(settings?.max_output_tokens);
  const systemInstructions = String(settings?.system_instructions ?? '').trim();
  if (settings?.enabled !== true || provider !== 'openai' || !model || !apiKey) {
    throw new Error('La configuration IA globale est désactivée ou incomplète. Vérifiez Admin → Configuration IA.');
  }
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new Error('La température IA globale doit être comprise entre 0 et 2.');
  }
  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 256 || maxOutputTokens > 128000) {
    throw new Error('Le nombre de tokens IA global doit être compris entre 256 et 128000.');
  }
  const prompt = buildReplyPrompt(input.comment, input.rating, input.language, input.tone, input.context);
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: [{ type: 'input_text', text: [SEO_REPLY_SYSTEM, systemInstructions].filter(Boolean).join(' ') }] },
        { role: 'user', content: [{ type: 'input_text', text: prompt }] },
      ],
      // GPT-5 family models reject temperature and spend part of the budget on
      // reasoning, so they get a low reasoning effort and a larger output cap.
      ...(/^gpt-5(?:[.-]|$)/i.test(model)
        ? { max_output_tokens: Math.min(maxOutputTokens, 2000), reasoning: { effort: 'low' } }
        : { max_output_tokens: Math.min(maxOutputTokens, 400), temperature }),
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message ?? 'Génération IA impossible');
  const nestedText = Array.isArray(data?.output)
    // deno-lint-ignore no-explicit-any
    ? data.output.flatMap((item: any) => Array.isArray(item?.content) ? item.content.map((part: any) => part?.text ?? '') : []).join('\n').trim()
    : '';
  const reply = String(data?.output_text ?? nestedText).trim();
  if (!reply) throw new Error('OpenAI n’a renvoyé aucun texte. Aucun brouillon n’a été enregistré.');
  return reply;
}

/**
 * "Avec validation": prepare the draft the merchant will find already filled in.
 * Never overwrites a draft that exists (an edit by the merchant, or a draft
 * written by a concurrent webhook/sync run) nor a review answered meanwhile.
 */
export async function prepareReviewDraft(db: Db, input: {
  reviewId: string;
  establishmentId: string;
  comment: string;
  rating: unknown;
  reviewerName: unknown;
  reviewerAnonymous: unknown;
  settings: ReplySettings;
}): Promise<'drafted' | 'kept_existing' | 'failed'> {
  try {
    const context = await loadReplyContext(db, input.establishmentId, input.reviewerName, input.reviewerAnonymous);
    const reply = await generateReviewReply(db, {
      comment: input.comment,
      rating: input.rating,
      language: String(input.settings.auto_reply_language ?? 'auto'),
      tone: String(input.settings.auto_reply_tone ?? 'professional_warm'),
      context,
    });
    const now = new Date().toISOString();
    const { data, error } = await db.from('google_business_reviews').update({
      reply_draft: reply,
      reply_status: 'pending_approval',
      reply_error: null,
      reply_generated_at: now,
      updated_at: now,
    }).eq('id', input.reviewId).is('reply_draft', null).is('owner_reply', null).select('id');
    if (error) throw error;
    return Array.isArray(data) && data.length > 0 ? 'drafted' : 'kept_existing';
  } catch (draftError) {
    const message = draftError instanceof Error ? draftError.message : 'Impossible de générer le brouillon';
    await db.from('google_business_reviews').update({
      reply_status: 'failed', reply_error: message, updated_at: new Date().toISOString(),
    }).eq('id', input.reviewId).is('reply_draft', null);
    console.error('Pending reply draft failed for review', input.reviewId, message);
    return 'failed';
  }
}
