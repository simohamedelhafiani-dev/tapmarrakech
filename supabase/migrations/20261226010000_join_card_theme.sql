-- The card sign-up form takes the look of the business's loyalty card. Everything returned
-- is already shown on the card itself (name, logo, photo, colours, programme kind).
create or replace function public.get_public_join_card_theme(p_establishment_id uuid, p_referral_code text default null)
returns table (establishment_name text, establishment_logo_url text, program_type text, stamp_goal integer, template_id text, design_config jsonb)
language sql
stable
security definer
set search_path = pg_catalog, public, extensions, pg_temp
as $$
  -- A referral link signs up at the referrer's business.
  with target as (
    select coalesce(
      (select c.establishment_id from public.loyalty_customers c
        where nullif(trim(p_referral_code), '') is not null and upper(c.referral_code) = upper(trim(p_referral_code))
        limit 1),
      p_establishment_id
    ) as id
  )
  select e.name::text, e.logo_url::text, s.program_type::text, s.stamp_goal::integer, d.template_id::text,
    jsonb_build_object(
      'logo_url', d.design_config -> 'logo_url',
      'background_image_url', d.design_config -> 'background_image_url',
      'wallpaperUrl', d.design_config -> 'wallpaperUrl',
      'wallet_style', d.design_config -> 'wallet_style',
      'wallet_trade', d.design_config -> 'wallet_trade',
      'wallet_palette', d.design_config -> 'wallet_palette',
      'wallet_design', jsonb_build_object(
        'logoUrl', d.design_config -> 'wallet_design' -> 'logoUrl',
        'appleHeroImageUrl', d.design_config -> 'wallet_design' -> 'appleHeroImageUrl',
        'heroImageSourceUrl', d.design_config -> 'wallet_design' -> 'heroImageSourceUrl',
        'heroImageUrl', d.design_config -> 'wallet_design' -> 'heroImageUrl',
        'appleBackgroundColor', d.design_config -> 'wallet_design' -> 'appleBackgroundColor',
        'appleTextColor', d.design_config -> 'wallet_design' -> 'appleTextColor',
        'appleAccentColor', d.design_config -> 'wallet_design' -> 'appleAccentColor',
        'appleEffect', d.design_config -> 'wallet_design' -> 'appleEffect'
      )
    )
  from target t
  join public.establishments e on e.id = t.id
  join public.loyalty_settings s on s.establishment_id = e.id and coalesce(s.enabled, false)
  join public.loyalty_card_designs d on d.establishment_id = e.id and d.published
  limit 1;
$$;

revoke all on function public.get_public_join_card_theme(uuid, text) from public;
grant execute on function public.get_public_join_card_theme(uuid, text) to anon, authenticated;
