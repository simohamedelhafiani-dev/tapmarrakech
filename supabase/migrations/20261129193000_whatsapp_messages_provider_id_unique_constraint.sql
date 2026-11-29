-- The webhook upserts with ON CONFLICT (provider_message_id). PostgREST cannot
-- target a partial unique index, so every inbound message failed with
-- message_write_failed. A plain unique constraint keeps the same semantics
-- (NULLs stay distinct) and can be used as a conflict target.
alter table public.whatsapp_messages
  add constraint whatsapp_messages_provider_message_id_key unique (provider_message_id);
drop index if exists public.whatsapp_messages_provider_message_id_unique;
