-- 1) Add ownership check to increment_wall_post_clicks
CREATE OR REPLACE FUNCTION public.increment_wall_post_clicks(post_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.wall_post_clicks
    WHERE wall_post_clicks.post_id = increment_wall_post_clicks.post_id
      AND wall_post_clicks.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  UPDATE public.wall_posts
  SET click_count = click_count + 1
  WHERE id = increment_wall_post_clicks.post_id;
END;
$$;

-- 2) Revoke EXECUTE from public/anon on all SECURITY DEFINER helpers
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_coach_of_group(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_member_of_group(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.increment_wall_post_clicks(uuid) FROM PUBLIC, anon;

-- 3) Trigger-only functions: revoke from anon and authenticated (only postgres/triggers should call)
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 4) Make sure authenticated keeps access where needed (RLS uses these)
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_coach_of_group(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_member_of_group(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_wall_post_clicks(uuid) TO authenticated;