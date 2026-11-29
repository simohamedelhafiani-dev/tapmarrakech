BEGIN;

SELECT plan(7);

SELECT has_table('public', 'whatsapp_ai_settings', 'AI settings table exists');
SELECT has_table('public', 'whatsapp_ai_drafts', 'AI drafts table exists');
SELECT has_column('public', 'whatsapp_conversations', 'ai_paused_until', 'conversations can pause the assistant');

SELECT col_default_is('public', 'whatsapp_ai_settings', 'enabled', 'false', 'assistant is off by default');
SELECT col_default_is('public', 'whatsapp_ai_settings', 'mode', 'draft'::text, 'assistant starts in draft mode');

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.whatsapp_ai_settings', 'SELECT'),
  'authenticated users cannot read AI settings directly'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.whatsapp_ai_drafts', 'SELECT'),
  'anonymous users cannot read AI drafts'
);

SELECT * FROM finish();
ROLLBACK;
