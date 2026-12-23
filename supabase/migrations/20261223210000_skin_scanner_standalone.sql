-- Formule « scanner seul » : l'établissement n'utilise que le scanner, via /scanner/<slug>.
ALTER TABLE public.skin_scanner_settings
  ADD COLUMN IF NOT EXISTS standalone boolean NOT NULL DEFAULT false;
