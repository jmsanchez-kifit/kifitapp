-- ============================================
-- AMPLIAR PERMISOS DE COACHES A TODOS LOS GRUPOS
-- ============================================

-- GROUPS: coaches pueden gestionar cualquier grupo
DROP POLICY IF EXISTS "Coaches can manage their groups" ON public.groups;
CREATE POLICY "Coaches can manage all groups"
ON public.groups
FOR ALL
TO authenticated
USING (
  coach_id = auth.uid()
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  coach_id = auth.uid()
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- También permitir que coaches creen grupos (no solo admins)
DROP POLICY IF EXISTS "Admins can create groups" ON public.groups;
CREATE POLICY "Admins and coaches can create groups"
ON public.groups
FOR INSERT
TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'coach'::app_role)
);

-- GROUP_MEMBERS: coaches ven y gestionan miembros de cualquier grupo
DROP POLICY IF EXISTS "Coaches can view their group members" ON public.group_members;
CREATE POLICY "Coaches can view all group members"
ON public.group_members
FOR SELECT
TO authenticated
USING (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Coaches can manage all group members"
ON public.group_members
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- WEEKLY_PLANS: coaches ven y gestionan planes de cualquier grupo
DROP POLICY IF EXISTS "Coaches can manage their group plans" ON public.weekly_plans;
DROP POLICY IF EXISTS "Members can view their group plans" ON public.weekly_plans;

CREATE POLICY "Coaches can manage all weekly plans"
ON public.weekly_plans
FOR ALL
TO authenticated
USING (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Members can view their group plans"
ON public.weekly_plans
FOR SELECT
TO authenticated
USING (is_member_of_group(auth.uid(), group_id));

-- EXERCISES: coaches gestionan ejercicios de cualquier plan
DROP POLICY IF EXISTS "Coaches can manage exercises" ON public.exercises;
CREATE POLICY "Coaches can manage all exercises"
ON public.exercises
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM weekly_plans wp
    JOIN groups g ON g.id = wp.group_id
    WHERE wp.id = exercises.weekly_plan_id AND g.coach_id = auth.uid()
  )
)
WITH CHECK (
  has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM weekly_plans wp
    JOIN groups g ON g.id = wp.group_id
    WHERE wp.id = exercises.weekly_plan_id AND g.coach_id = auth.uid()
  )
);

-- GROUP_TRAINING_CONFIG: coaches gestionan config de cualquier grupo
DROP POLICY IF EXISTS "Coaches can manage their group config" ON public.group_training_config;
DROP POLICY IF EXISTS "Members can view their group config" ON public.group_training_config;

CREATE POLICY "Coaches can manage all group config"
ON public.group_training_config
FOR ALL
TO authenticated
USING (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Members can view their group config"
ON public.group_training_config
FOR SELECT
TO authenticated
USING (
  is_member_of_group(auth.uid(), group_id)
  OR is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- PROFILES: coaches ven todos los perfiles
DROP POLICY IF EXISTS "Coaches can view profiles of their group members" ON public.profiles;
CREATE POLICY "Coaches can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'coach'::app_role));

-- EXERCISE_LOGS: coaches ven logs de cualquier alumno
DROP POLICY IF EXISTS "Coaches can view logs of their group members" ON public.exercise_logs;
CREATE POLICY "Coaches can view all exercise logs"
ON public.exercise_logs
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'coach'::app_role));

-- WELLNESS_LOGS: coaches ven wellness de cualquier alumno
DROP POLICY IF EXISTS "Coaches can view group members wellness logs" ON public.wellness_logs;
CREATE POLICY "Coaches can view all wellness logs"
ON public.wellness_logs
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'coach'::app_role));

-- TRAINING_SESSIONS: coaches ven sesiones de cualquier alumno
DROP POLICY IF EXISTS "Coaches can view their group members sessions" ON public.training_sessions;
CREATE POLICY "Coaches can view all training sessions"
ON public.training_sessions
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'coach'::app_role));