-- Permite registrar el RPE de la sesión aunque el alumno no haya completado
-- la encuesta de salud (wellness) ese día.
--
-- Contexto: el wellness "real" vive en la tabla wellness_logs. En
-- training_sessions estas tres columnas son legacy y solo se llenan cuando se
-- completa la encuesta. Eran NOT NULL, así que crear una fila con solo el RPE
-- fallaba y el RPE se perdía en silencio. Las hacemos opcionales para que el
-- RPE pueda guardarse por sí solo.
ALTER TABLE public.training_sessions
  ALTER COLUMN cansancio_acumulado DROP NOT NULL,
  ALTER COLUMN estres DROP NOT NULL,
  ALTER COLUMN calidad_sueno DROP NOT NULL;
