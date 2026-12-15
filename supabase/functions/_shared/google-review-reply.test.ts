import { buildReplyPrompt, decideReplyAction, ratingValue, reviewerFirstName, type ReplySettings } from './google-review-reply.ts';

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
}
function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const activated = '2026-12-01T10:00:00Z';
const after = '2026-12-02T10:00:00Z';
const before = '2026-11-30T10:00:00Z';
const validation: ReplySettings = { auto_reply_enabled: true, require_approval: true, auto_reply_min_rating: 4, auto_reply_activated_at: activated };
const automatic: ReplySettings = { ...validation, require_approval: false, auto_reply_min_rating: 1 };
const automaticKeepLow: ReplySettings = { ...automatic, auto_reply_min_rating: 4 };
const base = { rating: 5, hasComment: true, hasGoogleReply: false, reviewCreatedAt: after };

Deno.test('"Avec validation" prepares a draft for every rating', () => {
  for (const rating of [1, 3, 5]) {
    assertEquals(decideReplyAction({ ...base, settings: validation, rating }), 'draft', `rating ${rating}`);
  }
});

Deno.test('"Automatique" publishes every rating when no rating is kept under validation', () => {
  for (const rating of [1, 3, 5]) {
    assertEquals(decideReplyAction({ ...base, settings: automatic, rating }), 'publish', `rating ${rating}`);
  }
});

Deno.test('"Automatique" keeps 1 to 3 star reviews under validation when asked', () => {
  assertEquals(decideReplyAction({ ...base, settings: automaticKeepLow, rating: 3 }), 'draft', '3 stars');
  assertEquals(decideReplyAction({ ...base, settings: automaticKeepLow, rating: 1 }), 'draft', '1 star');
  assertEquals(decideReplyAction({ ...base, settings: automaticKeepLow, rating: 4 }), 'publish', '4 stars');
});

Deno.test('never answers history, answered reviews, empty reviews or disabled AI', () => {
  assertEquals(decideReplyAction({ ...base, settings: automatic, reviewCreatedAt: before }), 'skip', 'before activation');
  assertEquals(decideReplyAction({ ...base, settings: { ...automatic, auto_reply_activated_at: null } }), 'skip', 'no cutoff yet');
  assertEquals(decideReplyAction({ ...base, settings: automatic, hasGoogleReply: true }), 'skip', 'already answered');
  assertEquals(decideReplyAction({ ...base, settings: automatic, hasComment: false }), 'skip', 'no comment');
  assertEquals(decideReplyAction({ ...base, settings: { ...automatic, auto_reply_enabled: false } }), 'skip', 'disabled');
  assertEquals(decideReplyAction({ ...base, settings: null }), 'skip', 'no settings');
  assertEquals(decideReplyAction({ ...base, settings: automatic, rating: 0 }), 'skip', 'unknown rating');
});

Deno.test('prompt asks for the language of the review and adapts to the rating', () => {
  const ctx = { name: 'Glowé', city: 'Marrakech', businessType: 'Institut', description: '', address: '', reviewer: 'Sara' };
  const positive = buildReplyPrompt('Super soin du visage', 'FIVE', 'auto', 'friendly', ctx);
  assert(positive.includes('langue de l’avis'), 'language rule');
  assert(positive.includes('Note : 5/5'), 'rating');
  assert(positive.includes('Ton : amical'), 'tone label');
  assert(positive.includes('Avis positif'), 'positive branch');
  const negative = buildReplyPrompt('Attente trop longue', 'TWO', 'fr', 'professional', ctx);
  assert(negative.includes('Avis mitigé ou négatif'), 'negative branch');
});

Deno.test('rating and reviewer helpers', () => {
  assertEquals(ratingValue('FOUR'), 4, 'enum rating');
  assertEquals(ratingValue('3'), 3, 'numeric rating');
  assertEquals(ratingValue(null), 0, 'missing rating');
  assertEquals(reviewerFirstName('Sara Benali', false), 'Sara', 'first name');
  assertEquals(reviewerFirstName('Sara Benali', true), '', 'anonymous');
  assertEquals(reviewerFirstName('Utilisateur Google', false), '', 'generic account');
});

Deno.test('buildReplyPrompt handles a rating-only review', () => {
  const ctx = { name: 'Salon Test', city: 'Marrakech', businessType: '', description: '', address: '', reviewer: 'Sara' };
  const prompt = buildReplyPrompt('', 'FIVE', 'fr', 'professional_warm', ctx);
  if (!prompt.includes('Avis sans commentaire')) throw new Error('rating-only marker missing');
  if (prompt.includes('"""')) throw new Error('empty comment block should not be sent');
  if (!prompt.includes('20 à 40 mots')) throw new Error('short length rule missing');
});
