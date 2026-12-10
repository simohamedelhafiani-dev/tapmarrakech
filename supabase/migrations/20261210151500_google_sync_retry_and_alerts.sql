-- Google Business sync: hourly retry of failed accounts, and admin alerts.

-- platform_alerts already exists in Production but was never captured in a migration.
CREATE TABLE IF NOT EXISTS public.platform_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL DEFAULT 'system',
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  title text NOT NULL,
  message text,
  establishment_id uuid REFERENCES public.establishments(id) ON DELETE CASCADE,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
ALTER TABLE public.platform_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_alerts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_alerts TO authenticated;
DROP POLICY IF EXISTS platform_alerts_admin_all ON public.platform_alerts;
CREATE POLICY platform_alerts_admin_all ON public.platform_alerts FOR ALL TO authenticated
  USING (public.is_tapmarrakech_admin()) WITH CHECK (public.is_tapmarrakech_admin());

DO $migration$
DECLARE
  v_id bigint;
  v_cmd text;
BEGIN
  SELECT jobid, command INTO v_id, v_cmd FROM cron.job WHERE jobname = 'kelyani-google-review-sync';
  IF v_id IS NOT NULL THEN
    PERFORM cron.alter_job(job_id := v_id, command := regexp_replace(v_cmd,
      $re$WHERE a\.status = 'active'(\s+AND \(\s+a\.last_sync_at IS NULL)$re$,
      $rp$WHERE (a.status = 'active' OR (a.status = 'error' AND a.updated_at <= now() - interval '1 hour'))\1$rp$));
  END IF;
END
$migration$;

CREATE OR REPLACE FUNCTION public.check_google_sync_alerts()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  WITH sources AS (
    SELECT 'google_sync:' || a.id::text AS category, coalesce(a.email, 'compte Google') AS label,
           NULL::uuid AS establishment_id, a.status, a.last_sync_at, a.created_at, a.last_error
    FROM google_business_accounts a
    UNION ALL
    SELECT 'google_sync:' || c.id::text, 'connexion Google', c.establishment_id,
           c.status, c.last_sync_at, c.created_at, c.last_error
    FROM google_business_connections c
    WHERE NOT EXISTS (SELECT 1 FROM google_business_accounts a WHERE a.google_account_id = c.google_account_id)
  ), failing AS (
    SELECT * FROM sources
    WHERE status = 'error' OR coalesce(last_sync_at, created_at) < now() - interval '1 hour'
  ), resolved_now AS (
    UPDATE platform_alerts p SET resolved = true, resolved_at = now()
    WHERE p.category LIKE 'google_sync:%' AND NOT p.resolved
      AND NOT EXISTS (SELECT 1 FROM failing f WHERE f.category = p.category)
  )
  INSERT INTO platform_alerts (category, severity, title, message, establishment_id)
  SELECT f.category, 'critical', 'Synchronisation Google en échec',
         f.label || ' : dernière synchro réussie '
           || coalesce('le ' || to_char(f.last_sync_at AT TIME ZONE 'UTC', 'DD/MM à HH24:MI'), 'jamais')
           || coalesce('. Erreur : ' || left(f.last_error, 160), '.'),
         f.establishment_id
  FROM failing f
  WHERE NOT EXISTS (SELECT 1 FROM platform_alerts p WHERE p.category = f.category AND NOT p.resolved);
END
$fn$;

REVOKE ALL ON FUNCTION public.check_google_sync_alerts() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('kelyani-google-sync-alerts', '*/5 * * * *', 'select public.check_google_sync_alerts()');

-- Web Push of sync alerts to administrator devices.
CREATE TABLE IF NOT EXISTS public.admin_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint LIKE 'https://%'),
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_push_subscriptions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_push_subscriptions TO authenticated;
DROP POLICY IF EXISTS admin_push_own ON public.admin_push_subscriptions;
CREATE POLICY admin_push_own ON public.admin_push_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_tapmarrakech_admin())
  WITH CHECK (user_id = auth.uid() AND public.is_tapmarrakech_admin());

ALTER TABLE public.platform_alerts ADD COLUMN IF NOT EXISTS pushed_at timestamptz;

SELECT cron.schedule('kelyani-google-sync-alert-push', '*/5 * * * *', $job$
  SELECT net.http_post(
    url := (SELECT rtrim(decrypted_secret, '/') FROM vault.decrypted_secrets WHERE name = 'kelyani_supabase_url' LIMIT 1)
      || '/functions/v1/send-admin-alert-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-kelyani-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'kelyani_cron_secret' LIMIT 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  WHERE EXISTS (SELECT 1 FROM public.platform_alerts WHERE category LIKE 'google_sync:%' AND NOT resolved AND pushed_at IS NULL)
    AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions);
$job$);
