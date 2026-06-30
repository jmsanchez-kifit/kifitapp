CREATE TABLE public.exercise_overrides (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  exercise_id uuid NOT NULL,
  nombre_custom text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exercise_id)
);

ALTER TABLE public.exercise_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own exercise overrides"
  ON public.exercise_overrides FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Coaches and admins can view overrides"
  ON public.exercise_overrides FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coach'::app_role));

CREATE TRIGGER update_exercise_overrides_updated_at
  BEFORE UPDATE ON public.exercise_overrides
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_exercise_overrides_user ON public.exercise_overrides(user_id);
CREATE INDEX idx_exercise_overrides_exercise ON public.exercise_overrides(exercise_id);