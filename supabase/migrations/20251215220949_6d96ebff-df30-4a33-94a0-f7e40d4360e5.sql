-- Add unique constraint for exercise_logs upsert
ALTER TABLE public.exercise_logs 
ADD CONSTRAINT exercise_logs_user_exercise_date_serie_unique 
UNIQUE (user_id, exercise_id, fecha, serie_numero);