
-- ============ ENUMS ============
DO $$ BEGIN
  CREATE TYPE public.booking_status AS ENUM ('reservada','cancelada','cancelada_tardia','asistida','no_show');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.session_status AS ENUM ('activa','cancelada');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============ class_schedules ============
CREATE TABLE public.class_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  hora_inicio TIME NOT NULL,
  duracion_min INT NOT NULL DEFAULT 60,
  cupo_default INT NOT NULL DEFAULT 12,
  coach_id UUID REFERENCES auth.users(id),
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_schedules TO authenticated;
GRANT ALL ON public.class_schedules TO service_role;
ALTER TABLE public.class_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read schedules of their groups" ON public.class_schedules
  FOR SELECT TO authenticated
  USING (
    public.is_member_of_group(auth.uid(), group_id)
    OR public.is_coach_of_group(auth.uid(), group_id)
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Admin/coach manage schedules" ON public.class_schedules
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_coach_of_group(auth.uid(), group_id))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_coach_of_group(auth.uid(), group_id));

CREATE TRIGGER trg_class_schedules_updated BEFORE UPDATE ON public.class_schedules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ class_sessions ============
CREATE TABLE public.class_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID REFERENCES public.class_schedules(id) ON DELETE SET NULL,
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  fecha DATE NOT NULL,
  hora_inicio TIME NOT NULL,
  duracion_min INT NOT NULL DEFAULT 60,
  cupo INT NOT NULL DEFAULT 12,
  coach_id UUID REFERENCES auth.users(id),
  estado public.session_status NOT NULL DEFAULT 'activa',
  notas TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (group_id, fecha, hora_inicio)
);
CREATE INDEX idx_class_sessions_fecha ON public.class_sessions(fecha);
CREATE INDEX idx_class_sessions_group_fecha ON public.class_sessions(group_id, fecha);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_sessions TO authenticated;
GRANT ALL ON public.class_sessions TO service_role;
ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read sessions of their groups" ON public.class_sessions
  FOR SELECT TO authenticated
  USING (
    public.is_member_of_group(auth.uid(), group_id)
    OR public.is_coach_of_group(auth.uid(), group_id)
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Admin/coach manage sessions" ON public.class_sessions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_coach_of_group(auth.uid(), group_id))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_coach_of_group(auth.uid(), group_id));

CREATE TRIGGER trg_class_sessions_updated BEFORE UPDATE ON public.class_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ class_bookings ============
CREATE TABLE public.class_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  estado public.booking_status NOT NULL DEFAULT 'reservada',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ,
  cancelled_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Solo una reserva "activa" (cuenta para cupo) por usuario+clase
CREATE UNIQUE INDEX uq_active_booking_per_user_session
  ON public.class_bookings(session_id, user_id)
  WHERE estado IN ('reservada','asistida','cancelada_tardia');
CREATE INDEX idx_class_bookings_user ON public.class_bookings(user_id);
CREATE INDEX idx_class_bookings_session ON public.class_bookings(session_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_bookings TO authenticated;
GRANT ALL ON public.class_bookings TO service_role;
ALTER TABLE public.class_bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User reads own bookings" ON public.class_bookings
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.class_sessions s
      WHERE s.id = session_id AND public.is_coach_of_group(auth.uid(), s.group_id)
    )
  );

-- No INSERT/UPDATE/DELETE directos; las mutaciones se hacen vía funciones SECURITY DEFINER.

CREATE TRIGGER trg_class_bookings_updated BEFORE UPDATE ON public.class_bookings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ class_waitlist ============
CREATE TABLE public.class_waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  position INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  promoted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_waitlist_active_user_session
  ON public.class_waitlist(session_id, user_id)
  WHERE promoted_at IS NULL;
CREATE INDEX idx_waitlist_session_pos ON public.class_waitlist(session_id, position);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_waitlist TO authenticated;
GRANT ALL ON public.class_waitlist TO service_role;
ALTER TABLE public.class_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User reads waitlist relevant" ON public.class_waitlist
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.class_sessions s
      WHERE s.id = session_id AND public.is_coach_of_group(auth.uid(), s.group_id)
    )
  );

-- ============ student_plan_limits ============
CREATE TABLE public.student_plan_limits (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  clases_por_semana INT NOT NULL DEFAULT 3,
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_plan_limits TO authenticated;
GRANT ALL ON public.student_plan_limits TO service_role;
ALTER TABLE public.student_plan_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User reads own limit" ON public.student_plan_limits
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

CREATE POLICY "Admin manages limits" ON public.student_plan_limits
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_student_plan_limits_updated BEFORE UPDATE ON public.student_plan_limits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ HELPER: monday of date in chile tz ============
CREATE OR REPLACE FUNCTION public._monday_of(_d DATE) RETURNS DATE
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT _d - ((EXTRACT(ISODOW FROM _d)::int - 1));
$$;

-- ============ get_user_weekly_usage ============
CREATE OR REPLACE FUNCTION public.get_user_weekly_usage(_user_id UUID, _monday DATE)
RETURNS INT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COUNT(*)::int
  FROM public.class_bookings b
  JOIN public.class_sessions s ON s.id = b.session_id
  WHERE b.user_id = _user_id
    AND b.estado IN ('reservada','asistida','cancelada_tardia')
    AND s.fecha >= _monday
    AND s.fecha < _monday + 7;
$$;
REVOKE EXECUTE ON FUNCTION public.get_user_weekly_usage(UUID, DATE) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_user_weekly_usage(UUID, DATE) TO authenticated;

-- ============ promote_waitlist ============
CREATE OR REPLACE FUNCTION public.promote_waitlist(_session_id UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _next RECORD;
  _cupo INT;
  _ocupados INT;
  _new_booking UUID;
BEGIN
  SELECT cupo INTO _cupo FROM public.class_sessions WHERE id = _session_id AND estado = 'activa';
  IF _cupo IS NULL THEN RETURN NULL; END IF;

  SELECT COUNT(*) INTO _ocupados FROM public.class_bookings
    WHERE session_id = _session_id AND estado IN ('reservada','asistida','cancelada_tardia');
  IF _ocupados >= _cupo THEN RETURN NULL; END IF;

  SELECT * INTO _next FROM public.class_waitlist
    WHERE session_id = _session_id AND promoted_at IS NULL
    ORDER BY position ASC, created_at ASC
    LIMIT 1;
  IF _next IS NULL THEN RETURN NULL; END IF;

  INSERT INTO public.class_bookings (session_id, user_id, estado)
  VALUES (_session_id, _next.user_id, 'reservada')
  ON CONFLICT DO NOTHING
  RETURNING id INTO _new_booking;

  UPDATE public.class_waitlist SET promoted_at = now() WHERE id = _next.id;

  RETURN _new_booking;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.promote_waitlist(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.promote_waitlist(UUID) TO authenticated, service_role;

-- ============ book_class ============
CREATE OR REPLACE FUNCTION public.book_class(_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid UUID := auth.uid();
  _s RECORD;
  _start TIMESTAMPTZ;
  _now TIMESTAMPTZ := now();
  _ocupados INT;
  _limite INT;
  _usadas INT;
  _monday DATE;
  _booking_id UUID;
  _wl_pos INT;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _s FROM public.class_sessions WHERE id = _session_id;
  IF _s IS NULL THEN RAISE EXCEPTION 'Clase no encontrada'; END IF;
  IF _s.estado <> 'activa' THEN RAISE EXCEPTION 'Clase cancelada'; END IF;
  IF NOT public.is_member_of_group(_uid, _s.group_id) THEN
    RAISE EXCEPTION 'No perteneces al grupo';
  END IF;

  _start := ((_s.fecha::text || ' ' || _s.hora_inicio::text)::timestamp AT TIME ZONE 'America/Santiago');

  IF _start <= _now THEN RAISE EXCEPTION 'La clase ya comenzó'; END IF;
  IF _start - _now > interval '24 hours' THEN
    RAISE EXCEPTION 'Solo puedes reservar dentro de las 24h previas';
  END IF;

  -- ya reservada?
  IF EXISTS (
    SELECT 1 FROM public.class_bookings
    WHERE session_id = _session_id AND user_id = _uid
      AND estado IN ('reservada','asistida','cancelada_tardia')
  ) THEN
    RAISE EXCEPTION 'Ya tienes una reserva para esta clase';
  END IF;

  -- cupo plan
  _monday := public._monday_of(_s.fecha);
  SELECT clases_por_semana INTO _limite FROM public.student_plan_limits WHERE user_id = _uid;
  _limite := COALESCE(_limite, 3);
  SELECT public.get_user_weekly_usage(_uid, _monday) INTO _usadas;
  IF _usadas >= _limite THEN
    RAISE EXCEPTION 'Alcanzaste el límite de clases para esta semana (%/%)', _usadas, _limite;
  END IF;

  -- cupo clase
  SELECT COUNT(*) INTO _ocupados FROM public.class_bookings
    WHERE session_id = _session_id AND estado IN ('reservada','asistida','cancelada_tardia');

  IF _ocupados >= _s.cupo THEN
    -- waitlist
    IF EXISTS (
      SELECT 1 FROM public.class_waitlist
      WHERE session_id = _session_id AND user_id = _uid AND promoted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Ya estás en la lista de espera';
    END IF;
    SELECT COALESCE(MAX(position),0)+1 INTO _wl_pos FROM public.class_waitlist
      WHERE session_id = _session_id AND promoted_at IS NULL;
    INSERT INTO public.class_waitlist (session_id, user_id, position)
    VALUES (_session_id, _uid, _wl_pos);
    RETURN jsonb_build_object('status','waitlist','position',_wl_pos);
  END IF;

  INSERT INTO public.class_bookings (session_id, user_id, estado)
  VALUES (_session_id, _uid, 'reservada')
  RETURNING id INTO _booking_id;

  RETURN jsonb_build_object('status','booked','booking_id',_booking_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.book_class(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.book_class(UUID) TO authenticated;

-- ============ cancel_booking ============
CREATE OR REPLACE FUNCTION public.cancel_booking(_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid UUID := auth.uid();
  _b RECORD;
  _s RECORD;
  _start TIMESTAMPTZ;
  _now TIMESTAMPTZ := now();
  _late BOOLEAN;
  _new_status public.booking_status;
  _promoted UUID;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.class_bookings WHERE id = _booking_id;
  IF _b IS NULL THEN RAISE EXCEPTION 'Reserva no encontrada'; END IF;

  IF _b.user_id <> _uid AND NOT public.has_role(_uid,'admin') THEN
    -- coach del grupo también puede
    SELECT * INTO _s FROM public.class_sessions WHERE id = _b.session_id;
    IF NOT public.is_coach_of_group(_uid, _s.group_id) THEN
      RAISE EXCEPTION 'No autorizado';
    END IF;
  ELSE
    SELECT * INTO _s FROM public.class_sessions WHERE id = _b.session_id;
  END IF;

  IF _b.estado NOT IN ('reservada') THEN
    RAISE EXCEPTION 'Esta reserva ya no puede cancelarse';
  END IF;

  _start := ((_s.fecha::text || ' ' || _s.hora_inicio::text)::timestamp AT TIME ZONE 'America/Santiago');
  _late := (_start - _now) < interval '1 hour';

  IF _late AND _b.user_id = _uid THEN
    _new_status := 'cancelada_tardia';
  ELSE
    _new_status := 'cancelada';
  END IF;

  UPDATE public.class_bookings
  SET estado = _new_status,
      cancelled_at = _now,
      cancelled_by = _uid
  WHERE id = _booking_id;

  -- promocionar siguiente de la lista
  SELECT public.promote_waitlist(_b.session_id) INTO _promoted;

  RETURN jsonb_build_object(
    'status', _new_status::text,
    'promoted_booking', _promoted,
    'late', _late
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_booking(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.cancel_booking(UUID) TO authenticated;

-- ============ leave_waitlist ============
CREATE OR REPLACE FUNCTION public.leave_waitlist(_session_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid UUID := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  DELETE FROM public.class_waitlist
    WHERE session_id = _session_id AND user_id = _uid AND promoted_at IS NULL;
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.leave_waitlist(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.leave_waitlist(UUID) TO authenticated;

-- ============ generate_sessions_from_schedule ============
CREATE OR REPLACE FUNCTION public.generate_sessions_from_schedule(_schedule_id UUID, _hasta DATE)
RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _sch RECORD;
  _d DATE;
  _created INT := 0;
  _uid UUID := auth.uid();
BEGIN
  SELECT * INTO _sch FROM public.class_schedules WHERE id = _schedule_id;
  IF _sch IS NULL THEN RAISE EXCEPTION 'Plantilla no encontrada'; END IF;
  IF NOT (public.has_role(_uid,'admin') OR public.is_coach_of_group(_uid, _sch.group_id)) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF NOT _sch.activo THEN RETURN 0; END IF;

  _d := CURRENT_DATE;
  WHILE _d <= _hasta LOOP
    -- ISODOW: 1=Mon..7=Sun; dia_semana 0=Mon..6=Sun
    IF ((EXTRACT(ISODOW FROM _d)::int - 1) = _sch.dia_semana) THEN
      INSERT INTO public.class_sessions (schedule_id, group_id, nombre, fecha, hora_inicio, duracion_min, cupo, coach_id)
      VALUES (_sch.id, _sch.group_id, _sch.nombre, _d, _sch.hora_inicio, _sch.duracion_min, _sch.cupo_default, _sch.coach_id)
      ON CONFLICT (group_id, fecha, hora_inicio) DO NOTHING;
      IF FOUND THEN _created := _created + 1; END IF;
    END IF;
    _d := _d + 1;
  END LOOP;
  RETURN _created;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.generate_sessions_from_schedule(UUID, DATE) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.generate_sessions_from_schedule(UUID, DATE) TO authenticated;
