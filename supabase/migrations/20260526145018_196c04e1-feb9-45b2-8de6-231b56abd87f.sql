
CREATE TABLE public.group_load_distribution (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  semana_numero int NOT NULL CHECK (semana_numero BETWEEN 1 AND 10),
  fase text,
  porcentaje_carga numeric NOT NULL CHECK (porcentaje_carga > 0 AND porcentaje_carga <= 2),
  reps_default text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, semana_numero)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_load_distribution TO authenticated;
GRANT ALL ON public.group_load_distribution TO service_role;

ALTER TABLE public.group_load_distribution ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view group load distribution"
ON public.group_load_distribution FOR SELECT TO authenticated
USING (is_member_of_group(auth.uid(), group_id) OR is_coach_of_group(auth.uid(), group_id) OR has_role(auth.uid(),'coach'::app_role) OR has_role(auth.uid(),'admin'::app_role));

CREATE POLICY "Coaches manage group load distribution"
ON public.group_load_distribution FOR ALL TO authenticated
USING (is_coach_of_group(auth.uid(), group_id) OR has_role(auth.uid(),'coach'::app_role) OR has_role(auth.uid(),'admin'::app_role))
WITH CHECK (is_coach_of_group(auth.uid(), group_id) OR has_role(auth.uid(),'coach'::app_role) OR has_role(auth.uid(),'admin'::app_role));

CREATE TRIGGER trg_gld_updated_at
BEFORE UPDATE ON public.group_load_distribution
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


CREATE TABLE public.exercise_reps_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  exercise_id uuid NOT NULL,
  reps text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exercise_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exercise_reps_overrides TO authenticated;
GRANT ALL ON public.exercise_reps_overrides TO service_role;

ALTER TABLE public.exercise_reps_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own reps overrides"
ON public.exercise_reps_overrides FOR ALL TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Coaches admins view reps overrides"
ON public.exercise_reps_overrides FOR SELECT TO authenticated
USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'coach'::app_role));

CREATE TRIGGER trg_ero_updated_at
BEFORE UPDATE ON public.exercise_reps_overrides
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
