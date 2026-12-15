-- Réponses aux avis Google : l'IA prépare une réponse dès qu'un avis arrive.
-- Deux modes par établissement, stockés dans les colonnes existantes :
--   « Avec validation » (défaut) : require_approval = true  → brouillon à valider ;
--   « Automatique »              : require_approval = false → publication sur Google,
--     sauf les notes sous auto_reply_min_rating (4 = les avis de 1 à 3 étoiles restent à valider).

-- Distinguish a reply published by the automatic mode from one published by a person.
ALTER TABLE public.google_business_reviews
  ADD COLUMN IF NOT EXISTS reply_auto_published boolean NOT NULL DEFAULT false;

-- Automatic publications always claimed the review first; manual ones never do.
UPDATE public.google_business_reviews
SET reply_auto_published = true
WHERE reply_status = 'published'
  AND auto_reply_claimed_at IS NOT NULL
  AND reply_auto_published = false;

-- New establishments start in « Avec validation » with AI drafts enabled,
-- replying in the language of each review.
ALTER TABLE public.google_business_settings
  ALTER COLUMN auto_reply_enabled SET DEFAULT true,
  ALTER COLUMN require_approval SET DEFAULT true,
  ALTER COLUMN auto_reply_language SET DEFAULT 'auto';

-- Establishments where AI replies were off now get drafts to validate. This never
-- enables publication, and the activation trigger starts the cutoff now, so
-- reviews received before this migration are not answered retroactively.
UPDATE public.google_business_settings
SET auto_reply_enabled = true,
    require_approval = true,
    updated_at = now()
WHERE auto_reply_enabled = false;

-- Connected establishments without settings get the default row (cutoff = now).
INSERT INTO public.google_business_settings (establishment_id)
SELECT DISTINCT establishment_id
FROM (
  SELECT l.mapped_establishment_id AS establishment_id
  FROM public.google_business_locations l
  WHERE l.mapped_establishment_id IS NOT NULL
  UNION
  SELECT c.establishment_id
  FROM public.google_business_connections c
  WHERE c.establishment_id IS NOT NULL
) connected
WHERE EXISTS (SELECT 1 FROM public.establishments e WHERE e.id = connected.establishment_id)
ON CONFLICT (establishment_id) DO NOTHING;
