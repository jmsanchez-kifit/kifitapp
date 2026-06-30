
-- Drop redundant public-role SELECT policy on exercise_logs
DROP POLICY IF EXISTS "Users can view their own logs" ON public.exercise_logs;

-- Tighten wellness_logs: coaches only see their group members
DROP POLICY IF EXISTS "Coaches can view all wellness logs" ON public.wellness_logs;
CREATE POLICY "Coaches can view wellness logs of their group members"
ON public.wellness_logs
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.user_id = wellness_logs.user_id
      AND g.coach_id = auth.uid()
  )
);

-- Tighten training_sessions similarly
DROP POLICY IF EXISTS "Coaches can view all training sessions" ON public.training_sessions;
CREATE POLICY "Coaches can view training sessions of their group members"
ON public.training_sessions
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.user_id = training_sessions.user_id
      AND g.coach_id = auth.uid()
  )
);

-- Also tighten exercise_logs: coaches only see their group members' logs
DROP POLICY IF EXISTS "Coaches can view all exercise logs" ON public.exercise_logs;
CREATE POLICY "Coaches can view exercise logs of their group members"
ON public.exercise_logs
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.user_id = exercise_logs.user_id
      AND g.coach_id = auth.uid()
  )
);
