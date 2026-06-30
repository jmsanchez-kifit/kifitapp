
-- Create wellness_logs table
CREATE TABLE public.wellness_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  sleep_score INTEGER NOT NULL CHECK (sleep_score >= 1 AND sleep_score <= 5),
  energy_score INTEGER NOT NULL CHECK (energy_score >= 1 AND energy_score <= 5),
  soreness_score INTEGER NOT NULL CHECK (soreness_score >= 1 AND soreness_score <= 5),
  stress_score INTEGER NOT NULL CHECK (stress_score >= 1 AND stress_score <= 5),
  mood_score INTEGER NOT NULL CHECK (mood_score >= 1 AND mood_score <= 5),
  sleep_hours NUMERIC(3,1) NULL,
  notes TEXT NULL,
  wellness_score NUMERIC(5,1) NOT NULL DEFAULT 0,
  alert_status TEXT NOT NULL DEFAULT 'green',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, fecha)
);

-- Enable RLS
ALTER TABLE public.wellness_logs ENABLE ROW LEVEL SECURITY;

-- Users can manage their own wellness logs
CREATE POLICY "Users can manage their own wellness logs"
ON public.wellness_logs
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Admins can view all wellness logs
CREATE POLICY "Admins can view all wellness logs"
ON public.wellness_logs
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Coaches can view their group members' wellness logs
CREATE POLICY "Coaches can view group members wellness logs"
ON public.wellness_logs
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.groups g
    JOIN public.group_members gm ON gm.group_id = g.id
    WHERE g.coach_id = auth.uid() AND gm.user_id = wellness_logs.user_id
  )
);
