
CREATE OR REPLACE FUNCTION public.list_available_classes(
  _from date DEFAULT CURRENT_DATE,
  _days int DEFAULT 14
)
RETURNS TABLE (
  id uuid,
  group_id uuid,
  group_nombre text,
  nombre text,
  fecha date,
  hora_inicio time,
  duracion_min int,
  cupo int,
  coach_id uuid,
  coach_nombre text,
  estado public.session_status,
  ocupados int,
  waitlist_count int,
  my_booking_id uuid,
  my_booking_estado public.booking_status,
  my_waitlist_position int,
  is_full boolean,
  hours_until numeric,
  within_booking_window boolean,
  already_started boolean,
  weekly_used int,
  weekly_limit int
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _to date := _from + _days;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  WITH ses AS (
    SELECT s.*, g.nombre AS g_nombre, p.nombre AS c_nombre
    FROM public.class_sessions s
    JOIN public.groups g ON g.id = s.group_id
    LEFT JOIN public.profiles p ON p.id = s.coach_id
    WHERE s.fecha >= _from
      AND s.fecha < _to
      AND s.estado = 'activa'
      AND (
        public.is_member_of_group(_uid, s.group_id)
        OR public.is_coach_of_group(_uid, s.group_id)
        OR public.has_role(_uid, 'admin')
      )
  ),
  occ AS (
    SELECT b.session_id, COUNT(*)::int AS n
    FROM public.class_bookings b
    WHERE b.session_id IN (SELECT ses.id FROM ses)
      AND b.estado IN ('reservada','asistida','cancelada_tardia')
    GROUP BY b.session_id
  ),
  wl AS (
    SELECT w.session_id, COUNT(*)::int AS n
    FROM public.class_waitlist w
    WHERE w.session_id IN (SELECT ses.id FROM ses)
      AND w.promoted_at IS NULL
    GROUP BY w.session_id
  ),
  mine_b AS (
    SELECT b.session_id, b.id AS booking_id, b.estado
    FROM public.class_bookings b
    WHERE b.user_id = _uid
      AND b.session_id IN (SELECT ses.id FROM ses)
      AND b.estado IN ('reservada','asistida','cancelada_tardia')
  ),
  mine_w AS (
    SELECT w.session_id, w.position
    FROM public.class_waitlist w
    WHERE w.user_id = _uid
      AND w.promoted_at IS NULL
      AND w.session_id IN (SELECT ses.id FROM ses)
  ),
  lim AS (
    SELECT COALESCE((SELECT clases_por_semana FROM public.student_plan_limits WHERE user_id = _uid), 3) AS limite
  )
  SELECT
    ses.id,
    ses.group_id,
    ses.g_nombre,
    ses.nombre,
    ses.fecha,
    ses.hora_inicio,
    ses.duracion_min,
    ses.cupo,
    ses.coach_id,
    ses.c_nombre,
    ses.estado,
    COALESCE(occ.n, 0) AS ocupados,
    COALESCE(wl.n, 0) AS waitlist_count,
    mine_b.booking_id,
    mine_b.estado,
    mine_w.position,
    (COALESCE(occ.n, 0) >= ses.cupo) AS is_full,
    EXTRACT(EPOCH FROM (
      ((ses.fecha::text || ' ' || ses.hora_inicio::text)::timestamp AT TIME ZONE 'America/Santiago') - now()
    )) / 3600.0 AS hours_until,
    (
      ((ses.fecha::text || ' ' || ses.hora_inicio::text)::timestamp AT TIME ZONE 'America/Santiago') > now()
      AND ((ses.fecha::text || ' ' || ses.hora_inicio::text)::timestamp AT TIME ZONE 'America/Santiago') - now() <= interval '24 hours'
    ) AS within_booking_window,
    (((ses.fecha::text || ' ' || ses.hora_inicio::text)::timestamp AT TIME ZONE 'America/Santiago') <= now()) AS already_started,
    public.get_user_weekly_usage(_uid, public._monday_of(ses.fecha)) AS weekly_used,
    lim.limite AS weekly_limit
  FROM ses
  LEFT JOIN occ ON occ.session_id = ses.id
  LEFT JOIN wl ON wl.session_id = ses.id
  LEFT JOIN mine_b ON mine_b.session_id = ses.id
  LEFT JOIN mine_w ON mine_w.session_id = ses.id
  CROSS JOIN lim
  ORDER BY ses.fecha, ses.hora_inicio;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_available_classes(date, int) TO authenticated;
