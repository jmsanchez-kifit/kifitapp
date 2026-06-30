ALTER TABLE public.notification_recipients ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ NULL;

CREATE POLICY "Users delete own recipient row"
ON public.notification_recipients
FOR DELETE
USING (auth.uid() = user_id);