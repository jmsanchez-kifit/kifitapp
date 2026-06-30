
-- Update cancel_booking to return promoted_user_id so the client can
-- trigger a push notification to the promoted user.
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
  _promoted_user UUID;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.class_bookings WHERE id = _booking_id;
  IF _b IS NULL THEN RAISE EXCEPTION 'Reserva no encontrada'; END IF;

  IF _b.user_id <> _uid AND NOT public.has_role(_uid,'admin') THEN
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

  SELECT public.promote_waitlist(_b.session_id) INTO _promoted;

  IF _promoted IS NOT NULL THEN
    SELECT user_id INTO _promoted_user FROM public.class_bookings WHERE id = _promoted;
  END IF;

  RETURN jsonb_build_object(
    'status', _new_status::text,
    'promoted_booking', _promoted,
    'promoted_user_id', _promoted_user,
    'late', _late,
    'session_id', _b.session_id
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_booking(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.cancel_booking(UUID) TO authenticated;
