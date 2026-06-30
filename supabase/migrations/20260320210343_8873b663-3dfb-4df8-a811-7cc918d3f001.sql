
-- =============================================
-- FIX 1: CRITICAL - Privilege escalation on user_roles
-- Drop the overly permissive admin policy and recreate with proper checks
-- =============================================

DROP POLICY IF EXISTS "Admins can manage all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;

-- Admins can view all roles
CREATE POLICY "Admins can view all roles"
ON public.user_roles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Users can view their own role
CREATE POLICY "Users can view own role"
ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

-- Only admins can insert roles
CREATE POLICY "Admins can insert roles"
ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Only admins can update roles
CREATE POLICY "Admins can update roles"
ON public.user_roles FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Only admins can delete roles
CREATE POLICY "Admins can delete roles"
ON public.user_roles FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- =============================================
-- FIX 2: Change all policies from public to authenticated
-- =============================================

-- exercise_logs
DROP POLICY IF EXISTS "Admins can view all logs" ON public.exercise_logs;
DROP POLICY IF EXISTS "Coaches can view logs of their group members" ON public.exercise_logs;
DROP POLICY IF EXISTS "Users can manage their own logs" ON public.exercise_logs;

CREATE POLICY "Admins can view all logs"
ON public.exercise_logs FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Coaches can view logs of their group members"
ON public.exercise_logs FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.user_id = exercise_logs.user_id
    AND g.coach_id = auth.uid()
  )
);

CREATE POLICY "Users can manage their own logs"
ON public.exercise_logs FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- exercises
DROP POLICY IF EXISTS "Coaches can manage exercises" ON public.exercises;
DROP POLICY IF EXISTS "Users can view exercises of their plans" ON public.exercises;

CREATE POLICY "Coaches can manage exercises"
ON public.exercises FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.weekly_plans wp
    JOIN public.groups g ON g.id = wp.group_id
    WHERE wp.id = exercises.weekly_plan_id
    AND (g.coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.weekly_plans wp
    JOIN public.groups g ON g.id = wp.group_id
    WHERE wp.id = exercises.weekly_plan_id
    AND (g.coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  )
);

CREATE POLICY "Users can view exercises of their plans"
ON public.exercises FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.weekly_plans wp
    JOIN public.group_members gm ON gm.group_id = wp.group_id
    WHERE wp.id = exercises.weekly_plan_id
    AND gm.user_id = auth.uid()
  )
);

-- group_members
DROP POLICY IF EXISTS "Admins can manage all memberships" ON public.group_members;
DROP POLICY IF EXISTS "Coaches can view their group members" ON public.group_members;
DROP POLICY IF EXISTS "Users can view their own memberships" ON public.group_members;

CREATE POLICY "Admins can manage all memberships"
ON public.group_members FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Coaches can view their group members"
ON public.group_members FOR SELECT TO authenticated
USING (public.is_coach_of_group(auth.uid(), group_id));

CREATE POLICY "Users can view their own memberships"
ON public.group_members FOR SELECT TO authenticated
USING (auth.uid() = user_id);

-- weekly_plans
DROP POLICY IF EXISTS "Coaches can manage their group plans" ON public.weekly_plans;
DROP POLICY IF EXISTS "Members can view their group plans" ON public.weekly_plans;

CREATE POLICY "Coaches can manage their group plans"
ON public.weekly_plans FOR ALL TO authenticated
USING (
  public.is_coach_of_group(auth.uid(), group_id)
  OR public.has_role(auth.uid(), 'admin')
)
WITH CHECK (
  public.is_coach_of_group(auth.uid(), group_id)
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Members can view their group plans"
ON public.weekly_plans FOR SELECT TO authenticated
USING (public.is_member_of_group(auth.uid(), group_id));

-- groups
DROP POLICY IF EXISTS "Admins can create groups" ON public.groups;
DROP POLICY IF EXISTS "Coaches can manage their groups" ON public.groups;

CREATE POLICY "Admins can create groups"
ON public.groups FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Coaches can manage their groups"
ON public.groups FOR ALL TO authenticated
USING (
  coach_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
)
WITH CHECK (
  coach_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
);
