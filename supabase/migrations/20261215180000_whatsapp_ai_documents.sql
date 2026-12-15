-- Reference documents for the WhatsApp AI assistant: each establishment gives the
-- assistant up to 5 documents (tarifs, prestations, conditions, FAQ…), uploaded as
-- PDF or TXT. Only the extracted text is stored: the browser extracts it, the
-- assistant reads it with the establishment "fiche" before answering or booking.
-- Like the other WhatsApp AI tables, there are no client policies: every read and
-- write goes through the whatsapp-ai-assistant Edge Function, which checks
-- user_can_manage_whatsapp.

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 120),
  file_type text NOT NULL CHECK (file_type IN ('pdf', 'txt')),
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 40000),
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_ai_documents_establishment_idx
  ON public.whatsapp_ai_documents (establishment_id, created_at);

ALTER TABLE public.whatsapp_ai_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_ai_documents FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_documents TO service_role;

COMMENT ON TABLE public.whatsapp_ai_documents IS
  'Text of the PDF/TXT documents an establishment gives its WhatsApp AI assistant (max 5, read through whatsapp-ai-assistant only).';
