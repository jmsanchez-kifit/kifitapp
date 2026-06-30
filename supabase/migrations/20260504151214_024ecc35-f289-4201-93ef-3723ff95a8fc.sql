-- Enable RLS on realtime.messages and restrict topic subscriptions
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

-- Policy: only group members, coaches of the group, global coaches/admins can subscribe to plans-{groupId}-{week} topics
CREATE POLICY "Authenticated can read allowed realtime topics"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN realtime.topic() LIKE 'plans-%' THEN (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
      OR public.is_coach_of_group(
        auth.uid(),
        (split_part(realtime.topic(), '-', 2))::uuid
      )
      OR public.is_member_of_group(
        auth.uid(),
        (split_part(realtime.topic(), '-', 2))::uuid
      )
    )
    ELSE false
  END
);