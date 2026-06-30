
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view app_settings"
ON public.app_settings FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update app_settings"
ON public.app_settings FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert app_settings"
ON public.app_settings FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Generador de código aleatorio de 6 letras A-Z
CREATE OR REPLACE FUNCTION public._generate_random_code(_len int DEFAULT 6)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  chars text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  result text := '';
  i int;
BEGIN
  FOR i IN 1.._len LOOP
    result := result || substr(chars, 1 + floor(random() * length(chars))::int, 1);
  END LOOP;
  RETURN result;
END;
$$;

-- Insertar código maestro inicial
INSERT INTO public.app_settings (key, value)
VALUES ('master_code', public._generate_random_code(6))
ON CONFLICT (key) DO NOTHING;

-- Validar código maestro (cualquiera puede validar, no se filtra el código)
CREATE OR REPLACE FUNCTION public.validate_master_code(_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_settings
    WHERE key = 'master_code'
      AND upper(value) = upper(_code)
  );
$$;

-- Obtener código maestro (solo admin)
CREATE OR REPLACE FUNCTION public.get_master_code()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _val text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  SELECT value INTO _val FROM public.app_settings WHERE key = 'master_code';
  RETURN _val;
END;
$$;

-- Regenerar código maestro (solo admin)
CREATE OR REPLACE FUNCTION public.regenerate_master_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _new text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  _new := public._generate_random_code(6);
  UPDATE public.app_settings
    SET value = _new, updated_at = now(), updated_by = auth.uid()
    WHERE key = 'master_code';
  RETURN _new;
END;
$$;

-- Permisos: revocar a anon/PUBLIC, otorgar a authenticated
REVOKE EXECUTE ON FUNCTION public.validate_master_code(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_master_code() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.regenerate_master_code() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public._generate_random_code(int) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.validate_master_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_master_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_master_code() TO authenticated;
