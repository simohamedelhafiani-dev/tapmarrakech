-- Clients a manager imports from a file, for WhatsApp campaigns.
CREATE TABLE IF NOT EXISTS public.campaign_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  full_name text CHECK (length(full_name) <= 120),
  last_delivery_date date,
  deliveries_count integer NOT NULL DEFAULT 0 CHECK (deliveries_count >= 0),
  notes text CHECK (length(notes) <= 500),
  consent_confirmed_at timestamptz NOT NULL,
  opted_out_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (establishment_id, phone)
);

ALTER TABLE public.campaign_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.campaign_contacts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaign_contacts TO authenticated;
GRANT ALL ON public.campaign_contacts TO service_role;

CREATE POLICY campaign_contacts_managers ON public.campaign_contacts
  FOR ALL TO authenticated
  USING (public.user_can_manage_whatsapp(establishment_id))
  WITH CHECK (public.user_can_manage_whatsapp(establishment_id));
