import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { extractBearerToken } from '../_shared/auth.ts';
import { withTransientPostgrestJwtRetry } from '../_shared/retryFetch.ts';
import { answerNow } from '../_shared/background.ts';
import { resolveMapsLink } from '../_shared/mapsResolve.ts';
import { coordinatesFromGbpLatLng, hasNearbyPoint, nearbyConfigWithGbpPoint } from '../_shared/nearbyAutofill.ts';
import { decideReplyAction, ratingValue } from '../_shared/google-review-reply.ts';
import { generateReviewReply, loadOrCreateReplySettings, loadReplyContext, prepareReviewDraft } from '../_shared/google-review-reply-runtime.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(url, key, {
  global: { fetch: withTransientPostgrestJwtRetry() },
  auth: { autoRefreshToken: false, persistSession: false },
});
const cid = Deno.env.get('GOOGLE_BUSINESS_CLIENT_ID') ?? '';
const secret = Deno.env.get('GOOGLE_BUSINESS_CLIENT_SECRET') ?? '';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  },
});

async function isAdmin(userId: string) {
  const { data, error } = await db.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data?.role === 'admin';
}

async function refresh(refreshToken: string) {
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: cid,
    client_secret: secret,
    grant_type: 'refresh_token',
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error_description ?? 'Token refresh failed');
  return data;
}

/**
 * Smart Nearby: copies the establishment's position from its Google Business Profile
 * into the Nearby settings, only while the merchant has not set a point yet.
 * Never enables Nearby and never sends anything. Errors never fail the sync.
 */
async function autofillNearbyPoint(establishmentId: string, location: any): Promise<boolean> {
  try {
    const { data: existing, error } = await db.from('smart_marketing_configs')
      .select('id,config').eq('establishment_id', establishmentId).eq('smart_id', 'nearby').maybeSingle();
    if (error) throw error;
    if (hasNearbyPoint(existing?.config)) return false;

    let point = coordinatesFromGbpLatLng(location?.latlng);
    const mapsUri = String(location?.metadata?.mapsUri ?? '');
    if (!point && mapsUri) {
      const resolved = await resolveMapsLink(mapsUri);
      if (resolved.status === 'found') point = resolved.coordinates;
    }
    const nextConfig = nearbyConfigWithGbpPoint(existing?.config, point);
    if (!nextConfig) return false;

    const now = new Date().toISOString();
    if (existing) {
      const { error: updateError } = await db.from('smart_marketing_configs')
        .update({ config: nextConfig, updated_at: now }).eq('id', existing.id);
      if (updateError) throw updateError;
    } else {
      const { error: insertError } = await db.from('smart_marketing_configs')
        .insert({ establishment_id: establishmentId, smart_id: 'nearby', enabled: false, config: nextConfig, updated_at: now });
      if (insertError) throw insertError;
    }
    return true;
  } catch (nearbyError) {
    console.error('Smart Nearby autofill skipped', establishmentId, nearbyError instanceof Error ? nearbyError.message : nearbyError);
    return false;
  }
}

async function api(path: string, token: string) {
  let endpoint: string;
  if (path === 'accounts') {
    endpoint = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
  } else if (path.startsWith('accounts/') && path.includes('/locations?')) {
    const [resourcePath, query = ''] = path.split('?');
    const accountId = resourcePath.split('/')[1];
    const params = new URLSearchParams(query);
    params.delete('pageSize');
    params.set('readMask', 'name,title,latlng,storeCode,websiteUri,phoneNumbers,storefrontAddress,regularHours,categories,profile,metadata,openInfo,labels,serviceArea');
    params.set('pageSize', '100');
    endpoint = `https://mybusinessbusinessinformation.googleapis.com/v1/accounts/${accountId}/locations?${params.toString()}`;
  } else {
    endpoint = 'https://mybusiness.googleapis.com/v4/' + path;
  }
  const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  const raw = await response.text();
  let data: any;
  try { data = JSON.parse(raw); } catch {
    throw new Error(`Google API a renvoyé du contenu non JSON (HTTP ${response.status}) pour ${endpoint}.`);
  }
  if (!response.ok) throw new Error(data?.error?.message ?? `Google Business Profile API HTTP ${response.status}`);
  return data;
}

async function publishGeneratedReply(review: any, location: any, connection: any, token: string, reply: string, onPublishAttempt?: () => void) {
  const accountId = String(location.google_account_id || connection.google_account_id || '');
  const locationId = String(location.google_location_id || '');
  const reviewId = String(review.google_review_name || review.name || '').split('/').pop() || '';
  if (!accountId || !locationId || !reviewId) throw new Error('Mapping Google incomplet pour publier la réponse.');
  const endpoint = `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews/${encodeURIComponent(reviewId)}/reply`;
  onPublishAttempt?.();
  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ comment: reply }),
  });
  const raw = await response.text();
  let data: any = {};
  try { data = JSON.parse(raw); } catch { /* Google may return an empty body */ }
  if (!response.ok) throw new Error(data?.error?.message || raw.slice(0, 300) || 'Publication Google impossible');
  const now = new Date().toISOString();
  const { error } = await db.from('google_business_reviews').update({
    reply_draft: reply, reply_status: 'published', reply_auto_published: true, reply_error: null,
    reply_generated_at: now, reply_published_at: now, owner_reply: reply,
    owner_reply_updated_at: now, last_synced_at: now, raw_payload: data, updated_at: now,
  }).eq('id', review.id);
  if (error) throw error;
}

function isCronRequest(req: Request): boolean {
  const cronSecret = Deno.env.get('KELYANI_CRON_SECRET') ?? '';
  const supplied = req.headers.get('x-kelyani-cron-secret') ?? '';
  let diff = supplied.length ^ cronSecret.length;
  for (let i = 0; i < Math.max(supplied.length, cronSecret.length); i++) {
    diff |= (supplied.charCodeAt(i) || 0) ^ (cronSecret.charCodeAt(i) || 0);
  }
  return !!cronSecret && diff === 0;
}

async function handle(req: Request): Promise<Response> {
  let activeConnectionId: string | null = null;
  let activeConnectionTable: 'google_business_connections' | 'google_business_accounts' = 'google_business_connections';
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST,OPTIONS',
      },
    });
  }

  try {
    const isCronCall = isCronRequest(req);

    if (!isCronCall) {
      const authorization = req.headers.get('Authorization');
      const bearerToken = extractBearerToken(authorization);
      if (!bearerToken || bearerToken.length > 8192) {
        return json({ success: false, error: 'En-tête de session invalide. Reconnectez-vous à KELYANI puis relancez la synchronisation.' }, 401);
      }
      const { data: { user }, error: userError } = await db.auth.getUser(bearerToken);
      if (userError || !user) {
        // Log safe diagnostic metadata only. Never log session credentials or request headers.
        console.warn('[SYNC AUTH] Session validation failed', {
          errorCode: typeof userError?.code === 'string' ? userError.code : null,
          status: userError?.status ?? null,
          tokenPresent: true,
          tokenLength: bearerToken.length,
        });
        return json({
          success: false,
          code: 'INVALID_SESSION',
          error: 'Supabase a refusé la session utilisateur. Reconnectez-vous à KELYANI puis relancez la synchronisation.',
        }, 401);
      }
      if (!(await isAdmin(user.id))) return json({ success: false, error: 'Accès réservé à l’administrateur' }, 403);
    }

    const body = await req.json();
    const accountConnectionId = String(body?.google_business_account_id ?? '');
    const establishmentId = String(body?.establishment_id ?? '');
    const accountMode = Boolean(accountConnectionId);
    if (!accountMode && !establishmentId) return json({ success: false, error: 'establishment_id ou google_business_account_id requis' }, 400);

    let connection: any;
    let accountConnection: any = null;
    if (accountMode) {
      const { data: account, error: accountError } = await db.from('google_business_accounts')
        .select('*').eq('id', accountConnectionId).maybeSingle();
      if (accountError) throw accountError;
      if (!account) return json({ success: false, error: 'Compte Google Business introuvable' }, 404);
      accountConnection = account;
      connection = { ...account, id: account.id, establishment_id: null };
    } else {
      const { data: establishment, error: establishmentError } = await db
        .from('establishments').select('id').eq('id', establishmentId).maybeSingle();
      if (establishmentError) throw establishmentError;
      if (!establishment) return json({ success: false, error: 'Établissement introuvable' }, 404);
      const { data: legacyConnection, error: connectionError } = await db.from('google_business_connections')
        .select('*').eq('establishment_id', establishmentId).maybeSingle();
      if (connectionError) throw connectionError;
      if (!legacyConnection) return json({ success: false, error: 'Google Business Profile non connecté' }, 404);
      connection = legacyConnection;
    }
    activeConnectionId = connection.id;
    activeConnectionTable = accountMode ? 'google_business_accounts' : 'google_business_connections';

    let token = connection.access_token;
    if (!token || !connection.token_expires_at || new Date(connection.token_expires_at).getTime() < Date.now() + 120000) {
      const refreshed = await refresh(connection.refresh_token);
      token = refreshed.access_token;
      const tokenTable = accountMode ? 'google_business_accounts' : 'google_business_connections';
      const { error: updateError } = await db.from(tokenTable).update({
        access_token: token,
        token_expires_at: new Date(Date.now() + Number(refreshed.expires_in ?? 3600) * 1000).toISOString(),
        updated_at: new Date().toISOString(), status: 'active', last_error: null,
      }).eq('id', connection.id);
      if (updateError) throw updateError;
    }

    const accounts = await api('accounts', token);
    const linkedGoogleAccountId = String(connection.google_account_id ?? '');
    const accessibleAccounts = (accounts.accounts ?? []) as any[];
    const accountsToSync = linkedGoogleAccountId
      ? accessibleAccounts.filter((account: any) => String(account.name ?? '').replace(/^accounts\//, '') === linkedGoogleAccountId)
      : accessibleAccounts;
    if (linkedGoogleAccountId && accountsToSync.length === 0) {
      throw new Error('Le compte Google Business lié à cette connexion n’est plus accessible. Reconnectez le compte Google.');
    }
    let locations = 0;
    let reviews = 0;
    let nearbyPointsFilled = 0;

    for (const account of accountsToSync) {
      const accountId = String(account.name ?? '').replace(/^accounts\//, '');
      const result = await api(`accounts/${accountId}/locations?pageSize=100`, token);

      for (const location of result.locations ?? []) {
        const googleLocationId = String(location.name ?? '').replace(/^locations\//, '');
        const { data: row, error: locationError } = await db.from('google_business_locations').upsert({
          connection_id: accountMode ? null : connection.id,
          google_business_account_id: accountMode ? accountConnection.id : null,
          google_account_id: accountId,
          google_location_id: googleLocationId,
          location_name: location.name,
          title: location.title ?? null,
          metadata: location,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'google_location_id' }).select('id,mapped_establishment_id').single();
        if (locationError) throw locationError;
        if (!row) continue;
        locations++;
        if (row.mapped_establishment_id && await autofillNearbyPoint(row.mapped_establishment_id, location)) nearbyPointsFilled++;

        const reviewResult = await api(`accounts/${accountId}/locations/${googleLocationId}/reviews?pageSize=50`, token);
        // Reviews may be synced for diagnostics, but AI replies are only allowed after an
        // administrator explicitly maps this Google location to a Kelyani establishment.
        // An establishment that never saved its settings gets the default
        // "Avec validation" row, whose activation cutoff starts now.
        const replySettings = row.mapped_establishment_id
          ? await loadOrCreateReplySettings(db, row.mapped_establishment_id)
          : null;
        // First activation establishes a cutoff: the initial sync must never treat
        // the establishment's historical Google reviews as new reviews to answer.
        let autoReplyActivatedAt = replySettings?.auto_reply_activated_at ?? null;
        if (replySettings && replySettings.auto_reply_enabled === true && !autoReplyActivatedAt) {
          autoReplyActivatedAt = new Date().toISOString();
          const { error: activationError } = await db.from('google_business_settings')
            .update({ auto_reply_activated_at: autoReplyActivatedAt, updated_at: autoReplyActivatedAt })
            .eq('establishment_id', row.mapped_establishment_id)
            .is('auto_reply_activated_at', null);
          if (activationError) throw activationError;
          replySettings.auto_reply_activated_at = autoReplyActivatedAt;
        }
        for (const review of reviewResult.reviews ?? []) {
          const googleReviewName = String(review.name ?? '');
          const { data: existing, error: existingError } = await db.from('google_business_reviews')
            .select('id,reply_status,owner_reply,reply_draft,auto_reply_claimed_at')
            .eq('google_review_name', googleReviewName).maybeSingle();
          if (existingError) throw existingError;
          const { data: savedReview, error: reviewError } = await db.from('google_business_reviews').upsert({
            location_id: row.id,
            google_review_name: googleReviewName,
            reviewer_display_name: review.reviewer?.displayName ?? null,
            reviewer_is_anonymous: !!review.reviewer?.isAnonymous,
            star_rating: review.starRating ?? null,
            comment: review.comment ?? null,
            review_created_at: review.createTime ?? null,
            review_updated_at: review.updateTime ?? null,
            owner_reply: review.reviewReply?.comment ?? null,
            owner_reply_updated_at: review.reviewReply?.updateTime ?? null,
            raw_payload: review,
            last_synced_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }, { onConflict: 'google_review_name' }).select('id').single();
          if (reviewError) throw reviewError;
          reviews++;
          const isNewReview = !existing;
          // Retry a failed generation that never reached Google's publish endpoint, and
          // pick up a review the webhook stored without processing it.
          const retryableGenerationFailure = Boolean(existing && existing.reply_status === 'failed' &&
            !existing.auto_reply_claimed_at && !existing.owner_reply);
          const retryableUnprocessedReview = Boolean(existing &&
            (existing.reply_status == null || existing.reply_status === 'none') &&
            !existing.owner_reply && !existing.reply_draft && !existing.auto_reply_claimed_at);
          const decision = (isNewReview || retryableGenerationFailure || retryableUnprocessedReview) && savedReview && row.mapped_establishment_id
            ? decideReplyAction({
                settings: replySettings,
                rating: ratingValue(review.starRating),
                hasComment: Boolean(review.comment?.trim()),
                hasGoogleReply: Boolean(review.reviewReply?.comment?.trim()),
                reviewCreatedAt: review.createTime,
              })
            : 'skip';
          const shouldAutoPublish = decision === 'publish';
          if (shouldAutoPublish && savedReview) {
            // The cron may overlap when a sync takes longer than its interval. Claim the
            // review atomically so the sync worker and Pub/Sub webhook cannot publish twice.
            const claimedAt = new Date().toISOString();
            const { data: claimedReview, error: claimError } = await db.from('google_business_reviews')
              .update({ auto_reply_claimed_at: claimedAt, updated_at: claimedAt })
              .eq('id', savedReview.id)
              .is('auto_reply_claimed_at', null)
              .select('id')
              .maybeSingle();
            if (claimError) throw claimError;
            if (!claimedReview) continue;

            let publishAttempted = false;
            try {
              const draft = String(existing?.reply_draft ?? '').trim() || await generateReviewReply(db, {
                comment: String(review.comment),
                rating: review.starRating,
                language: String(replySettings?.auto_reply_language ?? 'auto'),
                tone: String(replySettings?.auto_reply_tone ?? 'professional_warm'),
                context: await loadReplyContext(db, row.mapped_establishment_id, review.reviewer?.displayName, review.reviewer?.isAnonymous),
              });
              const now = new Date().toISOString();
              const { error: draftError } = await db.from('google_business_reviews').update({
                reply_draft: draft, reply_status: 'ready_to_publish', reply_error: null,
                reply_generated_at: now, updated_at: now,
              }).eq('id', savedReview.id);
              if (draftError) throw draftError;
              await publishGeneratedReply({ ...review, id: savedReview.id }, {
                google_account_id: accountId, google_location_id: googleLocationId,
              }, connection, token, draft, () => { publishAttempted = true; });
            } catch (autoReplyError) {
              const message = autoReplyError instanceof Error ? autoReplyError.message : 'Erreur de réponse automatique';
              const failureUpdate: Record<string, unknown> = {
                reply_status: 'failed', reply_error: message, updated_at: new Date().toISOString(),
              };
              // Release only if no Google publish request was attempted. A network error
              // after the request is ambiguous; retaining the claim prevents a duplicate reply.
              if (!publishAttempted) failureUpdate.auto_reply_claimed_at = null;
              await db.from('google_business_reviews').update(failureUpdate).eq('id', savedReview.id);
              console.error('Auto-reply failed for review', savedReview.id, message);
            }
          } else if (decision === 'draft' && savedReview && replySettings && row.mapped_establishment_id) {
            // "Avec validation": the merchant finds this draft already filled in.
            await prepareReviewDraft(db, {
              reviewId: savedReview.id,
              establishmentId: row.mapped_establishment_id,
              comment: String(review.comment),
              rating: review.starRating,
              reviewerName: review.reviewer?.displayName,
              reviewerAnonymous: review.reviewer?.isAnonymous,
              settings: replySettings,
            });
          }
        }
      }
    }

    const syncTable = accountMode ? 'google_business_accounts' : 'google_business_connections';
    const { error: syncUpdateError } = await db.from(syncTable).update({
      last_sync_at: new Date().toISOString(), status: 'active', last_error: null, updated_at: new Date().toISOString(),
    }).eq('id', connection.id);
    if (syncUpdateError) throw syncUpdateError;

    return json({ success: true, locations, reviews, nearby_points_filled: nearbyPointsFilled });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : 'Erreur serveur';
    // Preserve actionable provider/database details without echoing credentials.
    const message = rawMessage
      .replace(/Bearer\s+[A-Za-z0-9._~+-]+=*/gi, 'Bearer [masqué]')
      .replace(/\b(?:access|refresh)?_?token\s*[:=]\s*[^\s,;]+/gi, 'token=[masqué]')
      .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, '[secret masqué]')
      .replace(/[\r\n\t]+/g, ' ')
      .slice(0, 500);
    console.error('google-business-sync-access-test failed', {
      message,
      status: typeof (error as { status?: unknown })?.status === 'number'
        ? (error as { status: number }).status
        : null,
      connectionMode: activeConnectionTable === 'google_business_accounts' ? 'account' : 'legacy',
      connectionPresent: activeConnectionId !== null,
    });
    if (activeConnectionId) {
      const { error: statusError } = await db.from(activeConnectionTable).update({
        status: 'error', last_error: message, updated_at: new Date().toISOString(),
      }).eq('id', activeConnectionId);
      if (statusError) console.error('Unable to persist Google Business sync error', {
        code: statusError.code ?? null,
        message: statusError.message,
      });
    }
    return json({ success: false, code: 'GOOGLE_BUSINESS_SYNC_FAILED', error: message }, 500);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' || !isCronRequest(req)) return handle(req);
  // Read the body before answering: it is no longer readable afterwards.
  const copy = new Request(req.url, { method: 'POST', headers: req.headers, body: await req.text() });
  return answerNow('google-business-sync', () => handle(copy));
});
