// Google Business Profile Pub/Sub webhook.
// Security invariant: no webhook processing (and especially no publication) without a configured secret.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { validateWebhookSecret } from '../_shared/webhookAuth.ts';
import { decideReplyAction, ratingValue } from '../_shared/google-review-reply.ts';
import { generateReviewReply, loadOrCreateReplySettings, loadReplyContext, prepareReviewDraft } from '../_shared/google-review-reply-runtime.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const secret = Deno.env.get('GOOGLE_BUSINESS_PUBSUB_SECRET') ?? '';
const cid = Deno.env.get('GOOGLE_BUSINESS_CLIENT_ID') ?? '';
const clientSecret = Deno.env.get('GOOGLE_BUSINESS_CLIENT_SECRET') ?? '';
const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

async function refresh(refreshToken: string) {
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: cid,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error_description ?? 'Google token refresh failed');
  return data;
}

Deno.serve(async (req) => {
  try {
    const suppliedSecret = new URL(req.url).searchParams.get('secret') ?? '';
    const secretFailure = validateWebhookSecret(secret, suppliedSecret);
    if (secretFailure === 'not_configured') {
      console.error('GOOGLE_BUSINESS_PUBSUB_SECRET is not configured; refusing webhook processing.');
      return json({ ok: false, error: 'Webhook secret not configured' }, 503);
    }
    if (secretFailure === 'unauthorized') {
      return json({ ok: false, error: 'unauthorized' }, 401);
    }

    if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
    const body = await req.json().catch(() => ({}));
    const msg = body?.message;
    if (!msg) return json({ ok: true });

    let payload: any = {};
    try {
      payload = msg.data
        ? JSON.parse(atob(String(msg.data).replace(/-/g, '+').replace(/_/g, '/')))
        : {};
    } catch (error) {
      console.warn('Ignoring invalid Pub/Sub message payload:', error);
      return json({ ok: true, ignored: true });
    }

    const reviewName = String(payload?.review_name ?? '');
    if (!reviewName) return json({ ok: true });
    const parts = reviewName.split('/');
    const accountIndex = parts.indexOf('accounts');
    const locationIndex = parts.indexOf('locations');
    const accountId = accountIndex >= 0 ? parts[accountIndex + 1] : '';
    const locationId = locationIndex >= 0 ? parts[locationIndex + 1] : '';
    const reviewId = parts[parts.length - 1] ?? '';
    if (!accountId || !locationId || !reviewId) return json({ ok: true });

    const { data: loc, error: locationError } = await db
      .from('google_business_locations')
      .select('id,connection_id,google_business_account_id,mapped_establishment_id')
      .eq('google_account_id', accountId)
      .eq('google_location_id', locationId)
      .maybeSingle();
    if (locationError) throw locationError;
    if (!loc) return json({ ok: true });

    // Resolve either the legacy establishment-scoped connection or the new account-scoped connection.
    let connection: any = null;
    let connectionTable: 'google_business_connections' | 'google_business_accounts' | null = null;

    if (loc.connection_id) {
      const { data, error } = await db
        .from('google_business_connections')
        .select('*')
        .eq('id', loc.connection_id)
        .maybeSingle();
      if (error) throw error;
      connection = data;
      if (connection) connectionTable = 'google_business_connections';
    }

    if (!connection && loc.google_business_account_id) {
      const { data, error } = await db
        .from('google_business_accounts')
        .select('*')
        .eq('id', loc.google_business_account_id)
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw error;
      connection = data;
      if (connection) connectionTable = 'google_business_accounts';
    }

    // Legacy rows may have a null account FK but still match the connected Google account.
    if (!connection && !loc.connection_id) {
      const { data, error } = await db
        .from('google_business_accounts')
        .select('*')
        .eq('google_account_id', accountId)
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw error;
      connection = data;
      if (connection) connectionTable = 'google_business_accounts';
    }

    if (!connection || !connectionTable) return json({ ok: true });

    let token = connection.access_token;
    if (!token || !connection.token_expires_at || new Date(connection.token_expires_at).getTime() < Date.now() + 120000) {
      const refreshed = await refresh(connection.refresh_token);
      token = refreshed.access_token;
      const { error } = await db.from(connectionTable).update({
        access_token: token,
        token_expires_at: new Date(Date.now() + Number(refreshed.expires_in ?? 3600) * 1000).toISOString(),
        status: 'active',
        last_error: null,
        updated_at: new Date().toISOString(),
      }).eq('id', connection.id);
      if (error) throw error;
    }

    const googleResponse = await fetch(
      `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews/${encodeURIComponent(reviewId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const review = await googleResponse.json();
    if (!googleResponse.ok) throw new Error(review?.error?.message ?? 'Google review fetch failed');

    const { data: existing, error: existingError } = await db
      .from('google_business_reviews')
      .select('id,reply_status,owner_reply,reply_draft,auto_reply_claimed_at')
      .eq('google_review_name', String(review.name ?? reviewName))
      .maybeSingle();
    if (existingError) throw existingError;

    const now = new Date().toISOString();
    const { data: stored, error: storeError } = await db.from('google_business_reviews').upsert({
      location_id: loc.id,
      google_review_name: review.name ?? reviewName,
      reviewer_display_name: review.reviewer?.displayName ?? null,
      reviewer_is_anonymous: !!review.reviewer?.isAnonymous,
      star_rating: review.starRating ?? null,
      comment: review.comment ?? null,
      review_created_at: review.createTime ?? null,
      review_updated_at: review.updateTime ?? null,
      owner_reply: review.reviewReply?.comment ?? null,
      owner_reply_updated_at: review.reviewReply?.updateTime ?? null,
      raw_payload: review,
      last_synced_at: now,
      updated_at: now,
    }, { onConflict: 'google_review_name' }).select('id').single();
    if (storeError) throw storeError;

    // Only an explicitly mapped Google location may trigger AI replies or publication.
    if (!loc.mapped_establishment_id) {
      return json({ ok: true, review_id: stored.id, auto_reply: 'skipped_unmapped_location' });
    }

    const settings = await loadOrCreateReplySettings(db, loc.mapped_establishment_id);
    const rating = ratingValue(review.starRating);
    const hasComment = Boolean(String(review.comment ?? '').trim());
    const hasGoogleReply = Boolean(String(review.reviewReply?.comment ?? '').trim());
    // A webhook event may update an existing review; never treat that as a new review.
    const isNewReview = !existing;
    // Retry only a prior failed generation that never reached Google's publish endpoint.
    // A non-null claim means a publish attempt may have had an ambiguous outcome, so do not retry it automatically.
    const retryableGenerationFailure = Boolean(existing && existing.reply_status === 'failed' && !existing.auto_reply_claimed_at && !existing.owner_reply);
    // A scheduled sync can persist a newly created review just before Pub/Sub delivers its event.
    // Treat an unprocessed row as eligible too, but never override an existing draft or reply.
    const retryableUnprocessedReview = Boolean(existing &&
      (existing.reply_status == null || existing.reply_status === 'none') &&
      !existing.owner_reply &&
      !existing.reply_draft &&
      !existing.auto_reply_claimed_at);
    const eligible = (isNewReview || retryableGenerationFailure || retryableUnprocessedReview) && Boolean(stored?.id);
    const decision = eligible
      ? decideReplyAction({ settings, rating, hasComment, hasGoogleReply, reviewCreatedAt: review.createTime })
      : 'skip';

    if (decision === 'skip' || !settings) return json({ ok: true, review_id: stored?.id ?? null, auto_reply: 'skipped' });

    // "Avec validation" (or a rating kept under validation): the draft is ready
    // in the reviews screen, the merchant clicks « Valider et publier ».
    if (decision === 'draft') {
      const result = await prepareReviewDraft(db, {
        reviewId: stored.id,
        establishmentId: loc.mapped_establishment_id,
        comment: String(review.comment),
        rating: review.starRating,
        reviewerName: review.reviewer?.displayName,
        reviewerAnonymous: review.reviewer?.isAnonymous,
        settings,
      });
      return json({ ok: true, review_id: stored.id, auto_reply: result });
    }

    // Claim this review atomically before generating or publishing. Pub/Sub may deliver
    // duplicate events concurrently; only one request can set this nullable timestamp.
    const claimedAt = new Date().toISOString();
    const { data: claimedReview, error: claimError } = await db
      .from('google_business_reviews')
      .update({ auto_reply_claimed_at: claimedAt, updated_at: claimedAt })
      .eq('id', stored.id)
      .is('auto_reply_claimed_at', null)
      .select('id')
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimedReview) {
      return json({ ok: true, review_id: stored.id, auto_reply: 'skipped_already_claimed' });
    }

    let publishAttempted = false;
    try {
      const replyContext = await loadReplyContext(
        db,
        loc.mapped_establishment_id,
        review.reviewer?.displayName,
        review.reviewer?.isAnonymous,
      );
      const reply = await generateReviewReply(db, {
        comment: String(review.comment),
        rating: review.starRating,
        language: String(settings.auto_reply_language ?? 'auto'),
        tone: String(settings.auto_reply_tone ?? 'professional_warm'),
        context: replyContext,
      });
      const generatedAt = new Date().toISOString();
      const { error: draftError } = await db.from('google_business_reviews').update({
        reply_draft: reply,
        reply_status: 'ready_to_publish',
        reply_error: null,
        reply_generated_at: generatedAt,
        updated_at: generatedAt,
      }).eq('id', stored.id);
      if (draftError) throw draftError;

      const endpoint = `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews/${encodeURIComponent(reviewId)}/reply`;
      // From this point, a transport error can mean Google accepted the reply but
      // the response was lost; keep the idempotency claim in that case.
      publishAttempted = true;
      const publishResponse = await fetch(endpoint, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: reply }),
      });
      const raw = await publishResponse.text();
      let published: any = {};
      try { published = raw ? JSON.parse(raw) : {}; } catch { /* Google may return an empty response body. */ }
      if (!publishResponse.ok) throw new Error(published?.error?.message ?? raw.slice(0, 300) ?? 'Google reply failed');

      const publishedAt = new Date().toISOString();
      const { error: updateError } = await db.from('google_business_reviews').update({
        owner_reply: reply,
        owner_reply_updated_at: publishedAt,
        reply_published_at: publishedAt,
        reply_status: 'published',
        reply_auto_published: true,
        reply_error: null,
        last_synced_at: publishedAt,
        raw_payload: published,
        updated_at: publishedAt,
      }).eq('id', stored.id);
      if (updateError) throw updateError;
      return json({ ok: true, review_id: stored.id, auto_reply: 'published' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google reply failed';
      const failedAt = new Date().toISOString();
      const failureUpdate: Record<string, unknown> = {
        reply_status: 'failed',
        reply_error: message,
        updated_at: failedAt,
      };
      // If generation or draft persistence failed before any publish request, release the
      // claim so a Pub/Sub redelivery can retry. Once Google has been called, retain the
      // claim because a network/server failure can leave publication outcome ambiguous.
      if (!publishAttempted) failureUpdate.auto_reply_claimed_at = null;
      await db.from('google_business_reviews').update(failureUpdate).eq('id', stored.id);
      throw error;
    }
  } catch (error) {
    console.error('google-business-webhook:', error);
    return json({ ok: false, error: error instanceof Error ? error.message : 'Webhook error' }, 500);
  }
});
