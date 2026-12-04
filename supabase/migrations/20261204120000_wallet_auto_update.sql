-- Automatic Wallet updates: Apple device registrations, and a call to the wallet-sync
-- function whenever something shown on a card changes. Service role only.

create table if not exists public.wallet_internal_secrets (
  name text primary key,
  value text not null default (gen_random_uuid()::text || gen_random_uuid()::text)
);
-- apple_pass: derives each pass's authentication token; sync: protects the wallet-sync function.
insert into public.wallet_internal_secrets (name) values ('apple_pass'), ('sync')
on conflict (name) do nothing;

create table if not exists public.apple_wallet_registrations (
  device_id text not null,
  customer_id uuid not null references public.loyalty_customers(id) on delete cascade,
  push_token text not null,
  created_at timestamptz not null default now(),
  primary key (device_id, customer_id)
);
create index if not exists apple_wallet_registrations_customer_idx
  on public.apple_wallet_registrations (customer_id);

create table if not exists public.wallet_pass_updates (
  customer_id uuid primary key references public.loyalty_customers(id) on delete cascade,
  updated_at timestamptz not null default now()
);

alter table public.wallet_internal_secrets enable row level security;
alter table public.apple_wallet_registrations enable row level security;
alter table public.wallet_pass_updates enable row level security;
revoke all on public.wallet_internal_secrets, public.apple_wallet_registrations, public.wallet_pass_updates
  from public, anon, authenticated;
grant select on public.wallet_internal_secrets to service_role;
grant select, insert, update, delete on public.apple_wallet_registrations, public.wallet_pass_updates to service_role;

-- Same function call, for one customer or for every card of a business.
create or replace function public.queue_wallet_sync(p_customer_id uuid, p_establishment_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  -- Lets each registered iPhone see which of its passes changed.
  insert into public.wallet_pass_updates (customer_id, updated_at)
  select distinct c.id, clock_timestamp()
  from public.loyalty_customers c
  join public.apple_wallet_registrations r on r.customer_id = c.id
  where c.id = p_customer_id or c.establishment_id = p_establishment_id
  on conflict (customer_id) do update set updated_at = excluded.updated_at;

  perform net.http_post(
    url := rtrim(s.decrypted_secret, '/') || '/functions/v1/wallet-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-wallet-secret', (select value from public.wallet_internal_secrets where name = 'sync')
    ),
    body := jsonb_strip_nulls(jsonb_build_object('customer_id', p_customer_id, 'establishment_id', p_establishment_id)),
    timeout_milliseconds := 15000
  )
  from vault.decrypted_secrets s
  where s.name = 'kelyani_supabase_url';
end;
$function$;

revoke all on function public.queue_wallet_sync(uuid, uuid) from public, anon, authenticated;

-- Customer details shown on the card.
create or replace function public.sync_wallet_on_customer_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  begin
    perform public.queue_wallet_sync(new.id, null);
  exception when others then
    raise warning 'wallet sync not queued: %', sqlerrm;
  end;
  return null;
end;
$function$;

-- Anything of the business shown on its cards. The argument names the column holding its id.
create or replace function public.sync_wallet_on_business_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_row jsonb;
begin
  begin
    if tg_op = 'DELETE' then v_row := to_jsonb(old); else v_row := to_jsonb(new); end if;
    perform public.queue_wallet_sync(null, (v_row ->> tg_argv[0])::uuid);
  exception when others then
    raise warning 'wallet sync not queued: %', sqlerrm;
  end;
  return null;
end;
$function$;

revoke all on function public.sync_wallet_on_customer_change() from public, anon, authenticated;
revoke all on function public.sync_wallet_on_business_change() from public, anon, authenticated;

drop trigger if exists loyalty_customers_wallet_sync on public.loyalty_customers;
create trigger loyalty_customers_wallet_sync
after update of points_balance, stamps_balance, first_name, last_name, loyalty_number on public.loyalty_customers
for each row
when ((old.points_balance, old.stamps_balance, old.first_name, old.last_name, old.loyalty_number)
  is distinct from (new.points_balance, new.stamps_balance, new.first_name, new.last_name, new.loyalty_number))
execute function public.sync_wallet_on_customer_change();

-- Published card design (drafts live in another table).
drop trigger if exists loyalty_card_designs_wallet_sync on public.loyalty_card_designs;
create trigger loyalty_card_designs_wallet_sync
after insert or update on public.loyalty_card_designs
for each row when (new.published)
execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists loyalty_settings_wallet_sync on public.loyalty_settings;
create trigger loyalty_settings_wallet_sync
after update on public.loyalty_settings
for each row execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists loyalty_rewards_wallet_sync on public.loyalty_rewards;
create trigger loyalty_rewards_wallet_sync
after insert or update or delete on public.loyalty_rewards
for each row execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists loyalty_tiers_wallet_sync on public.loyalty_tiers;
create trigger loyalty_tiers_wallet_sync
after insert or update or delete on public.loyalty_tiers
for each row execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists loyalty_wallet_catalog_wallet_sync on public.loyalty_wallet_design_catalog;
create trigger loyalty_wallet_catalog_wallet_sync
after update of design_config on public.loyalty_wallet_design_catalog
for each row execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists establishments_wallet_sync on public.establishments;
create trigger establishments_wallet_sync
after update of name, logo_url on public.establishments
for each row
when ((old.name, old.logo_url) is distinct from (new.name, new.logo_url))
execute function public.sync_wallet_on_business_change('id');
