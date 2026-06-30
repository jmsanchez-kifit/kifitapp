ALTER TABLE public.reward_tiers
  ADD COLUMN IF NOT EXISTS premio_nombre text,
  ADD COLUMN IF NOT EXISTS premio_tipo text,
  ADD COLUMN IF NOT EXISTS premio_detalle text;