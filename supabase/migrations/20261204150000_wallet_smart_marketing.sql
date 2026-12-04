-- Smart Marketing on Wallet cards: refresh a card when its message, its nearby location,
-- its channel or the customer's consent changes.

-- Apple only: Google receives messages directly from their sender.
create or replace function public.queue_apple_wallet_sync(p_customer_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not exists (select 1 from public.apple_wallet_registrations where customer_id = p_customer_id) then
    return;
  end if;
  insert into public.wallet_pass_updates (customer_id, updated_at)
  values (p_customer_id, clock_timestamp())
  on conflict (customer_id) do update set updated_at = excluded.updated_at;

  perform net.http_post(
    url := rtrim(s.decrypted_secret, '/') || '/functions/v1/wallet-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-wallet-secret', (select value from public.wallet_internal_secrets where name = 'sync')
    ),
    body := jsonb_build_object('customer_id', p_customer_id, 'apple_only', true),
    timeout_milliseconds := 15000
  )
  from vault.decrypted_secrets s
  where s.name = 'kelyani_supabase_url';
end;
$function$;

revoke all on function public.queue_apple_wallet_sync(uuid) from public, anon, authenticated;

create or replace function public.sync_wallet_on_notification()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  begin
    -- A message without a customer is for every card of the business.
    perform public.queue_apple_wallet_sync(c.id)
    from public.loyalty_customers c
    where c.establishment_id = new.establishment_id
      and (new.customer_id is null or c.id = new.customer_id)
      and exists (select 1 from public.apple_wallet_registrations r where r.customer_id = c.id);
  exception when others then
    raise warning 'wallet sync not queued: %', sqlerrm;
  end;
  return null;
end;
$function$;

revoke all on function public.sync_wallet_on_notification() from public, anon, authenticated;

drop trigger if exists loyalty_card_notifications_wallet_sync on public.loyalty_card_notifications;
create trigger loyalty_card_notifications_wallet_sync
after insert on public.loyalty_card_notifications
for each row execute function public.sync_wallet_on_notification();

drop trigger if exists smart_nearby_config_wallet_sync_insert on public.smart_marketing_configs;
create trigger smart_nearby_config_wallet_sync_insert
after insert on public.smart_marketing_configs
for each row when (new.smart_id = 'nearby' and new.enabled)
execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists smart_nearby_config_wallet_sync_update on public.smart_marketing_configs;
create trigger smart_nearby_config_wallet_sync_update
after update on public.smart_marketing_configs
for each row when (new.smart_id = 'nearby'
  and (old.enabled, old.config) is distinct from (new.enabled, new.config))
execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists loyalty_notification_channels_wallet_sync on public.loyalty_notification_channels;
create trigger loyalty_notification_channels_wallet_sync
after insert or update on public.loyalty_notification_channels
for each row execute function public.sync_wallet_on_business_change('establishment_id');

drop trigger if exists loyalty_customers_consent_wallet_sync on public.loyalty_customers;
create trigger loyalty_customers_consent_wallet_sync
after update of notification_consent, marketing_consent on public.loyalty_customers
for each row
when ((old.notification_consent, old.marketing_consent)
  is distinct from (new.notification_consent, new.marketing_consent))
execute function public.sync_wallet_on_customer_change();
