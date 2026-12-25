-- The card QR is now a referral link: every customer needs a referral code.
create or replace function public.assign_loyalty_referral_code()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  perform public.ensure_loyalty_referral_code(new.id);
  return new;
end;
$$;
revoke all on function public.assign_loyalty_referral_code() from public, anon, authenticated;

drop trigger if exists loyalty_customers_referral_code on public.loyalty_customers;
create trigger loyalty_customers_referral_code
after insert on public.loyalty_customers
for each row when (new.referral_code is null)
execute function public.assign_loyalty_referral_code();

select public.ensure_loyalty_referral_code(id) from public.loyalty_customers where referral_code is null;

-- A referred customer accepts offers and notifications on the sign-up form too.
create or replace function public.accept_public_loyalty_offers(p_access_token uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  update public.loyalty_customers c
  set marketing_consent = true, notification_consent = true, updated_at = now()
  from public.loyalty_customer_links l
  where l.access_token = p_access_token and c.id = l.customer_id;
  return found;
end;
$$;
revoke all on function public.accept_public_loyalty_offers(uuid) from public;
grant execute on function public.accept_public_loyalty_offers(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
