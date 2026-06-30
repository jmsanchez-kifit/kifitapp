-- Agrega FK hacia auth.users en tablas que la tenían faltante.
-- NOT VALID = aplica solo a datos nuevos, no falla si hay datos huérfanos existentes.

DO $$ BEGIN
  ALTER TABLE public.training_sessions
    ADD CONSTRAINT fk_training_sessions_user
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.inbody_measurements
    ADD CONSTRAINT fk_inbody_measurements_user
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.wellness_logs
    ADD CONSTRAINT fk_wellness_logs_user
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.student_goals
    ADD CONSTRAINT fk_student_goals_user
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.wearable_connections
    ADD CONSTRAINT fk_wearable_connections_user
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.wearable_daily_metrics
    ADD CONSTRAINT fk_wearable_daily_metrics_user
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
