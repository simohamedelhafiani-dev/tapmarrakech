-- The 2026-11-30 migration replaced the helper-based policies with inline
-- subqueries on google_business_connections (OAuth token rows, admin-only) and
-- dropped the "TO authenticated" restriction. Restore the safe pattern: a
-- SECURITY DEFINER helper, no token-table subquery in RLS, authenticated only.
-- The helper now accepts either link (mapped establishment or connection
-- establishment), so the 2026-11-30 behaviour is kept.
CREATE OR REPLACE FUNCTION public.can_responsible_access_google_business_location(
  p_location_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  v_mapped uuid;
  v_connection uuid;
BEGIN
  SELECT l.mapped_establishment_id, c.establishment_id
    INTO v_mapped, v_connection
  FROM public.google_business_locations AS l
  LEFT JOIN public.google_business_connections AS c
    ON c.id = l.connection_id
  WHERE l.id = p_location_id;

  RETURN (v_mapped IS NOT NULL AND public.is_establishment_responsible(v_mapped))
      OR (v_connection IS NOT NULL AND public.is_establishment_responsible(v_connection));
END;
$function$;

REVOKE ALL ON FUNCTION public.can_responsible_access_google_business_location(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_responsible_access_google_business_location(uuid)
  TO authenticated;

DROP POLICY IF EXISTS "Google locations visible to admins and responsibles"
  ON public.google_business_locations;
CREATE POLICY "Google locations visible to admins and responsibles"
  ON public.google_business_locations
  FOR SELECT TO authenticated
  USING (
    public.is_tapmarrakech_admin()
    OR public.can_responsible_access_google_business_location(id)
  );

DROP POLICY IF EXISTS "Google reviews visible to admins and responsibles"
  ON public.google_business_reviews;
CREATE POLICY "Google reviews visible to admins and responsibles"
  ON public.google_business_reviews
  FOR SELECT TO authenticated
  USING (
    public.is_tapmarrakech_admin()
    OR public.can_responsible_access_google_business_location(location_id)
  );

NOTIFY pgrst, 'reload schema';
