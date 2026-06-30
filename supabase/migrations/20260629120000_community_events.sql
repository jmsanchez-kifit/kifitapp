-- Salidas deportivas en comunidad
-- Los alumnos pueden crear eventos y otros alumnos se inscriben

CREATE TABLE IF NOT EXISTS public.community_events (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo           TEXT NOT NULL,
  descripcion      TEXT,
  fecha            DATE NOT NULL,
  hora             TIME NOT NULL,
  ubicacion        TEXT NOT NULL,
  ubicacion_url    TEXT,
  created_by       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  max_participantes INT NOT NULL DEFAULT 20,
  activo           BOOLEAN NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_event_participants (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL REFERENCES public.community_events(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

ALTER TABLE public.community_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_event_participants ENABLE ROW LEVEL SECURITY;

-- community_events policies
CREATE POLICY "auth_read_events" ON public.community_events
  FOR SELECT TO authenticated USING (activo = true);

CREATE POLICY "auth_create_events" ON public.community_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "creator_update_event" ON public.community_events
  FOR UPDATE TO authenticated USING (auth.uid() = created_by);

CREATE POLICY "creator_or_admin_delete_event" ON public.community_events
  FOR DELETE TO authenticated USING (
    auth.uid() = created_by
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- community_event_participants policies
CREATE POLICY "auth_read_participants" ON public.community_event_participants
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "users_join_event" ON public.community_event_participants
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users_leave_event" ON public.community_event_participants
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- RPC: lista de eventos con contador de participantes y si yo ya me uní
CREATE OR REPLACE FUNCTION public.list_community_events(
  _from DATE DEFAULT CURRENT_DATE,
  _days INT  DEFAULT 90
)
RETURNS TABLE (
  id                UUID,
  titulo            TEXT,
  descripcion       TEXT,
  fecha             DATE,
  hora              TIME,
  ubicacion         TEXT,
  ubicacion_url     TEXT,
  created_by        UUID,
  creator_nombre    TEXT,
  max_participantes INT,
  participant_count BIGINT,
  i_joined          BOOLEAN,
  created_at        TIMESTAMPTZ
)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    ce.id,
    ce.titulo,
    ce.descripcion,
    ce.fecha,
    ce.hora,
    ce.ubicacion,
    ce.ubicacion_url,
    ce.created_by,
    COALESCE(p.nombre, '') AS creator_nombre,
    ce.max_participantes,
    COUNT(cep.id)::BIGINT   AS participant_count,
    BOOL_OR(cep.user_id = auth.uid()) AS i_joined,
    ce.created_at
  FROM public.community_events ce
  LEFT JOIN public.profiles p ON p.id = ce.created_by
  LEFT JOIN public.community_event_participants cep ON cep.event_id = ce.id
  WHERE ce.activo = true
    AND ce.fecha >= _from
    AND ce.fecha < (_from + _days)
  GROUP BY
    ce.id, ce.titulo, ce.descripcion, ce.fecha, ce.hora,
    ce.ubicacion, ce.ubicacion_url, ce.created_by, p.nombre,
    ce.max_participantes, ce.created_at
  ORDER BY ce.fecha, ce.hora
$$;

-- RPC: participantes de un evento
CREATE OR REPLACE FUNCTION public.get_event_participants(_event_id UUID)
RETURNS TABLE (
  user_id   UUID,
  nombre    TEXT,
  joined_at TIMESTAMPTZ
)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    cep.user_id,
    COALESCE(p.nombre, 'Usuario') AS nombre,
    cep.joined_at
  FROM public.community_event_participants cep
  LEFT JOIN public.profiles p ON p.id = cep.user_id
  WHERE cep.event_id = _event_id
  ORDER BY cep.joined_at
$$;
