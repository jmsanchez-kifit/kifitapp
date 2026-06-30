
-- 1) wearable_connections
CREATE TABLE public.wearable_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('fitbit','oura','whoop','garmin')),
  provider_user_id TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at TIMESTAMPTZ,
  scopes TEXT,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_sync_at TIMESTAMPTZ,
  last_sync_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, provider)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.wearable_connections TO authenticated;
GRANT ALL ON public.wearable_connections TO service_role;

ALTER TABLE public.wearable_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Alumno administra sus conexiones"
  ON public.wearable_connections FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Coach ve conexiones de sus alumnos"
  ON public.wearable_connections FOR SELECT
  USING (public.is_coach_of_member(auth.uid(), user_id));

CREATE POLICY "Admin ve todas las conexiones"
  ON public.wearable_connections FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_wearable_connections_updated_at
  BEFORE UPDATE ON public.wearable_connections
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) wearable_daily_metrics
CREATE TABLE public.wearable_daily_metrics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('fitbit','oura','whoop','garmin')),
  fecha DATE NOT NULL,
  peso_kg NUMERIC,
  fc_reposo INTEGER,
  fc_promedio INTEGER,
  hrv NUMERIC,
  sueno_minutos INTEGER,
  sueno_calidad INTEGER,
  sueno_fases JSONB,
  pasos INTEGER,
  calorias INTEGER,
  minutos_activos INTEGER,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, provider, fecha)
);

CREATE INDEX idx_wdm_user_fecha ON public.wearable_daily_metrics(user_id, fecha DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.wearable_daily_metrics TO authenticated;
GRANT ALL ON public.wearable_daily_metrics TO service_role;

ALTER TABLE public.wearable_daily_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Alumno ve sus metricas"
  ON public.wearable_daily_metrics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Coach ve metricas de sus alumnos"
  ON public.wearable_daily_metrics FOR SELECT
  USING (public.is_coach_of_member(auth.uid(), user_id));

CREATE POLICY "Admin ve todas las metricas"
  ON public.wearable_daily_metrics FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_wearable_daily_metrics_updated_at
  BEFORE UPDATE ON public.wearable_daily_metrics
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) wearable_oauth_states (temporal, validar callback)
CREATE TABLE public.wearable_oauth_states (
  state TEXT NOT NULL PRIMARY KEY,
  user_id UUID NOT NULL,
  provider TEXT NOT NULL,
  code_verifier TEXT,
  redirect_uri TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '15 minutes')
);

GRANT SELECT ON public.wearable_oauth_states TO authenticated;
GRANT ALL ON public.wearable_oauth_states TO service_role;

ALTER TABLE public.wearable_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuario ve sus oauth states"
  ON public.wearable_oauth_states FOR SELECT
  USING (auth.uid() = user_id);
