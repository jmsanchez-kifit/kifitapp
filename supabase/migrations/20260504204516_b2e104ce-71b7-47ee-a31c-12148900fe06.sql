DROP POLICY IF EXISTS "Anyone authenticated can view block names" ON public.group_block_names;

CREATE POLICY "Members and coaches can view block names"
ON public.group_block_names
FOR SELECT
TO authenticated
USING (
  public.is_member_of_group(auth.uid(), group_id)
  OR public.is_coach_of_group(auth.uid(), group_id)
  OR public.has_role(auth.uid(), 'coach'::app_role)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);