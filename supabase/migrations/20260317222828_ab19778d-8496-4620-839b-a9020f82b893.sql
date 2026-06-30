-- Fix profiles RLS policies: change from public to authenticated role

-- Drop existing policies
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Coaches can view profiles of their group members" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;

-- Recreate with authenticated role
CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Coaches can view profiles of their group members"
ON public.profiles FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'coach'::app_role) AND EXISTS (
    SELECT 1 FROM groups g JOIN group_members gm ON gm.group_id = g.id
    WHERE g.coach_id = auth.uid() AND gm.user_id = profiles.id
  )
);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id);

CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id);