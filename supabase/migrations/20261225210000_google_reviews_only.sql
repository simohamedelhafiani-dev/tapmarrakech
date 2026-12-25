-- Screens and statistics only show Google reviews. The old `reviews` table is kept untouched
-- (nothing is deleted); this view has the same columns, in the same order.
create or replace view public.google_reviews_feed
with (security_invoker = true)
as
select
  r.id,
  coalesce(l.mapped_establishment_id, c.establishment_id) as establishment_id,
  case r.star_rating when 'ONE' then 1 when 'TWO' then 2 when 'THREE' then 3 when 'FOUR' then 4 when 'FIVE' then 5 end::integer as rating,
  case when r.star_rating in ('FOUR', 'FIVE') then 'positive' else 'negative' end::text as type,
  r.comment,
  r.reviewer_display_name as name,
  null::text as phone,
  null::text as email,
  case when nullif(btrim(r.owner_reply), '') is null then 'Nouveau' else 'Traité' end::text as status,
  coalesce(r.review_created_at, r.created_at) as created_at
from public.google_business_reviews r
join public.google_business_locations l on l.id = r.location_id
left join public.google_business_connections c on c.id = l.connection_id
where r.star_rating in ('ONE', 'TWO', 'THREE', 'FOUR', 'FIVE')
  and coalesce(l.mapped_establishment_id, c.establishment_id) is not null;

revoke all on public.google_reviews_feed from public, anon, authenticated;
grant select on public.google_reviews_feed to authenticated, service_role;

-- Lets PostgREST embed the establishment of a review: select=*,establishment(name)
create or replace function public.establishment(public.google_reviews_feed)
returns setof public.establishments rows 1
language sql stable
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$ select * from public.establishments where id = $1.establishment_id $$;

-- Every statistics function now counts Google reviews.
do $migration$
declare f record; definition text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc ~* '(from|join)\s+public\.reviews\M'
  loop
    definition := pg_get_functiondef(f.oid);
    execute regexp_replace(definition, '\mpublic\.reviews\M', 'public.google_reviews_feed', 'gi');
  end loop;
end
$migration$;
