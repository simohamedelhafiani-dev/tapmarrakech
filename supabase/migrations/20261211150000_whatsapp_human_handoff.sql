-- The assistant hands conversations over to the team, but production never got
-- the 'waiting_human' status nor the hand-off table: both writes failed silently.
ALTER TABLE public.whatsapp_conversations
  DROP CONSTRAINT IF EXISTS whatsapp_conversations_status_check;
ALTER TABLE public.whatsapp_conversations
  ADD CONSTRAINT whatsapp_conversations_status_check
  CHECK (status IN ('open', 'waiting_human', 'resolved', 'closed'));

CREATE TABLE IF NOT EXISTS public.whatsapp_handoff_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'completed', 'cancelled')),
  assigned_to uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_handoff_pending_idx
  ON public.whatsapp_handoff_requests (establishment_id, status, created_at DESC);

-- Server-side only (Edge Functions with the service role).
ALTER TABLE public.whatsapp_handoff_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_handoff_requests FROM anon, authenticated;
