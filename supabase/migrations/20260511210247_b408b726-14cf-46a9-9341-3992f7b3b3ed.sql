ALTER TABLE public.inbody_measurements ADD COLUMN archivo_url text;

INSERT INTO storage.buckets (id, name, public) VALUES ('inbody-files', 'inbody-files', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users manage own inbody files"
ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'inbody-files' AND auth.uid()::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'inbody-files' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Coaches view all inbody files"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'inbody-files' AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coach'::app_role)));