-- WhatsApp AI assistant: per-establishment settings, reply drafts and a per-conversation pause.
-- The assistant is OFF by default and starts in "draft" mode: nothing is sent to a
-- customer until the establishment explicitly enables it.
-- Like the other WhatsApp tables, there are no client policies: every read and
-- write goes through authenticated Edge Functions that check user_can_manage_whatsapp.

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_settings (
  establishment_id uuid PRIMARY KEY REFERENCES public.establishments(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'draft' CHECK (mode IN ('draft', 'auto')),
  custom_notes text NOT NULL DEFAULT '' CHECK (length(custom_notes) <= 6000),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  inbound_message_id uuid NOT NULL REFERENCES public.whatsapp_messages(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4096),
  needs_handoff boolean NOT NULL DEFAULT false,
  handoff_reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'discarded', 'superseded', 'auto_sent', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_ai_drafts_inbound_message_key UNIQUE (inbound_message_id)
);

CREATE INDEX IF NOT EXISTS whatsapp_ai_drafts_conversation_idx
  ON public.whatsapp_ai_drafts (conversation_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_ai_drafts_establishment_created_idx
  ON public.whatsapp_ai_drafts (establishment_id, created_at DESC);

-- A team member answering by hand pauses the assistant for that conversation.
ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS ai_paused_until timestamptz;

ALTER TABLE public.whatsapp_ai_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_ai_drafts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.whatsapp_ai_settings FROM anon, authenticated;
REVOKE ALL ON public.whatsapp_ai_drafts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_settings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_drafts TO service_role;
