CREATE TABLE public.student_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  plan_nombre text NOT NULL DEFAULT 'Personalizado',
  frecuencia_semanal integer NOT NULL DEFAULT 3 CHECK (frecuencia_semanal BETWEEN 1 AND 7),
  fecha_inicio date NOT NULL DEFAULT CURRENT_DATE,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.student_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own plan" ON public.student_plans
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Coaches view plans" ON public.student_plans
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coach'::app_role));

CREATE TRIGGER update_student_plans_updated_at
  BEFORE UPDATE ON public.student_plans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();