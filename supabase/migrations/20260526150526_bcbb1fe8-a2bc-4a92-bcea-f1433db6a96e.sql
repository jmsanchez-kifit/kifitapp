
ALTER TABLE public.reward_tiers
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS semana_numero integer;
