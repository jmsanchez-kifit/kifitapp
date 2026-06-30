import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { CalendarCog, Plus, Edit, Trash2, Users, Calendar as CalendarIcon, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { DAYS_ES, addDaysISO, formatFechaCorta, formatHora, getChileMondayISO } from '@/lib/classBookingUtils';

interface Group {
  id: string;
  nombre: string;
}
interface Schedule {
  id: string;
  group_id: string;
  nombre: string;
  dia_semana: number;
  hora_inicio: string;
  duracion_min: number;
  cupo_default: number;
  activo: boolean;
}
interface SessionRow {
  id: string;
  group_id: string;
  nombre: string;
  fecha: string;
  hora_inicio: string;
  duracion_min: number;
  cupo: number;
  estado: 'activa' | 'cancelada';
}
interface PlanLimit {
  user_id: string;
  nombre: string;
  email: string;
  clases_por_semana: number;
}
interface RosterEntry {
  user_id: string;
  nombre: string;
  email: string;
  estado: string;
}
interface WaitlistEntry {
  user_id: string;
  nombre: string;
  email: string;
  position: number;
}

export default function ClasesAdmin() {
  const { role } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState<string>('');
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
  const [waitlistCounts, setWaitlistCounts] = useState<Record<string, number>>({});
  const [limits, setLimits] = useState<PlanLimit[]>([]);
  const [rosterSession, setRosterSession] = useState<SessionRow | null>(null);
  const [rosterBookings, setRosterBookings] = useState<RosterEntry[]>([]);
  const [rosterWaitlist, setRosterWaitlist] = useState<WaitlistEntry[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [editingSch, setEditingSch] = useState<Partial<Schedule> | null>(null);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [editingSes, setEditingSes] = useState<Partial<SessionRow> | null>(null);
  const [schDialog, setSchDialog] = useState(false);
  const [sesDialog, setSesDialog] = useState(false);
  const [oneOffDialog, setOneOffDialog] = useState(false);
  const [oneOff, setOneOff] = useState<{ nombre: string; fecha: string; hora: string; cupo: number; duracion: number }>({
    nombre: '',
    fecha: getChileMondayISO(),
    hora: '07:00',
    cupo: 12,
    duracion: 60,
  });

  const isAdmin = role === 'admin';

  useEffect(() => {
    supabase
      .from('groups')
      .select('id, nombre')
      .order('nombre')
      .then(({ data }) => {
        setGroups(data || []);
        if (data && data.length && !groupId) setGroupId(data[0].id);
      });
  }, []); // eslint-disable-line

  useEffect(() => {
    if (!groupId) return;
    loadSchedules();
    loadSessions();
  }, [groupId]); // eslint-disable-line

  useEffect(() => {
    if (isAdmin) loadLimits();
  }, [isAdmin]);

  const loadSchedules = async () => {
    const { data } = await supabase
      .from('class_schedules')
      .select('*')
      .eq('group_id', groupId)
      .order('dia_semana')
      .order('hora_inicio');
    setSchedules((data as Schedule[]) || []);
  };

  const loadSessions = async () => {
    const today = getChileMondayISO();
    const until = addDaysISO(today, 56);
    const { data } = await supabase
      .from('class_sessions')
      .select('*')
      .eq('group_id', groupId)
      .gte('fecha', today)
      .lt('fecha', until)
      .order('fecha')
      .order('hora_inicio');
    const s = (data as SessionRow[]) || [];
    setSessions(s);
    if (s.length) {
      const ids = s.map((x) => x.id);
      const [{ data: bk }, { data: wl }] = await Promise.all([
        supabase
          .from('class_bookings')
          .select('session_id, estado')
          .in('session_id', ids)
          .in('estado', ['reservada', 'asistida', 'cancelada_tardia']),
        supabase
          .from('class_waitlist')
          .select('session_id')
          .in('session_id', ids)
          .is('promoted_at', null),
      ]);
      const bc: Record<string, number> = {};
      (bk || []).forEach((b: any) => (bc[b.session_id] = (bc[b.session_id] || 0) + 1));
      const wc: Record<string, number> = {};
      (wl || []).forEach((w: any) => (wc[w.session_id] = (wc[w.session_id] || 0) + 1));
      setBookingCounts(bc);
      setWaitlistCounts(wc);
    }
  };

  const loadLimits = async () => {
    const { data: alumnoRoles } = await supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'alumno');
    const ids = (alumnoRoles || []).map((r) => r.user_id);
    if (!ids.length) {
      setLimits([]);
      return;
    }
    const [{ data: profs }, { data: lims }] = await Promise.all([
      supabase.from('profiles').select('id, nombre, email').in('id', ids),
      supabase.from('student_plan_limits').select('user_id, clases_por_semana').in('user_id', ids),
    ]);
    const limMap = new Map<string, number>();
    (lims || []).forEach((l: any) => limMap.set(l.user_id, l.clases_por_semana));
    const rows: PlanLimit[] = (profs || []).map((p: any) => ({
      user_id: p.id,
      nombre: p.nombre,
      email: p.email,
      clases_por_semana: limMap.get(p.id) ?? 3,
    }));
    rows.sort((a, b) => a.nombre.localeCompare(b.nombre));
    setLimits(rows);
  };

  const openRoster = async (s: SessionRow) => {
    setRosterSession(s);
    setRosterLoading(true);
    setRosterBookings([]);
    setRosterWaitlist([]);

    const [{ data: bookings }, { data: waitlistRows }] = await Promise.all([
      supabase
        .from('class_bookings')
        .select('user_id, estado')
        .eq('session_id', s.id)
        .in('estado', ['reservada', 'asistida', 'cancelada_tardia']),
      supabase
        .from('class_waitlist')
        .select('user_id, position')
        .eq('session_id', s.id)
        .is('promoted_at', null)
        .order('position'),
    ]);

    const allIds = [
      ...new Set([
        ...(bookings || []).map((b: any) => b.user_id),
        ...(waitlistRows || []).map((w: any) => w.user_id),
      ]),
    ];

    let profileMap = new Map<string, { nombre: string; email: string }>();
    if (allIds.length) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, nombre, email')
        .in('id', allIds);
      (profs || []).forEach((p: any) => profileMap.set(p.id, { nombre: p.nombre, email: p.email }));
    }

    setRosterBookings(
      (bookings || []).map((b: any) => ({
        user_id: b.user_id,
        nombre: profileMap.get(b.user_id)?.nombre ?? '—',
        email: profileMap.get(b.user_id)?.email ?? '—',
        estado: b.estado,
      }))
    );
    setRosterWaitlist(
      (waitlistRows || []).map((w: any) => ({
        user_id: w.user_id,
        nombre: profileMap.get(w.user_id)?.nombre ?? '—',
        email: profileMap.get(w.user_id)?.email ?? '—',
        position: w.position,
      }))
    );
    setRosterLoading(false);
  };

  const saveSchedule = async () => {
    if (!editingSch?.nombre || !editingSch.hora_inicio) {
      toast.error('Completa nombre y hora');
      return;
    }
    const base = {
      group_id: groupId,
      nombre: editingSch.nombre,
      hora_inicio: editingSch.hora_inicio,
      duracion_min: editingSch.duracion_min ?? 60,
      cupo_default: editingSch.cupo_default ?? 12,
      activo: editingSch.activo ?? true,
    };

    if (editingSch.id) {
      // Edición: solo un día
      const { error } = await supabase
        .from('class_schedules')
        .update({ ...base, dia_semana: editingSch.dia_semana ?? 0 })
        .eq('id', editingSch.id);
      if (error) { toast.error(error.message); return; }
    } else {
      const dias = selectedDays.length ? selectedDays : [editingSch.dia_semana ?? 0];
      const rows = dias.map((d) => ({ ...base, dia_semana: d }));
      const { error } = await supabase.from('class_schedules').insert(rows);
      if (error) { toast.error(error.message); return; }
    }
    toast.success('Horario guardado');
    setSchDialog(false);
    setEditingSch(null);
    setSelectedDays([]);
    loadSchedules();
  };

  const createOneOffSession = async () => {
    if (!oneOff.nombre || !oneOff.fecha || !oneOff.hora) {
      toast.error('Completa nombre, fecha y hora');
      return;
    }
    const { error } = await supabase.from('class_sessions').insert({
      group_id: groupId,
      nombre: oneOff.nombre,
      fecha: oneOff.fecha,
      hora_inicio: oneOff.hora + ':00',
      duracion_min: oneOff.duracion,
      cupo: oneOff.cupo,
    });
    if (error) { toast.error(error.message); return; }
    toast.success('Clase creada');
    setOneOffDialog(false);
    loadSessions();
  };

  const deleteSchedule = async (id: string) => {
    if (!confirm('¿Eliminar este horario? Las clases ya generadas se conservan.')) return;
    const { error } = await supabase.from('class_schedules').delete().eq('id', id);
    if (error) toast.error(error.message);
    else {
      toast.success('Eliminado');
      loadSchedules();
    }
  };

  const generarSesiones = async (sch: Schedule) => {
    const hasta = addDaysISO(getChileMondayISO(), 28);
    const { data, error } = await supabase.rpc('generate_sessions_from_schedule', {
      _schedule_id: sch.id,
      _hasta: hasta,
    });
    if (error) toast.error(error.message);
    else {
      toast.success(`${data ?? 0} clases generadas`);
      loadSessions();
    }
  };

  const saveSesion = async () => {
    if (!editingSes?.id) return;
    const { error } = await supabase
      .from('class_sessions')
      .update({
        cupo: editingSes.cupo,
        estado: editingSes.estado,
        notas: (editingSes as any).notas ?? null,
      })
      .eq('id', editingSes.id);
    if (error) toast.error(error.message);
    else {
      toast.success('Clase actualizada');
      setSesDialog(false);
      setEditingSes(null);
      loadSessions();
    }
  };

  const updateLimit = async (userId: string, value: number) => {
    const { error } = await supabase
      .from('student_plan_limits')
      .upsert({ user_id: userId, clases_por_semana: value }, { onConflict: 'user_id' });
    if (error) toast.error(error.message);
    else {
      toast.success('Cupo actualizado');
      setLimits((prev) =>
        prev.map((l) => (l.user_id === userId ? { ...l, clases_por_semana: value } : l))
      );
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-3">
            <CalendarCog className="w-8 h-8 text-primary" />
            Gestión de clases
          </h1>
          <p className="text-muted-foreground mt-1">Horarios, cupos y reservas</p>
        </div>
        <Select value={groupId} onValueChange={setGroupId}>
          <SelectTrigger className="w-64">
            <SelectValue placeholder="Selecciona grupo" />
          </SelectTrigger>
          <SelectContent>
            {groups.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="horarios">
        <TabsList>
          <TabsTrigger value="horarios">Horarios</TabsTrigger>
          <TabsTrigger value="sesiones">Próximas clases</TabsTrigger>
          {isAdmin && <TabsTrigger value="limites">Cupos por alumno</TabsTrigger>}
        </TabsList>

        <TabsContent value="horarios" className="space-y-4 mt-6">
          <div className="flex justify-end">
            <Button
              variant="gym"
              onClick={() => {
                setEditingSch({ duracion_min: 60, cupo_default: 12, activo: true });
                setSelectedDays([1]); // por defecto lunes
                setSchDialog(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" /> Nuevo horario
            </Button>
          </div>
          {schedules.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8">
              Sin horarios configurados
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {schedules.map((s) => (
                <div key={s.id} className="glass-card p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-semibold">{s.nombre}</p>
                      <p className="text-sm text-muted-foreground">
                        {DAYS_ES[s.dia_semana]} · {formatHora(s.hora_inicio)} · {s.duracion_min} min
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Cupo por defecto: {s.cupo_default}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingSch(s);
                          setSchDialog(true);
                        }}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => deleteSchedule(s.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full mt-2"
                    onClick={() => generarSesiones(s)}
                  >
                    <CalendarIcon className="w-4 h-4 mr-2" /> Generar próximas 4 semanas
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="sesiones" className="space-y-2 mt-6">
          <div className="flex justify-end">
            <Button
              variant="gym"
              onClick={() => {
                setOneOff({
                  nombre: '',
                  fecha: getChileMondayISO(),
                  hora: '07:00',
                  cupo: 12,
                  duracion: 60,
                });
                setOneOffDialog(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" /> Crear clase puntual
            </Button>
          </div>
          {sessions.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8">
              No hay clases generadas
            </p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => {
                const ocupados = bookingCounts[s.id] || 0;
                const wl = waitlistCounts[s.id] || 0;
                return (
                  <div
                    key={s.id}
                    className="glass-card p-3 flex items-center justify-between flex-wrap gap-2"
                  >
                    <div>
                      <p className="font-medium">
                        {s.nombre}{' '}
                        {s.estado === 'cancelada' && (
                          <span className="text-xs text-destructive ml-2">CANCELADA</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatFechaCorta(s.fecha)} · {formatHora(s.hora_inicio)} · {s.duracion_min}{' '}
                        min
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm flex items-center gap-1">
                        <Users className="w-4 h-4 text-primary" />
                        {ocupados}/{s.cupo}
                        {wl > 0 && (
                          <span className="text-xs text-muted-foreground ml-1">+{wl} esp.</span>
                        )}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openRoster(s)}
                      >
                        <List className="w-4 h-4 mr-1" /> Inscritos
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingSes(s);
                          setSesDialog(true);
                        }}
                      >
                        <Edit className="w-4 h-4 mr-1" /> Editar
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {isAdmin && (
          <TabsContent value="limites" className="space-y-2 mt-6">
            {limits.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-8">Sin alumnos</p>
            ) : (
              <div className="space-y-2">
                {limits.map((l) => (
                  <div
                    key={l.user_id}
                    className="glass-card p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-medium">{l.nombre}</p>
                      <p className="text-xs text-muted-foreground">{l.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-muted-foreground">Clases/semana:</label>
                      <Input
                        type="number"
                        min={0}
                        max={14}
                        className="w-20"
                        defaultValue={l.clases_por_semana}
                        onBlur={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (!isNaN(v) && v !== l.clases_por_semana) updateLimit(l.user_id, v);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Dialog horario */}
      <Dialog open={schDialog} onOpenChange={setSchDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSch?.id ? 'Editar horario' : 'Nuevo horario'}</DialogTitle>
          </DialogHeader>
          {editingSch && (
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium">Nombre</label>
                <Input
                  value={editingSch.nombre || ''}
                  onChange={(e) => setEditingSch({ ...editingSch, nombre: e.target.value })}
                  placeholder="Funcional 7 AM"
                />
              </div>
              <div>
                <label className="text-sm font-medium">
                  {editingSch.id ? 'Día' : 'Días (puedes elegir varios)'}
                </label>
                {editingSch.id ? (
                  <Select
                    value={String(editingSch.dia_semana ?? 0)}
                    onValueChange={(v) => setEditingSch({ ...editingSch, dia_semana: Number(v) })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAYS_ES.map((d, i) => (
                        <SelectItem key={i} value={String(i)}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {DAYS_ES.map((d, i) => {
                      const on = selectedDays.includes(i);
                      return (
                        <button
                          type="button"
                          key={i}
                          onClick={() =>
                            setSelectedDays((prev) =>
                              prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i].sort()
                            )
                          }
                          className={
                            'px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ' +
                            (on
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background border-border text-foreground hover:bg-accent')
                          }
                        >
                          {d.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div>
                <label className="text-sm font-medium">Hora inicio</label>
                <Input
                  type="time"
                  value={(editingSch.hora_inicio || '').slice(0, 5)}
                  onChange={(e) =>
                    setEditingSch({ ...editingSch, hora_inicio: e.target.value + ':00' })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm font-medium">Duración (min)</label>
                  <Input
                    type="number"
                    value={editingSch.duracion_min ?? 60}
                    onChange={(e) =>
                      setEditingSch({ ...editingSch, duracion_min: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Cupo por defecto</label>
                  <Input
                    type="number"
                    value={editingSch.cupo_default ?? 12}
                    onChange={(e) =>
                      setEditingSch({ ...editingSch, cupo_default: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSchDialog(false)}>
                  Cancelar
                </Button>
                <Button variant="gym" onClick={saveSchedule}>
                  Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog sesión */}
      <Dialog open={sesDialog} onOpenChange={setSesDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar clase</DialogTitle>
          </DialogHeader>
          {editingSes && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {editingSes.nombre} · {formatFechaCorta(editingSes.fecha!)} ·{' '}
                {formatHora(editingSes.hora_inicio!)}
              </p>
              <div>
                <label className="text-sm font-medium">Cupo</label>
                <Input
                  type="number"
                  value={editingSes.cupo ?? 12}
                  onChange={(e) =>
                    setEditingSes({ ...editingSes, cupo: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-sm font-medium">Estado</label>
                <Select
                  value={editingSes.estado || 'activa'}
                  onValueChange={(v) =>
                    setEditingSes({ ...editingSes, estado: v as 'activa' | 'cancelada' })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="activa">Activa</SelectItem>
                    <SelectItem value="cancelada">Cancelada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSesDialog(false)}>
                  Cancelar
                </Button>
                <Button variant="gym" onClick={saveSesion}>
                  Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog inscritos */}
      <Dialog open={!!rosterSession} onOpenChange={(open) => { if (!open) setRosterSession(null); }}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              {rosterSession?.nombre}
            </DialogTitle>
          </DialogHeader>
          {rosterSession && (
            <p className="text-xs text-muted-foreground -mt-2 mb-3">
              {formatFechaCorta(rosterSession.fecha)} · {formatHora(rosterSession.hora_inicio)} · {rosterSession.duracion_min} min
            </p>
          )}
          {rosterLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary" />
                  Inscritos ({rosterBookings.length}/{rosterSession?.cupo ?? 0})
                </p>
                {rosterBookings.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3 text-center border border-dashed rounded-lg">
                    Sin inscritos
                  </p>
                ) : (
                  <div className="space-y-1">
                    {rosterBookings.map((b, i) => (
                      <div key={b.user_id} className="flex items-center gap-3 p-2 rounded-lg bg-muted/40">
                        <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{b.nombre}</p>
                          <p className="text-xs text-muted-foreground truncate">{b.email}</p>
                        </div>
                        {b.estado !== 'reservada' && (
                          <span className="text-xs text-muted-foreground shrink-0">{b.estado}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {rosterWaitlist.length > 0 && (
                <div>
                  <p className="text-sm font-semibold mb-2 text-muted-foreground">
                    Lista de espera ({rosterWaitlist.length})
                  </p>
                  <div className="space-y-1">
                    {rosterWaitlist.map((w) => (
                      <div key={w.user_id} className="flex items-center gap-3 p-2 rounded-lg bg-muted/20">
                        <span className="w-6 h-6 rounded-full bg-muted text-muted-foreground text-xs font-bold flex items-center justify-center shrink-0">
                          {w.position}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{w.nombre}</p>
                          <p className="text-xs text-muted-foreground truncate">{w.email}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog clase puntual */}
      <Dialog open={oneOffDialog} onOpenChange={setOneOffDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Crear clase puntual</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Nombre</label>
              <Input
                value={oneOff.nombre}
                onChange={(e) => setOneOff({ ...oneOff, nombre: e.target.value })}
                placeholder="Open box, clínica, etc."
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm font-medium">Fecha</label>
                <Input
                  type="date"
                  value={oneOff.fecha}
                  onChange={(e) => setOneOff({ ...oneOff, fecha: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Hora</label>
                <Input
                  type="time"
                  value={oneOff.hora}
                  onChange={(e) => setOneOff({ ...oneOff, hora: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm font-medium">Duración (min)</label>
                <Input
                  type="number"
                  value={oneOff.duracion}
                  onChange={(e) => setOneOff({ ...oneOff, duracion: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Cupo</label>
                <Input
                  type="number"
                  value={oneOff.cupo}
                  onChange={(e) => setOneOff({ ...oneOff, cupo: Number(e.target.value) })}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              La clase se crea solo para esta fecha. Para clases recurrentes, usa "Horarios".
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOneOffDialog(false)}>
                Cancelar
              </Button>
              <Button variant="gym" onClick={createOneOffSession}>
                Crear
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
