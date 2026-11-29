begin;

select plan(5);

select ok(
  has_function_privilege('authenticated', 'public.get_whatsapp_connection_status(uuid)', 'EXECUTE'),
  'Signed-in users can call the WhatsApp connection status RPC'
);

select ok(
  not has_function_privilege('anon', 'public.get_whatsapp_connection_status(uuid)', 'EXECUTE'),
  'Anonymous visitors cannot call the WhatsApp connection status RPC'
);

select ok(
  (select prosecdef from pg_proc where oid = 'public.get_whatsapp_connection_status(uuid)'::regprocedure)
  and (select proconfig::text from pg_proc where oid = 'public.get_whatsapp_connection_status(uuid)'::regprocedure) ilike '%search_path=public, pg_temp%',
  'Status RPC is security definer with a pinned search_path'
);

select ok(
  not exists (
    select 1
    from pg_proc p
    cross join lateral unnest(coalesce(p.proallargnames, array[]::text[])) as arg(name)
    where p.oid = 'public.get_whatsapp_connection_status(uuid)'::regprocedure
      and arg.name ~* '(token$|secret|access_token|waba_id|phone_number_id)'
  ),
  'Status RPC never returns tokens, secret ids or Meta object ids'
);

select ok(
  not has_table_privilege('authenticated', 'public.whatsapp_connections', 'SELECT'),
  'whatsapp_connections itself stays unreadable by browser roles'
);

select * from finish();
rollback;
