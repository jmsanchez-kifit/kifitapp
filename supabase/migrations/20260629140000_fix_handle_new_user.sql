-- Restaura handle_new_user a la versión correcta:
-- 1. ON CONFLICT (id) DO NOTHING para evitar error si el trigger se dispara dos veces
-- 2. Soporte para full_name y name además de nombre (OAuth providers)
-- 3. Incluye rut desde metadata (agregado el 2026-06-25)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nombre, email, rut, master_code_validated)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data ->> 'nombre',
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      NEW.email
    ),
    NEW.email,
    NEW.raw_user_meta_data ->> 'rut',
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;
