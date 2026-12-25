-- WhatsApp assistant modules: each establishment chooses what the AI handles
-- (information is always on; bookings and orders can be switched), and orders taken by the AI.
ALTER TABLE public.whatsapp_ai_settings
  ADD COLUMN IF NOT EXISTS booking_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS orders_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS order_pickup boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS order_delivery boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_fee numeric(8,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0 AND delivery_fee <= 10000);

CREATE TABLE IF NOT EXISTS public.whatsapp_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text,
  items jsonb NOT NULL,
  delivery_fee numeric(8,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total numeric(10,2) NOT NULL CHECK (total >= 0), -- includes delivery_fee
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

-- Alerts: a new order is announced on the establishment's private WhatsApp topic,
-- and listed in the notification bell.
CREATE OR REPLACE FUNCTION public.whatsapp_orders_broadcast()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('order_id', NEW.id, 'conversation_id', NEW.conversation_id, 'customer_name', NEW.customer_name,
      'preview', NEW.total::text || ' MAD', 'created_at', NEW.created_at),
    'order',
    'whatsapp:' || NEW.establishment_id::text,
    true
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- A broadcast problem must never block storing an order.
  RAISE WARNING 'whatsapp realtime order broadcast failed: %', SQLERRM;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.whatsapp_orders_broadcast() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS whatsapp_orders_broadcast ON public.whatsapp_orders;
CREATE TRIGGER whatsapp_orders_broadcast AFTER INSERT ON public.whatsapp_orders
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_orders_broadcast();

CREATE OR REPLACE FUNCTION public.get_my_recent_whatsapp_orders(p_since timestamptz)
RETURNS TABLE (id uuid, establishment_id uuid, customer_name text, total numeric, fulfilment text, status text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT o.id, o.establishment_id, o.customer_name, o.total, o.fulfilment, o.status, o.created_at
  FROM public.whatsapp_orders o
  WHERE o.created_at >= greatest(p_since, now() - interval '30 days')
    AND o.establishment_id IN (
      SELECT e.id FROM public.establishments e
      WHERE public.user_owns_establishment(e.id) OR public.is_establishment_responsible(e.id)
    )
  ORDER BY o.created_at DESC
  LIMIT 50;
$function$;

REVOKE ALL ON FUNCTION public.get_my_recent_whatsapp_orders(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_recent_whatsapp_orders(timestamptz) TO authenticated;

-- The "Commandes" tab only appears for establishments that switched orders on.
CREATE OR REPLACE FUNCTION public.get_my_order_establishments()
RETURNS TABLE (id uuid, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT e.id, e.name::text
  FROM public.establishments e
  JOIN public.whatsapp_ai_settings s ON s.establishment_id = e.id AND s.orders_enabled
  WHERE public.user_owns_establishment(e.id) OR public.is_establishment_responsible(e.id)
  ORDER BY e.name;
$function$;

REVOKE ALL ON FUNCTION public.get_my_order_establishments() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_order_establishments() TO authenticated;
