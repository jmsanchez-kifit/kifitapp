
-- Table to store macro cycle configuration per group
CREATE TABLE public.group_training_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  program_start_date date NOT NULL DEFAULT CURRENT_DATE,
  current_phase_override text DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(group_id)
);

ALTER TABLE public.group_training_config ENABLE ROW LEVEL SECURITY;

-- Coaches and admins can manage config
CREATE POLICY "Coaches can manage their group config"
ON public.group_training_config FOR ALL
TO authenticated
USING (is_coach_of_group(auth.uid(), group_id) OR has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (is_coach_of_group(auth.uid(), group_id) OR has_role(auth.uid(), 'admin'::app_role));

-- Members can view config
CREATE POLICY "Members can view their group config"
ON public.group_training_config FOR SELECT
TO authenticated
USING (is_member_of_group(auth.uid(), group_id) OR is_coach_of_group(auth.uid(), group_id) OR has_role(auth.uid(), 'admin'::app_role));

-- Update trigger
CREATE TRIGGER update_group_training_config_updated_at
  BEFORE UPDATE ON public.group_training_config
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
