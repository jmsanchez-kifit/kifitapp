
-- Update complete_master_code_validation to auto-enroll user in all groups
CREATE OR REPLACE FUNCTION public.complete_master_code_validation(_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _ok boolean;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.app_settings
    WHERE key = 'master_code'
      AND upper(value) = upper(_code)
  ) INTO _ok;

  IF NOT _ok THEN
    RETURN false;
  END IF;

  UPDATE public.profiles
    SET master_code_validated = true
    WHERE id = _uid;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (_uid, 'alumno')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Auto-enroll en todos los grupos existentes
  INSERT INTO public.group_members (group_id, user_id)
  SELECT g.id, _uid FROM public.groups g
  ON CONFLICT DO NOTHING;

  RETURN true;
END;
$function$;

-- Helper that the edge function can call with service role to enroll a specific user
CREATE OR REPLACE FUNCTION public.enroll_user_in_all_groups(_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.group_members (group_id, user_id)
  SELECT g.id, _user_id FROM public.groups g
  ON CONFLICT DO NOTHING;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.enroll_user_in_all_groups(uuid) FROM PUBLIC, anon, authenticated;

-- Backfill: inscribir todos los alumnos existentes en todos los grupos
INSERT INTO public.group_members (group_id, user_id)
SELECT g.id, ur.user_id
FROM public.groups g
CROSS JOIN public.user_roles ur
WHERE ur.role = 'alumno'
ON CONFLICT DO NOTHING;
