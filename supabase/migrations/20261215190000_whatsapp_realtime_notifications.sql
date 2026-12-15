-- Instant WhatsApp updates for the app.
--   * Every new WhatsApp message (customer, team or AI) is broadcast on the private
--     Realtime topic "whatsapp:<establishment_id>". The Inbox reloads at once and the
--     manager session shows a notification, without waiting for a refresh.
--   * Only users who can manage WhatsApp for that establishment may join the topic
--     (policy on realtime.messages, same rule as the WhatsApp Edge Functions).
--   * get_my_recent_whatsapp_messages lists the latest customer messages for the
--     notification bell, so they survive a page reload.

CREATE OR REPLACE FUNCTION public.whatsapp_messages_broadcast()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_name text;
BEGIN
  SELECT customer_name INTO v_name FROM public.whatsapp_conversations WHERE id = NEW.conversation_id;
  PERFORM realtime.send(
    jsonb_build_object(
      'message_id', NEW.id,
      'conversation_id', NEW.conversation_id,
      'direction', NEW.direction,
      'customer_name', v_name,
      'preview', left(coalesce(NEW.body, ''), 120),
      'message_type', NEW.message_type,
      'created_at', NEW.created_at
    ),
    'message',
    'whatsapp:' || NEW.establishment_id::text,
    true
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- A broadcast problem must never block storing a WhatsApp message.
  RAISE WARNING 'whatsapp realtime broadcast failed: %', SQLERRM;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.whatsapp_messages_broadcast() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS whatsapp_messages_broadcast ON public.whatsapp_messages;
CREATE TRIGGER whatsapp_messages_broadcast AFTER INSERT ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_messages_broadcast();

-- A new AI draft is announced too, so the Inbox shows it without a reload.
CREATE OR REPLACE FUNCTION public.whatsapp_ai_drafts_broadcast()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('draft_id', NEW.id, 'conversation_id', NEW.conversation_id, 'created_at', NEW.created_at),
    'draft',
    'whatsapp:' || NEW.establishment_id::text,
    true
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'whatsapp realtime draft broadcast failed: %', SQLERRM;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.whatsapp_ai_drafts_broadcast() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS whatsapp_ai_drafts_broadcast ON public.whatsapp_ai_drafts;
CREATE TRIGGER whatsapp_ai_drafts_broadcast AFTER INSERT ON public.whatsapp_ai_drafts
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_ai_drafts_broadcast();

DROP POLICY IF EXISTS "whatsapp managers receive their establishment broadcasts" ON realtime.messages;
CREATE POLICY "whatsapp managers receive their establishment broadcasts"
  ON realtime.messages FOR SELECT TO authenticated
  USING (
    realtime.messages.extension = 'broadcast'
    AND realtime.topic() ~ '^whatsapp:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.user_can_manage_whatsapp(substr(realtime.topic(), 10)::uuid)
  );

CREATE OR REPLACE FUNCTION public.get_my_recent_whatsapp_messages(p_since timestamptz, p_limit integer DEFAULT 50)
RETURNS TABLE (
  id uuid,
  establishment_id uuid,
  conversation_id uuid,
  customer_name text,
  customer_phone text,
  preview text,
  message_type text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT m.id, m.establishment_id, m.conversation_id, c.customer_name, c.customer_phone,
         left(coalesce(m.body, ''), 120), m.message_type, m.created_at
  FROM public.whatsapp_messages m
  JOIN public.whatsapp_conversations c ON c.id = m.conversation_id
  WHERE m.direction = 'inbound'
    AND m.created_at >= greatest(p_since, now() - interval '30 days')
    AND m.establishment_id IN (
      SELECT e.id FROM public.establishments e
      WHERE public.user_owns_establishment(e.id) OR public.is_establishment_responsible(e.id)
    )
  ORDER BY m.created_at DESC
  LIMIT least(greatest(coalesce(p_limit, 50), 1), 100);
$function$;

REVOKE ALL ON FUNCTION public.get_my_recent_whatsapp_messages(timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_recent_whatsapp_messages(timestamptz, integer) TO authenticated;
