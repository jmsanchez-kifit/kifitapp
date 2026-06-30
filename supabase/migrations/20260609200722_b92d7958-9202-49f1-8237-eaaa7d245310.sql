
-- Listar reservas de una sesión (coach del grupo o admin)
CREATE OR REPLACE FUNCTION public.list_session_bookings(_session_id uuid)
RETURNS TABLE(
  booking_id uuid,
  user_id uuid,
  nombre text,
  email text,
  estado public.booking_status,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _s RECORD;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO _s FROM public.class_sessions WHERE id = _session_id;
  IF _s IS NULL THEN RAISE EXCEPTION 'Clase no encontrada'; END IF;
  IF NOT (public.has_role(_uid,'admin') OR public.is_coach_of_group(_uid, _s.group_id)) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT b.id, b.user_id, p.nombre, p.email, b.estado, b.created_at
  FROM public.class_bookings b
  JOIN public.profiles p ON p.id = b.user_id
  WHERE b.session_id = _session_id
    AND b.estado IN ('reservada','asistida','no_show','cancelada_tardia')
  ORDER BY p.nombre ASC;
END;
$$;

-- Marcar asistencia
CREATE OR REPLACE FUNCTION public.mark_attendance(_booking_id uuid, _estado public.booking_status)
RETURNS public.booking_status
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _b RECORD;
  _s RECORD;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _estado NOT IN ('asistida','no_show','reservada') THEN
    RAISE EXCEPTION 'Estado inválido';
  END IF;
  SELECT * INTO _b FROM public.class_bookings WHERE id = _booking_id;
  IF _b IS NULL THEN RAISE EXCEPTION 'Reserva no encontrada'; END IF;
  SELECT * INTO _s FROM public.class_sessions WHERE id = _b.session_id;
  IF NOT (public.has_role(_uid,'admin') OR public.is_coach_of_group(_uid, _s.group_id)) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  UPDATE public.class_bookings
  SET estado = _estado
  WHERE id = _booking_id;

  RETURN _estado;
END;
$$;

-- Listar sesiones del coach en un rango (para la página de asistencia)
CREATE OR REPLACE FUNCTION public.list_coach_sessions(_from date DEFAULT CURRENT_DATE - 7, _days integer DEFAULT 14)
RETURNS TABLE(
  id uuid,
  group_id uuid,
  group_nombre text,
  nombre text,
  fecha date,
  hora_inicio time,
  duracion_min integer,
  cupo integer,
  estado public.session_status,
  reservados integer,
  asistieron integer,
  no_show integer
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _to date := _from + _days;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  RETURN QUERY
  SELECT
    s.id, s.group_id, g.nombre, s.nombre, s.fecha, s.hora_inicio,
    s.duracion_min, s.cupo, s.estado,
    COALESCE(SUM(CASE WHEN b.estado IN ('reservada','asistida','cancelada_tardia','no_show') THEN 1 ELSE 0 END), 0)::int AS reservados,
    COALESCE(SUM(CASE WHEN b.estado = 'asistida' THEN 1 ELSE 0 END), 0)::int AS asistieron,
    COALESCE(SUM(CASE WHEN b.estado = 'no_show' THEN 1 ELSE 0 END), 0)::int AS no_show
  FROM public.class_sessions s
  JOIN public.groups g ON g.id = s.group_id
  LEFT JOIN public.class_bookings b ON b.session_id = s.id
  WHERE s.fecha >= _from AND s.fecha < _to
    AND (public.has_role(_uid,'admin') OR public.is_coach_of_group(_uid, s.group_id))
  GROUP BY s.id, g.nombre
  ORDER BY s.fecha DESC, s.hora_inicio DESC;
END;
$$;
