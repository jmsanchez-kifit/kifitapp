-- Tabla para nombres de bloques personalizables por grupo
CREATE TABLE public.group_block_names (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL,
  bloque INTEGER NOT NULL CHECK (bloque BETWEEN 1 AND 4),
  nombre TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (group_id, bloque)
);

ALTER TABLE public.group_block_names ENABLE ROW LEVEL SECURITY;

-- Cualquier usuario autenticado puede ver (alumnos necesitan ver nombres de su grupo)
CREATE POLICY "Anyone authenticated can view block names"
ON public.group_block_names FOR SELECT TO authenticated
USING (true);

-- Coaches y admins pueden gestionar
CREATE POLICY "Coaches and admins can manage block names"
ON public.group_block_names FOR ALL TO authenticated
USING (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  is_coach_of_group(auth.uid(), group_id)
  OR has_role(auth.uid(), 'coach'::app_role)
  OR has_role(auth.uid(), 'admin'::app_role)
);

CREATE TRIGGER update_group_block_names_updated_at
BEFORE UPDATE ON public.group_block_names
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_group_block_names_group ON public.group_block_names(group_id);