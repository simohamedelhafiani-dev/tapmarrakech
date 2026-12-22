-- Scanner de peau : activé par l'admin établissement par établissement.
-- Les clientes et leurs résultats restent privés à l'établissement (comme l'agenda).
-- Aucune photo n'est enregistrée.

CREATE TABLE IF NOT EXISTS public.skin_scanner_settings (
  establishment_id uuid PRIMARY KEY REFERENCES public.establishments(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.skin_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  phone text CHECK (phone IS NULL OR phone ~ '^\+?[0-9 ]{6,20}$'),
  consent_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, establishment_id)
);
CREATE INDEX IF NOT EXISTS skin_clients_establishment_idx ON public.skin_clients (establishment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.skin_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL,
  client_id uuid NOT NULL,
  result jsonb NOT NULL,
  note text CHECK (note IS NULL OR length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (client_id, establishment_id) REFERENCES public.skin_clients (id, establishment_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS skin_scans_client_idx ON public.skin_scans (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS skin_scans_establishment_idx ON public.skin_scans (establishment_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.can_use_skin_scanner(target_establishment_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND NOT public.is_tapmarrakech_admin()
    AND (public.is_establishment_responsible(target_establishment_id)
      OR public.user_owns_establishment(target_establishment_id))
    AND EXISTS (SELECT 1 FROM public.skin_scanner_settings s
      WHERE s.establishment_id = target_establishment_id AND s.enabled);
$function$;
REVOKE ALL ON FUNCTION public.can_use_skin_scanner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_skin_scanner(uuid) TO authenticated, service_role;

ALTER TABLE public.skin_scanner_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_scans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.skin_scanner_settings, public.skin_clients, public.skin_scans FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.skin_scanner_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.skin_clients TO authenticated;
-- Les résultats sont écrits uniquement par la fonction skin-scan.
GRANT SELECT, DELETE ON public.skin_scans TO authenticated;
GRANT UPDATE (note) ON public.skin_scans TO authenticated;
GRANT ALL ON public.skin_scanner_settings, public.skin_clients, public.skin_scans TO service_role;

DROP POLICY IF EXISTS "Scanner settings admin" ON public.skin_scanner_settings;
CREATE POLICY "Scanner settings admin" ON public.skin_scanner_settings FOR ALL TO authenticated
  USING (public.is_tapmarrakech_admin()) WITH CHECK (public.is_tapmarrakech_admin());
DROP POLICY IF EXISTS "Scanner settings read" ON public.skin_scanner_settings;
CREATE POLICY "Scanner settings read" ON public.skin_scanner_settings FOR SELECT TO authenticated
  USING (public.user_has_establishment_access(establishment_id));
DROP POLICY IF EXISTS "Scanner clients" ON public.skin_clients;
CREATE POLICY "Scanner clients" ON public.skin_clients FOR ALL TO authenticated
  USING (public.can_use_skin_scanner(establishment_id)) WITH CHECK (public.can_use_skin_scanner(establishment_id));
DROP POLICY IF EXISTS "Scanner scans" ON public.skin_scans;
CREATE POLICY "Scanner scans" ON public.skin_scans FOR ALL TO authenticated
  USING (public.can_use_skin_scanner(establishment_id)) WITH CHECK (public.can_use_skin_scanner(establishment_id));
