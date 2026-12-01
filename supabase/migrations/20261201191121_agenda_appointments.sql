-- Native Kelyani agenda (appointments) for service businesses.
--
-- Access model:
--   * Only the establishment's responsible (or its owner account) can read or
--     write the agenda, through RLS on the authenticated role.
--   * Platform admins have NO policy here: customer appointments are private
--     to the establishment, so is_tapmarrakech_admin() is explicitly excluded
--     even when the admin account also owns an establishment.
--   * The WhatsApp AI assistant reads free slots and creates booking requests
--     from Edge Functions with the service role (RLS bypass), after validating
--     the slot server-side.
--   * Double booking of the same resource is impossible: a GiST exclusion
--     constraint rejects overlapping active appointments.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- Access helper
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_manage_agenda(target_establishment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND target_establishment_id IS NOT NULL
    AND NOT public.is_tapmarrakech_admin()
    AND (
      public.is_establishment_responsible(target_establishment_id)
      OR public.user_owns_establishment(target_establishment_id)
    );
$function$;

REVOKE ALL ON FUNCTION public.can_manage_agenda(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_agenda(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Settings (one row per establishment)
-- weekly_hours: ISO weekday ("1" = Monday … "7" = Sunday) -> list of
-- ["HH:MM","HH:MM"] opening ranges, local time of `timezone`.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agenda_settings (
  establishment_id uuid PRIMARY KEY REFERENCES public.establishments(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  -- Morocco is back on GMT all year since 20 September 2026 (décret 2.26.530).
  -- 'UTC' is used rather than 'Africa/Casablanca' so slots stay correct on
  -- runtimes whose tz database predates that change (they would still apply +1).
  timezone text NOT NULL DEFAULT 'UTC' CHECK (length(timezone) BETWEEN 3 AND 64),
  weekly_hours jsonb NOT NULL DEFAULT '{
    "1": [["10:00","20:00"]], "2": [["10:00","20:00"]], "3": [["10:00","20:00"]],
    "4": [["10:00","20:00"]], "5": [["10:00","20:00"]], "6": [["10:00","20:00"]], "7": []
  }'::jsonb CHECK (jsonb_typeof(weekly_hours) = 'object'),
  slot_step_minutes integer NOT NULL DEFAULT 30 CHECK (slot_step_minutes IN (5, 10, 15, 20, 30, 45, 60)),
  min_notice_minutes integer NOT NULL DEFAULT 120 CHECK (min_notice_minutes BETWEEN 0 AND 10080),
  max_days_ahead integer NOT NULL DEFAULT 30 CHECK (max_days_ahead BETWEEN 1 AND 180),
  ai_booking_enabled boolean NOT NULL DEFAULT false,
  -- request: the AI creates a "pending" request the team confirms.
  -- confirm: in WhatsApp auto mode, the AI books directly ("confirmed").
  ai_booking_mode text NOT NULL DEFAULT 'request' CHECK (ai_booking_mode IN ('request', 'confirm')),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Resources: practitioners, cabins, chairs… Each appointment occupies one.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agenda_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  kind text NOT NULL DEFAULT 'staff' CHECK (kind IN ('staff', 'room')),
  color text CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agenda_resources_id_establishment_key UNIQUE (id, establishment_id)
);
CREATE INDEX IF NOT EXISTS agenda_resources_establishment_idx
  ON public.agenda_resources (establishment_id, active, display_order);

-- ---------------------------------------------------------------------------
-- Services (prestations): massage 60 min, brushing, hammam traditionnel…
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agenda_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text CHECK (description IS NULL OR length(description) <= 600),
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 5 AND 600),
  buffer_minutes integer NOT NULL DEFAULT 0 CHECK (buffer_minutes BETWEEN 0 AND 120),
  price_mad numeric(10, 2) CHECK (price_mad IS NULL OR price_mad >= 0),
  bookable_by_ai boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agenda_services_id_establishment_key UNIQUE (id, establishment_id)
);
CREATE INDEX IF NOT EXISTS agenda_services_establishment_idx
  ON public.agenda_services (establishment_id, active, display_order);

-- ---------------------------------------------------------------------------
-- Blocked periods (break, day off, holiday). resource_id NULL = whole place.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agenda_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  resource_id uuid,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text CHECK (reason IS NULL OR length(reason) <= 200),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agenda_blocks_time_check CHECK (ends_at > starts_at AND ends_at - starts_at <= interval '62 days'),
  CONSTRAINT agenda_blocks_resource_fkey FOREIGN KEY (resource_id, establishment_id)
    REFERENCES public.agenda_resources (id, establishment_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS agenda_blocks_establishment_time_idx
  ON public.agenda_blocks (establishment_id, starts_at, ends_at);

-- ---------------------------------------------------------------------------
-- Appointments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agenda_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL,
  service_id uuid,
  service_name text NOT NULL CHECK (length(btrim(service_name)) BETWEEN 1 AND 120),
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 1 AND 120),
  customer_phone text CHECK (customer_phone IS NULL OR customer_phone ~ '^\+?[0-9 ]{6,20}$'),
  note text CHECK (note IS NULL OR length(note) <= 1000),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'whatsapp_ai')),
  whatsapp_conversation_id uuid REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agenda_appointments_time_check CHECK (ends_at > starts_at AND ends_at - starts_at <= interval '12 hours'),
  CONSTRAINT agenda_appointments_resource_fkey FOREIGN KEY (resource_id, establishment_id)
    REFERENCES public.agenda_resources (id, establishment_id) ON DELETE RESTRICT,
  CONSTRAINT agenda_appointments_service_fkey FOREIGN KEY (service_id, establishment_id)
    REFERENCES public.agenda_services (id, establishment_id) ON DELETE SET NULL (service_id),
  CONSTRAINT agenda_appointments_no_overlap EXCLUDE USING gist (
    resource_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('pending', 'confirmed'))
);
CREATE INDEX IF NOT EXISTS agenda_appointments_establishment_time_idx
  ON public.agenda_appointments (establishment_id, starts_at);
CREATE INDEX IF NOT EXISTS agenda_appointments_pending_idx
  ON public.agenda_appointments (establishment_id, created_at DESC) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS agenda_appointments_conversation_idx
  ON public.agenda_appointments (whatsapp_conversation_id, starts_at) WHERE whatsapp_conversation_id IS NOT NULL;

-- Keep updated_at fresh.
CREATE OR REPLACE FUNCTION public.agenda_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $function$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS agenda_settings_touch ON public.agenda_settings;
CREATE TRIGGER agenda_settings_touch BEFORE UPDATE ON public.agenda_settings
  FOR EACH ROW EXECUTE FUNCTION public.agenda_touch_updated_at();
DROP TRIGGER IF EXISTS agenda_resources_touch ON public.agenda_resources;
CREATE TRIGGER agenda_resources_touch BEFORE UPDATE ON public.agenda_resources
  FOR EACH ROW EXECUTE FUNCTION public.agenda_touch_updated_at();
DROP TRIGGER IF EXISTS agenda_services_touch ON public.agenda_services;
CREATE TRIGGER agenda_services_touch BEFORE UPDATE ON public.agenda_services
  FOR EACH ROW EXECUTE FUNCTION public.agenda_touch_updated_at();
DROP TRIGGER IF EXISTS agenda_appointments_touch ON public.agenda_appointments;
CREATE TRIGGER agenda_appointments_touch BEFORE UPDATE ON public.agenda_appointments
  FOR EACH ROW EXECUTE FUNCTION public.agenda_touch_updated_at();

-- An appointment cannot be moved to another establishment.
CREATE OR REPLACE FUNCTION public.agenda_appointments_lock_establishment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $function$
BEGIN
  IF NEW.establishment_id IS DISTINCT FROM OLD.establishment_id THEN
    RAISE EXCEPTION 'agenda_establishment_immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS agenda_appointments_lock_establishment ON public.agenda_appointments;
CREATE TRIGGER agenda_appointments_lock_establishment BEFORE UPDATE ON public.agenda_appointments
  FOR EACH ROW EXECUTE FUNCTION public.agenda_appointments_lock_establishment();

-- ---------------------------------------------------------------------------
-- Row level security: responsible / owner only. No admin policy on purpose.
-- ---------------------------------------------------------------------------
ALTER TABLE public.agenda_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_appointments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.agenda_settings, public.agenda_resources, public.agenda_services,
  public.agenda_blocks, public.agenda_appointments FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agenda_settings, public.agenda_resources,
  public.agenda_services, public.agenda_blocks, public.agenda_appointments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agenda_settings, public.agenda_resources,
  public.agenda_services, public.agenda_blocks, public.agenda_appointments TO service_role;

DO $policies$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['agenda_settings', 'agenda_resources', 'agenda_services', 'agenda_blocks', 'agenda_appointments']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Agenda managed by establishment responsible" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "Agenda managed by establishment responsible" ON public.%I
         FOR ALL TO authenticated
         USING (public.can_manage_agenda(establishment_id))
         WITH CHECK (public.can_manage_agenda(establishment_id))',
      t
    );
  END LOOP;
END;
$policies$;

-- Created_by is always the caller for rows written from the app.
CREATE OR REPLACE FUNCTION public.agenda_stamp_creator()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
    -- The app can only create manual appointments; AI bookings come from the service role.
    IF TG_TABLE_NAME = 'agenda_appointments' THEN
      NEW.source := 'manual';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS agenda_appointments_stamp_creator ON public.agenda_appointments;
CREATE TRIGGER agenda_appointments_stamp_creator BEFORE INSERT ON public.agenda_appointments
  FOR EACH ROW EXECUTE FUNCTION public.agenda_stamp_creator();
DROP TRIGGER IF EXISTS agenda_blocks_stamp_creator ON public.agenda_blocks;
CREATE TRIGGER agenda_blocks_stamp_creator BEFORE INSERT ON public.agenda_blocks
  FOR EACH ROW EXECUTE FUNCTION public.agenda_stamp_creator();

-- Link an AI draft to the appointment it created (shown in the inbox).
ALTER TABLE public.whatsapp_ai_drafts
  ADD COLUMN IF NOT EXISTS appointment_id uuid REFERENCES public.agenda_appointments(id) ON DELETE SET NULL;

COMMENT ON TABLE public.agenda_appointments IS
  'Kelyani native agenda. Visible only to the establishment responsible/owner (never to platform admins).';
