-- Réponses aux avis Google : défaut « Avec validation » et marquage des publications automatiques.
begin;

select plan(5);

select has_column('public', 'google_business_reviews', 'reply_auto_published',
  'reviews record whether a reply was published automatically');

select col_default_is('public', 'google_business_reviews', 'reply_auto_published', 'false',
  'replies are not marked automatic unless the automatic mode published them');

select col_default_is('public', 'google_business_settings', 'require_approval', 'true',
  'new establishments start in « Avec validation »');

select col_default_is('public', 'google_business_settings', 'auto_reply_enabled', 'true',
  'the AI prepares a reply for every new review by default');

select is(
  (select count(*)::integer from public.google_business_settings where auto_reply_enabled = false),
  0,
  'no establishment is left without AI drafts after the migration'
);

select * from finish();
rollback;
