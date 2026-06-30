CREATE TABLE IF NOT EXISTS public.signup_rate_limits (
  ip text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 1,
  reset_at timestamptz NOT NULL
);

ALTER TABLE public.signup_rate_limits ENABLE ROW LEVEL SECURITY;
-- Solo accesible con service_role (edge function), no exponer a usuarios
