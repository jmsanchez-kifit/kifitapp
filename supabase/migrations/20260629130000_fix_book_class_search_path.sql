-- Agrega SET search_path = public que faltó en la reescritura del 2026-06-23
CREATE OR REPLACE FUNCTION public.book_class(_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _s public.class_sessions%ROWTYPE;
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

  -- ya reservada esta sesión?
  IF EXISTS (
    SELECT 1 FROM public.class_bookings
    WHERE session_id = _session_id AND user_id = _uid
      AND estado IN ('reservada','asistida','cancelada_tardia')
  ) THEN
    RAISE EXCEPTION 'Ya tienes una reserva para esta clase';
  END IF;

  -- máximo 1 clase por día
  IF EXISTS (
    SELECT 1
    FROM public.class_bookings cb
    JOIN public.class_sessions cs ON cs.id = cb.session_id
    WHERE cb.user_id = _uid
      AND cb.estado IN ('reservada', 'cancelada_tardia')
      AND cs.fecha = _s.fecha
  ) THEN
    RAISE EXCEPTION 'Ya tienes una clase agendada para ese día';
  END IF;

  -- cupo plan semanal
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
