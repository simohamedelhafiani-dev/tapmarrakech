-- Read-only billing overview for a responsible user's establishment.
-- Unlike get_responsible_subscription_card, it also returns an EXPIRED
-- subscription so the app can explain "essai terminé" instead of locking
-- modules silently, plus the active plans (subscription_plans is admin-only).
create or replace function public.get_my_billing_overview(p_establishment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select case
    when not exists (
      select 1 from public.establishment_staff es
      where es.establishment_id = p_establishment_id
        and es.user_id = auth.uid()
        and es.active = true
    ) then null
    else jsonb_build_object(
      'establishment_id', e.id,
      'establishment_name', e.name,
      'establishment_slug', e.slug,
      'subscription', (
        select jsonb_build_object(
          'status', s.status,
          'plan_name', p.name,
          'plan_price_mad', coalesce(p.price_mad, 0),
          'current_period_end', s.current_period_end,
          'trial_days', coalesce(s.trial_days, 0),
          'is_expired', (s.current_period_end is not null and s.current_period_end <= now())
            or s.status not in ('trial', 'active')
        )
        from public.subscriptions s
        left join public.subscription_plans p on p.id = s.plan_id
        where s.establishment_id = e.id
        order by s.created_at desc
        limit 1
      ),
      'plans', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', sp.id,
          'name', sp.name,
          'price_mad', sp.price_mad,
          'features', coalesce(sp.features, '[]'::jsonb)
        ) order by sp.price_mad)
        from public.subscription_plans sp
        where sp.active = true
      ), '[]'::jsonb)
    )
  end
  from public.establishments e
  where e.id = p_establishment_id;
$$;

revoke all on function public.get_my_billing_overview(uuid) from public;
revoke all on function public.get_my_billing_overview(uuid) from anon;
grant execute on function public.get_my_billing_overview(uuid) to authenticated;
