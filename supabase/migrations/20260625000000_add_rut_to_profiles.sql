-- Agregar columna rut a profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rut TEXT;

-- Actualizar el trigger handle_new_user para leer rut desde metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nombre, email, rut)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'nombre', NEW.email),
    NEW.email,
    NEW.raw_user_meta_data ->> 'rut'
  );

  RETURN NEW;
END;
$$;
