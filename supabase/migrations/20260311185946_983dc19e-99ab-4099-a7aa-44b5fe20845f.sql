
CREATE TABLE public.training_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  cansancio_acumulado INTEGER NOT NULL CHECK (cansancio_acumulado BETWEEN 1 AND 5),
  estres INTEGER NOT NULL CHECK (estres BETWEEN 1 AND 5),
  calidad_sueno INTEGER NOT NULL CHECK (calidad_sueno BETWEEN 1 AND 5),
  rpe INTEGER CHECK (rpe BETWEEN 0 AND 10),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, fecha)
);

ALTER TABLE public.training_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own sessions"
ON public.training_sessions FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Coaches can view their group members sessions"
ON public.training_sessions FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM groups g
    JOIN group_members gm ON gm.group_id = g.id
    WHERE g.coach_id = auth.uid() AND gm.user_id = training_sessions.user_id
  )
);

CREATE POLICY "Admins can view all sessions"
ON public.training_sessions FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));
