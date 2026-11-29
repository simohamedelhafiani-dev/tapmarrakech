-- Read-only WhatsApp connection status for the "Connecter WhatsApp" page.
-- whatsapp_connections stays service-role only; this exposes just display
-- fields (never tokens, secret ids or Meta object ids) to members of the
-- establishment.
create or replace function public.get_whatsapp_connection_status(p_establishment_id uuid)
returns table(
  status text,
  display_phone_number text,
  business_name text,
  token_expires_at timestamptz,
  connected_at timestamptz,
  updated_at timestamptz,
  last_inbound_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.user_has_establishment_access(p_establishment_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    c.status,
    coalesce(nullif(c.display_phone_number, ''), nullif(c.business_phone, '')),
    c.business_name,
    c.token_expires_at,
    c.created_at,
    c.updated_at,
    (
      select max(m.created_at)
      from public.whatsapp_messages m
      where m.establishment_id = p_establishment_id
        and m.direction = 'inbound'
    )
  from public.whatsapp_connections c
  where c.establishment_id = p_establishment_id
  order by (c.status in ('active', 'connected')) desc, c.updated_at desc nulls last
  limit 1;
end;
$$;

revoke all on function public.get_whatsapp_connection_status(uuid) from public;
revoke all on function public.get_whatsapp_connection_status(uuid) from anon;
grant execute on function public.get_whatsapp_connection_status(uuid) to authenticated;
