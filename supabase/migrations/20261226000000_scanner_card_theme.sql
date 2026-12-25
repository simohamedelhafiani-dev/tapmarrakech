-- The counter scanner takes the colours of the business's loyalty card. Only the colour
-- settings of the published design are returned, to whoever holds the scanner link.
create or replace function public.get_public_scanner_card_theme(p_scanner_token uuid)
returns table (template_id text, design_config jsonb)
language sql
stable
security definer
set search_path = pg_catalog, public, extensions, pg_temp
as $$
  select d.template_id::text,
    jsonb_build_object(
      'wallet_style', d.design_config -> 'wallet_style',
      'wallet_trade', d.design_config -> 'wallet_trade',
      'wallet_palette', d.design_config -> 'wallet_palette',
      'wallet_design', jsonb_build_object(
        'appleBackgroundColor', d.design_config -> 'wallet_design' -> 'appleBackgroundColor',
        'appleTextColor', d.design_config -> 'wallet_design' -> 'appleTextColor',
        'appleAccentColor', d.design_config -> 'wallet_design' -> 'appleAccentColor'
      )
    )
  from public.establishment_scanner_links l
  join public.loyalty_card_designs d on d.establishment_id = l.establishment_id
  where l.access_token = p_scanner_token and d.published
  limit 1;
$$;

revoke all on function public.get_public_scanner_card_theme(uuid) from public;
grant execute on function public.get_public_scanner_card_theme(uuid) to anon, authenticated;
