-- Índices para escalar a 100+ usuarios activos
CREATE INDEX IF NOT EXISTS idx_exercise_logs_user_fecha ON public.exercise_logs (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_exercise_logs_user_exercise_fecha ON public.exercise_logs (user_id, exercise_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_wellness_logs_user_fecha ON public.wellness_logs (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_training_sessions_user_fecha ON public.training_sessions (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_inbody_user_fecha ON public.inbody_measurements (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_weekly_plans_group_semana_dia ON public.weekly_plans (group_id, semana, dia);
CREATE INDEX IF NOT EXISTS idx_exercises_plan_bloque_orden ON public.exercises (weekly_plan_id, bloque, orden);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members (user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_group ON public.group_members (group_id);
CREATE INDEX IF NOT EXISTS idx_groups_coach ON public.groups (coach_id);
CREATE INDEX IF NOT EXISTS idx_student_goals_user ON public.student_goals (user_id);

-- Helper SECURITY DEFINER para no recalcular el join group_members + groups en cada SELECT
CREATE OR REPLACE FUNCTION public.is_coach_of_member(_coach_id uuid, _member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.user_id = _member_id AND g.coach_id = _coach_id
  )
$$;

-- Reemplazar políticas RLS de coach con el helper (más rápido y cacheable)
DROP POLICY IF EXISTS "Coaches can view exercise logs of their group members" ON public.exercise_logs;
CREATE POLICY "Coaches can view exercise logs of their group members"
ON public.exercise_logs FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR public.is_coach_of_member(auth.uid(), user_id)
);

DROP POLICY IF EXISTS "Coaches can view training sessions of their group members" ON public.training_sessions;
CREATE POLICY "Coaches can view training sessions of their group members"
ON public.training_sessions FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR public.is_coach_of_member(auth.uid(), user_id)
);

DROP POLICY IF EXISTS "Coaches can view wellness logs of their group members" ON public.wellness_logs;
CREATE POLICY "Coaches can view wellness logs of their group members"
ON public.wellness_logs FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR public.is_coach_of_member(auth.uid(), user_id)
);