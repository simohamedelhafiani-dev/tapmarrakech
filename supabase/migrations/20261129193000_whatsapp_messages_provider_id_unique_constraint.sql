-- The webhook upserts with ON CONFLICT (provider_message_id). PostgREST cannot
-- target a partial unique index, so every inbound message failed with
-- message_write_failed. A plain unique constraint keeps the same semantics
-- (NULLs stay distinct) and can be used as a conflict target.
-- Idempotent: fresh databases already get this constraint from
-- 20261031172714_whatsapp_ai_foundation.sql; production had drifted.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.whatsapp_messages'::regclass
      and conname = 'whatsapp_messages_provider_message_id_key'
  ) then
    alter table public.whatsapp_messages
      add constraint whatsapp_messages_provider_message_id_key unique (provider_message_id);
  end if;
end $$;
drop index if exists public.whatsapp_messages_provider_message_id_unique;
