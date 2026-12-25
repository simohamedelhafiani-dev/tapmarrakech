-- WhatsApp assistant modules: each establishment chooses what the AI handles
-- (information is always on; bookings and orders can be switched), and orders taken by the AI.
ALTER TABLE public.whatsapp_ai_settings
  ADD COLUMN IF NOT EXISTS booking_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS orders_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS order_pickup boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS order_delivery boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.whatsapp_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text,
  items jsonb NOT NULL,
  total numeric(10,2) NOT NULL CHECK (total >= 0),
  fulfilment text NOT NULL CHECK (fulfilment IN ('pickup', 'delivery')),
  address text,
  note text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'rejected', 'done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_orders_establishment_created_idx
  ON public.whatsapp_orders (establishment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_orders_conversation_idx
  ON public.whatsapp_orders (conversation_id, created_at DESC);

-- Same rule as the other WhatsApp tables: only Edge Functions read and write it.
ALTER TABLE public.whatsapp_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_orders FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_orders TO service_role;
