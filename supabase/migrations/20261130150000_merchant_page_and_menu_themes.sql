-- Merchants (responsibles) can now pick the look of their public page and of
-- their menu from the dashboard ("Apparence").
--  * Public page style: establishments.theme_config ->> 'page_theme'.
--  * Menu style: establishments.menu_template_id, limited for responsibles to
--    the catalog themes ("t-…" ids). AI design, PDF menu and display mode stay
--    reserved to the administrator.

ALTER TABLE public.establishments
  ADD COLUMN IF NOT EXISTS theme_config jsonb NOT NULL DEFAULT '{}'::jsonb;

GRANT SELECT (theme_config) ON public.establishments TO anon;

CREATE OR REPLACE FUNCTION public.prevent_responsible_menu_design_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions, storage, vault, pg_temp
AS $function$
BEGIN
  IF public.is_establishment_responsible(old.id) THEN
    IF new.menu_ai_design IS DISTINCT FROM old.menu_ai_design
      OR new.menu_display_mode IS DISTINCT FROM old.menu_display_mode
      OR new.menu_pdf_url IS DISTINCT FROM old.menu_pdf_url THEN
      RAISE EXCEPTION 'Les paramètres de design du menu sont réservés à l’administrateur';
    END IF;

    IF new.menu_template_id IS DISTINCT FROM old.menu_template_id
      AND (new.menu_template_id IS NULL OR new.menu_template_id !~ '^t-[a-z0-9-]{2,40}$') THEN
      RAISE EXCEPTION 'Style de menu invalide';
    END IF;

    IF new.theme_config IS DISTINCT FROM old.theme_config
      AND jsonb_typeof(coalesce(new.theme_config, '{}'::jsonb)) <> 'object' THEN
      RAISE EXCEPTION 'Style de page invalide';
    END IF;
  END IF;
  RETURN new;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.prevent_responsible_menu_design_update() FROM public, anon;

NOTIFY pgrst, 'reload schema';
