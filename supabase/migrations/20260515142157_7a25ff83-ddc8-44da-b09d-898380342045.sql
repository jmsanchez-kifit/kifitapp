-- Enum tipo de premio
CREATE TYPE public.reward_tipo AS ENUM ('semanal', 'mensual');

-- Catálogo de premios
CREATE TABLE public.reward_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo public.reward_tipo NOT NULL,
  meses_requeridos INTEGER,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  icono TEXT NOT NULL DEFAULT '🏆',
  orden INTEGER NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT reward_tiers_meses_check CHECK (
    (tipo = 'mensual' AND meses_requeridos IS NOT NULL AND meses_requeridos > 0)
    OR (tipo = 'semanal' AND meses_requeridos IS NULL)
  )
);

CREATE UNIQUE INDEX reward_tiers_mensual_meses_unique
  ON public.reward_tiers (meses_requeridos)
  WHERE tipo = 'mensual';

ALTER TABLE public.reward_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view tiers"
  ON public.reward_tiers FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Admins manage tiers"
  ON public.reward_tiers FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER reward_tiers_updated_at
  BEFORE UPDATE ON public.reward_tiers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Progreso por alumno
CREATE TABLE public.user_reward_progress (
  user_id UUID PRIMARY KEY,
  semanas_cumplidas INTEGER NOT NULL DEFAULT 0,
  meses_acumulados INTEGER NOT NULL DEFAULT 0,
  ultima_semana_cumplida DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_reward_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own progress"
  ON public.user_reward_progress FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Coaches and admins view all progress"
  ON public.user_reward_progress FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

-- Premios desbloqueados
CREATE TABLE public.user_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tier_id UUID NOT NULL REFERENCES public.reward_tiers(id) ON DELETE RESTRICT,
  semana DATE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered BOOLEAN NOT NULL DEFAULT false,
  delivered_at TIMESTAMPTZ,
  delivered_by UUID,
  notas TEXT,
  manual BOOLEAN NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX user_rewards_unique_weekly
  ON public.user_rewards (user_id, tier_id, semana)
  WHERE semana IS NOT NULL;

CREATE UNIQUE INDEX user_rewards_unique_monthly
  ON public.user_rewards (user_id, tier_id)
  WHERE semana IS NULL;

CREATE INDEX user_rewards_user_idx ON public.user_rewards(user_id);

ALTER TABLE public.user_rewards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own rewards"
  ON public.user_rewards FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Coaches and admins view all rewards"
  ON public.user_rewards FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

CREATE POLICY "Admins manage rewards"
  ON public.user_rewards FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Función de recálculo
CREATE OR REPLACE FUNCTION public.recompute_user_rewards(_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _first_log DATE;
  _today_monday DATE;
  _wk DATE;
  _planificados INT;
  _registrados INT;
  _semanas INT := 0;
  _ultima DATE;
  _meses INT;
  _group_id UUID;
  _tier RECORD;
BEGIN
  SELECT group_id INTO _group_id
  FROM public.group_members
  WHERE user_id = _user_id
  LIMIT 1;

  SELECT MIN(fecha) INTO _first_log
  FROM public.exercise_logs WHERE user_id = _user_id;

  IF _first_log IS NULL OR _group_id IS NULL THEN
    INSERT INTO public.user_reward_progress (user_id, semanas_cumplidas, meses_acumulados, ultima_semana_cumplida, updated_at)
    VALUES (_user_id, 0, 0, NULL, now())
    ON CONFLICT (user_id) DO UPDATE
      SET semanas_cumplidas = 0, meses_acumulados = 0, ultima_semana_cumplida = NULL, updated_at = now();
    RETURN;
  END IF;

  -- snap _first_log al lunes
  _wk := _first_log - ((EXTRACT(ISODOW FROM _first_log)::int - 1));
  _today_monday := CURRENT_DATE - ((EXTRACT(ISODOW FROM CURRENT_DATE)::int - 1));

  WHILE _wk <= _today_monday LOOP
    SELECT COUNT(DISTINCT dia) INTO _planificados
    FROM public.weekly_plans
    WHERE group_id = _group_id AND semana = _wk;

    IF _planificados > 0 THEN
      SELECT COUNT(DISTINCT fecha) INTO _registrados
      FROM public.exercise_logs
      WHERE user_id = _user_id
        AND fecha >= _wk
        AND fecha <= _wk + 5;

      IF _registrados >= _planificados THEN
        _semanas := _semanas + 1;
        _ultima := _wk;
        -- desbloquear tiers semanales activos
        FOR _tier IN SELECT id FROM public.reward_tiers WHERE tipo = 'semanal' AND activo = true LOOP
          INSERT INTO public.user_rewards (user_id, tier_id, semana)
          VALUES (_user_id, _tier.id, _wk)
          ON CONFLICT DO NOTHING;
        END LOOP;
      END IF;
    END IF;

    _wk := _wk + 7;
  END LOOP;

  _meses := _semanas / 4;

  INSERT INTO public.user_reward_progress (user_id, semanas_cumplidas, meses_acumulados, ultima_semana_cumplida, updated_at)
  VALUES (_user_id, _semanas, _meses, _ultima, now())
  ON CONFLICT (user_id) DO UPDATE
    SET semanas_cumplidas = EXCLUDED.semanas_cumplidas,
        meses_acumulados = EXCLUDED.meses_acumulados,
        ultima_semana_cumplida = EXCLUDED.ultima_semana_cumplida,
        updated_at = now();

  -- desbloquear tiers mensuales alcanzados
  FOR _tier IN
    SELECT id FROM public.reward_tiers
    WHERE tipo = 'mensual' AND activo = true AND meses_requeridos <= _meses
  LOOP
    INSERT INTO public.user_rewards (user_id, tier_id, semana)
    VALUES (_user_id, _tier.id, NULL)
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$;

-- Trigger para recálculo
CREATE OR REPLACE FUNCTION public.trigger_recompute_rewards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.recompute_user_rewards(COALESCE(NEW.user_id, OLD.user_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER exercise_logs_recompute_rewards
  AFTER INSERT OR DELETE ON public.exercise_logs
  FOR EACH ROW EXECUTE FUNCTION public.trigger_recompute_rewards();

-- Seeds
INSERT INTO public.reward_tiers (tipo, meses_requeridos, nombre, descripcion, icono, orden) VALUES
  ('semanal', NULL, 'Semana Perfecta', 'Completaste todos los entrenamientos de la semana', '🔥', 0),
  ('mensual', 1, 'Bronce', 'Un mes de entrenamientos cumplidos', '🥉', 1),
  ('mensual', 3, 'Plata', 'Tres meses de entrenamientos cumplidos', '🥈', 2),
  ('mensual', 6, 'Oro', 'Seis meses de entrenamientos cumplidos', '🥇', 3),
  ('mensual', 12, 'Platino', 'Un año entero de entrenamientos cumplidos', '💎', 4);

-- Backfill
DO $$
DECLARE
  _u UUID;
BEGIN
  FOR _u IN SELECT DISTINCT user_id FROM public.exercise_logs LOOP
    PERFORM public.recompute_user_rewards(_u);
  END LOOP;
END $$;