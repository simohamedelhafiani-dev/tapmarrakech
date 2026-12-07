-- Locations connected through an account-scoped Google connection have no
-- connection_id; they are linked to an establishment via mapped_establishment_id.
-- Let that establishment's responsible read the location and its reviews
-- (read-only; write policies stay admin-only).
drop policy if exists "Google locations visible to admins and responsibles" on public.google_business_locations;
create policy "Google locations visible to admins and responsibles"
  on public.google_business_locations for select
  using (
    is_tapmarrakech_admin()
    or (mapped_establishment_id is not null and is_establishment_responsible(mapped_establishment_id))
    or exists (
      select 1 from public.google_business_connections c
      where c.id = google_business_locations.connection_id
        and is_establishment_responsible(c.establishment_id)
    )
  );

drop policy if exists "Google reviews visible to admins and responsibles" on public.google_business_reviews;
create policy "Google reviews visible to admins and responsibles"
  on public.google_business_reviews for select
  using (
    is_tapmarrakech_admin()
    or exists (
      select 1 from public.google_business_locations l
      left join public.google_business_connections c on c.id = l.connection_id
      where l.id = google_business_reviews.location_id
        and (
          (l.mapped_establishment_id is not null and is_establishment_responsible(l.mapped_establishment_id))
          or (c.establishment_id is not null and is_establishment_responsible(c.establishment_id))
        )
    )
  );
