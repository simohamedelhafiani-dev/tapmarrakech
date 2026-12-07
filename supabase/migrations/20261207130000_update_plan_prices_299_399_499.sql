-- Nouvelle grille de lancement, TTC par mois.
UPDATE public.subscription_plans SET price_mad = 299 WHERE name = 'Basic';
UPDATE public.subscription_plans SET price_mad = 399 WHERE name = 'Premium';
UPDATE public.subscription_plans SET price_mad = 499 WHERE name = 'Enterprise';
