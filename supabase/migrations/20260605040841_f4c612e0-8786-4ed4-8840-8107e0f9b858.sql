
-- Table for redemption tokens
CREATE TABLE public.reward_redemption_tokens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_reward_id UUID NOT NULL UNIQUE REFERENCES public.user_rewards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '15 minutes')
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reward_redemption_tokens TO authenticated;
GRANT ALL ON public.reward_redemption_tokens TO service_role;

ALTER TABLE public.reward_redemption_tokens ENABLE ROW LEVEL SECURITY;

-- Alumno: insert/select/delete sus propios tokens
CREATE POLICY "Alumno gestiona sus tokens"
ON public.reward_redemption_tokens
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Coach/Admin: pueden leer todos los tokens (para validar al escanear)
CREATE POLICY "Coach y admin leen tokens"
ON public.reward_redemption_tokens
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

CREATE INDEX idx_reward_redemption_tokens_token ON public.reward_redemption_tokens(token);

-- Función: crear/refrescar token para un user_reward del propio alumno
CREATE OR REPLACE FUNCTION public.create_reward_redemption_token(_user_reward_id UUID)
RETURNS TABLE(token TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _owner UUID;
  _delivered BOOLEAN;
  _new_token TEXT;
  _exp TIMESTAMPTZ;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT ur.user_id, ur.delivered INTO _owner, _delivered
  FROM public.user_rewards ur
  WHERE ur.id = _user_reward_id;

  IF _owner IS NULL THEN
    RAISE EXCEPTION 'Premio no encontrado';
  END IF;
  IF _owner <> _uid THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF _delivered THEN
    RAISE EXCEPTION 'Premio ya entregado';
  END IF;

  _new_token := replace(replace(replace(encode(gen_random_bytes(18), 'base64'), '+', '-'), '/', '_'), '=', '');
  _exp := now() + interval '15 minutes';

  INSERT INTO public.reward_redemption_tokens (user_reward_id, user_id, token, expires_at)
  VALUES (_user_reward_id, _uid, _new_token, _exp)
  ON CONFLICT (user_reward_id) DO UPDATE
    SET token = EXCLUDED.token,
        expires_at = EXCLUDED.expires_at,
        created_at = now();

  RETURN QUERY SELECT _new_token, _exp;
END;
$$;

-- Función: canjear token (solo coach/admin)
CREATE OR REPLACE FUNCTION public.redeem_reward_token(_token TEXT, _notas TEXT DEFAULT NULL)
RETURNS TABLE(
  user_reward_id UUID,
  alumno_id UUID,
  alumno_nombre TEXT,
  tier_nombre TEXT,
  tier_icono TEXT,
  premio_nombre TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _tok RECORD;
  _ur RECORD;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT (public.has_role(_uid, 'admin') OR public.has_role(_uid, 'coach')) THEN
    RAISE EXCEPTION 'Solo coach o admin pueden canjear';
  END IF;

  SELECT * INTO _tok FROM public.reward_redemption_tokens WHERE token = _token;
  IF _tok IS NULL THEN
    RAISE EXCEPTION 'Token inválido';
  END IF;
  IF _tok.expires_at < now() THEN
    DELETE FROM public.reward_redemption_tokens WHERE id = _tok.id;
    RAISE EXCEPTION 'Token expirado';
  END IF;

  SELECT * INTO _ur FROM public.user_rewards WHERE id = _tok.user_reward_id;
  IF _ur.delivered THEN
    DELETE FROM public.reward_redemption_tokens WHERE id = _tok.id;
    RAISE EXCEPTION 'Premio ya entregado';
  END IF;

  UPDATE public.user_rewards
    SET delivered = true,
        delivered_at = now(),
        delivered_by = _uid,
        notas = COALESCE(_notas, notas)
    WHERE id = _ur.id;

  DELETE FROM public.reward_redemption_tokens WHERE id = _tok.id;

  RETURN QUERY
  SELECT ur.id,
         p.id,
         p.nombre,
         rt.nombre,
         rt.icono,
         rt.premio_nombre
  FROM public.user_rewards ur
  JOIN public.profiles p ON p.id = ur.user_id
  JOIN public.reward_tiers rt ON rt.id = ur.tier_id
  WHERE ur.id = _ur.id;
END;
$$;

-- Realtime para user_rewards (para que alumno detecte entrega)
ALTER TABLE public.user_rewards REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_rewards;
