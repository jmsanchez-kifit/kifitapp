-- Tabla de membresías importadas desde el sistema del gimnasio
CREATE TABLE public.memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rut TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  plan_tipo TEXT NOT NULL DEFAULT 'otro', -- '2x', '3x', '5x', 'otro'
  plan_inicio DATE NOT NULL,
  plan_fin DATE NOT NULL,
  servicio TEXT,
  orden TEXT NOT NULL UNIQUE, -- código de orden KIFIT, evita duplicados en importación
  estado_pago TEXT NOT NULL,  -- 'AUTHORIZED' o 'OK'
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_memberships_rut ON public.memberships(rut);
CREATE INDEX idx_memberships_user_id ON public.memberships(user_id);
CREATE INDEX idx_memberships_plan_fin ON public.memberships(plan_fin);

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own memberships"
  ON public.memberships FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Coaches can view all memberships"
  ON public.memberships FOR SELECT
  USING (public.has_role(auth.uid(), 'coach'));

CREATE POLICY "Admins can manage all memberships"
  ON public.memberships FOR ALL
  USING (public.has_role(auth.uid(), 'admin'));

-- Retorna la membresía activa más reciente de un usuario
CREATE OR REPLACE FUNCTION public.get_active_membership(p_user_id UUID)
RETURNS TABLE(plan_tipo TEXT, plan_fin DATE, plan_inicio DATE)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.plan_tipo, m.plan_fin, m.plan_inicio
  FROM public.memberships m
  WHERE m.user_id = p_user_id
    AND m.plan_fin >= CURRENT_DATE
  ORDER BY m.plan_fin DESC
  LIMIT 1;
$$;
