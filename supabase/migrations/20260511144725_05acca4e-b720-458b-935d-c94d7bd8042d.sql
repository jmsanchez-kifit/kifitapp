
-- InBody measurements
CREATE TABLE public.inbody_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  peso_corporal NUMERIC(5,2) NOT NULL,
  masa_muscular NUMERIC(5,2),
  grasa_corporal NUMERIC(5,2),
  porcentaje_grasa NUMERIC(5,2),
  notas TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_inbody_user_fecha ON public.inbody_measurements(user_id, fecha DESC);

ALTER TABLE public.inbody_measurements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own inbody"
  ON public.inbody_measurements FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Coaches view group inbody"
  ON public.inbody_measurements FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'coach'::app_role)
  );

CREATE TRIGGER update_inbody_updated_at
  BEFORE UPDATE ON public.inbody_measurements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Student goals
CREATE TYPE goal_tipo AS ENUM ('principal', 'secundario');
CREATE TYPE goal_estado AS ENUM ('en_progreso', 'cumplido', 'pausado');

CREATE TABLE public.student_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tipo goal_tipo NOT NULL DEFAULT 'secundario',
  titulo TEXT NOT NULL,
  metric TEXT,
  exercise_id UUID,
  valor_inicial NUMERIC,
  valor_objetivo NUMERIC,
  fecha_objetivo DATE,
  estado goal_estado NOT NULL DEFAULT 'en_progreso',
  notas TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_goals_user ON public.student_goals(user_id, tipo);

ALTER TABLE public.student_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own goals"
  ON public.student_goals FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Coaches view goals"
  ON public.student_goals FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'coach'::app_role)
  );

CREATE TRIGGER update_goals_updated_at
  BEFORE UPDATE ON public.student_goals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
