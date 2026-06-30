-- 1) Add validation flag to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS master_code_validated boolean NOT NULL DEFAULT false;

-- 2) Backfill: users that already have a role are considered validated
UPDATE public.profiles p
SET master_code_validated = true
WHERE EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.id);

-- 3) Update handle_new_user to NOT assign role automatically.
-- The role is assigned only after master code validation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, nombre, email, master_code_validated)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data ->> 'nombre',
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      NEW.email
    ),
    NEW.email,
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- Ensure trigger exists on auth.users (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created'
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END$$;

-- 4) Function to validate code AND grant alumno role for the current user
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

  RETURN true;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.complete_master_code_validation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_master_code_validation(text) TO authenticated;