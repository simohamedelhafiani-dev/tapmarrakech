-- Team scanner: add or remove points by hand (points exchanged for an article, correction).
-- Type 'ADJUSTMENT' keeps these lines out of revenue figures and referral completion.

create or replace function public.adjust_loyalty_points_by_scanner(
  p_scanner_token uuid, p_customer_id uuid, p_points integer, p_reason text default null
)
returns integer language plpgsql security definer
set search_path = public
as $$
declare
  v_est uuid; v_type text; v_enabled boolean; v_balance integer; v_new integer;
  v_reason text := left(trim(coalesce(p_reason, '')), 120);
begin
  select establishment_id into v_est from public.establishment_scanner_links where access_token = p_scanner_token limit 1;
  if v_est is null then raise exception 'Lien scanner invalide'; end if;
  select s.program_type, s.enabled into v_type, v_enabled from public.loyalty_settings s where s.establishment_id = v_est limit 1;
  if coalesce(v_enabled, true) = false then raise exception 'Le programme de fidélité est désactivé pour cet établissement'; end if;
  if v_type not in ('POINTS_REWARD', 'POINTS_DISCOUNT') then raise exception 'Cet établissement utilise un programme à tampons. Les points ne sont pas disponibles.'; end if;
  if p_points is null or p_points = 0 or p_points not between -100000 and 100000 then raise exception 'Nombre de points invalide'; end if;
  if p_points < 0 and v_reason = '' then raise exception 'Indiquez l''article remis'; end if;
  select coalesce(c.points_balance, 0) into v_balance from public.loyalty_customers c
    where c.id = p_customer_id and c.establishment_id = v_est for update;
  if not found then raise exception 'Client introuvable pour cet établissement'; end if;
  v_new := v_balance + p_points;
  if v_new < 0 then raise exception 'Solde insuffisant : le client a % points', v_balance; end if;
  update public.loyalty_customers set points_balance = v_new, updated_at = now() where id = p_customer_id;
  insert into public.loyalty_transactions(establishment_id, customer_id, employee_id, amount, points, type, description)
  values (v_est, p_customer_id, null, null, p_points, 'ADJUSTMENT',
    case when p_points < 0 then 'Points échangés : ' || v_reason
         else 'Points ajoutés' || case when v_reason = '' then '' else ' : ' || v_reason end end || ' (scanner)');
  return v_new;
end;
$$;

-- Gifts of the business, offered as one-tap choices on the scanner.
create or replace function public.get_scanner_rewards(p_scanner_token uuid)
returns table(id uuid, name text, points_required integer)
language sql stable security definer
set search_path = public
as $$
  select r.id, r.name, r.points_required
  from public.establishment_scanner_links l
  join public.loyalty_rewards r on r.establishment_id = l.establishment_id
  where l.access_token = p_scanner_token and r.active and r.reward_type = 'GIFT' and r.points_required > 0
  order by r.points_required;
$$;

revoke all on function public.adjust_loyalty_points_by_scanner(uuid, uuid, integer, text) from public;
revoke all on function public.get_scanner_rewards(uuid) from public;
grant execute on function public.adjust_loyalty_points_by_scanner(uuid, uuid, integer, text) to anon, authenticated;
grant execute on function public.get_scanner_rewards(uuid) to anon, authenticated;
