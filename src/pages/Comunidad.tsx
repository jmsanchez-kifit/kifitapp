import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  Mountain, MapPin, Calendar, Clock, Users, Plus, X, ExternalLink, ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

interface CommunityEvent {
  id: string;
  titulo: string;
  descripcion: string | null;
  fecha: string;
  hora: string;
  ubicacion: string;
  ubicacion_url: string | null;
  created_by: string;
  creator_nombre: string;
  max_participantes: number;
  participant_count: number;
  i_joined: boolean;
  created_at: string;
}

interface Participant {
  user_id: string;
  nombre: string;
  joined_at: string;
}

interface EventForm {
  titulo: string;
  descripcion: string;
  fecha: string;
  hora: string;
  ubicacion: string;
  ubicacion_url: string;
  max_participantes: string;
}

const EMPTY_FORM: EventForm = {
  titulo: '',
  descripcion: '',
  fecha: '',
  hora: '',
  ubicacion: '',
  ubicacion_url: '',
  max_participantes: '20',
};

function formatFechaLarga(fecha: string, hora: string): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const fechaStr = dt.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  const [h, min] = hora.split(':');
  return `${fechaStr.charAt(0).toUpperCase()}${fechaStr.slice(1)} · ${h}:${min}`;
}

function formatFechaCorta(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
}

function getChileTodayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

type Tab = 'proximas' | 'mis';

export default function Comunidad() {
  const { user } = useAuth();
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('proximas');

  // Detalle de evento
  const [detail, setDetail] = useState<CommunityEvent | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);

  // Formulario crear
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<EventForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Confirmar cancelar asistencia
  const [leaveTarget, setLeaveTarget] = useState<CommunityEvent | null>(null);

  const today = getChileTodayISO();

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase.rpc('list_community_events', { _from: today, _days: 120 });
    if (error) {
      toast.error('Error cargando eventos: ' + error.message);
      setEvents([]);
    } else {
      setEvents((data as CommunityEvent[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [user?.id]);

  const openDetail = async (ev: CommunityEvent) => {
    setDetail(ev);
    setLoadingParticipants(true);
    const { data, error } = await supabase.rpc('get_event_participants', { _event_id: ev.id });
    if (!error) setParticipants((data as Participant[]) || []);
    setLoadingParticipants(false);
  };

  const handleJoin = async (ev: CommunityEvent) => {
    const { error } = await supabase
      .from('community_event_participants')
      .insert({ event_id: ev.id, user_id: user!.id });
    if (error) {
      toast.error(error.message.includes('unique') ? 'Ya estás inscrito' : error.message);
      return;
    }
    toast.success('¡Te inscribiste! Te vemos ahí.');
    await load();
    if (detail?.id === ev.id) {
      const updated = events.find(e => e.id === ev.id);
      if (updated) openDetail({ ...updated, i_joined: true, participant_count: updated.participant_count + 1 });
    }
  };

  const handleLeave = async (ev: CommunityEvent) => {
    const { error } = await supabase
      .from('community_event_participants')
      .delete()
      .eq('event_id', ev.id)
      .eq('user_id', user!.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Cancelaste tu asistencia');
    setLeaveTarget(null);
    if (detail?.id === ev.id) setDetail(null);
    load();
  };

  const handleDelete = async (ev: CommunityEvent) => {
    const { error } = await supabase
      .from('community_events')
      .update({ activo: false })
      .eq('id', ev.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Evento eliminado');
    setDetail(null);
    load();
  };

  const handleCreate = async () => {
    if (!form.titulo.trim() || !form.fecha || !form.hora || !form.ubicacion.trim()) {
      toast.error('Completa los campos obligatorios (*)');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('community_events').insert({
      titulo: form.titulo.trim(),
      descripcion: form.descripcion.trim() || null,
      fecha: form.fecha,
      hora: form.hora,
      ubicacion: form.ubicacion.trim(),
      ubicacion_url: form.ubicacion_url.trim() || null,
      created_by: user!.id,
      max_participantes: parseInt(form.max_participantes) || 20,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Salida creada. ¡Ahora invita a tus compañeros!');
    setShowCreate(false);
    setForm(EMPTY_FORM);
    load();
  };

  const f = (k: keyof EventForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const displayed = tab === 'mis'
    ? events.filter(ev => ev.created_by === user?.id || ev.i_joined)
    : events;

  const isFull = (ev: CommunityEvent) => ev.participant_count >= ev.max_participantes;

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Confirm leave dialog */}
      <Dialog open={!!leaveTarget} onOpenChange={open => !open && setLeaveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar asistencia</DialogTitle>
            <DialogDescription>
              ¿Confirmas que no irás a <strong>{leaveTarget?.titulo}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setLeaveTarget(null)}>Volver</Button>
            <Button variant="destructive" onClick={() => leaveTarget && handleLeave(leaveTarget)}>
              Sí, cancelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Event detail dialog */}
      <Dialog open={!!detail} onOpenChange={open => !open && setDetail(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl pr-8">{detail.titulo}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>{formatFechaLarga(detail.fecha, detail.hora)}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{detail.ubicacion}</span>
                  {detail.ubicacion_url && (
                    <a href={detail.ubicacion_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="w-4 h-4 text-primary" />
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Users className="w-4 h-4 shrink-0" />
                  <span>{detail.participant_count}/{detail.max_participantes} inscritos</span>
                </div>
                {detail.descripcion && (
                  <p className="text-foreground pt-1 border-t border-border">{detail.descripcion}</p>
                )}

                {/* Participants */}
                <div className="border-t border-border pt-3">
                  <p className="font-semibold mb-2">Quiénes van</p>
                  {loadingParticipants ? (
                    <div className="flex justify-center py-4">
                      <div className="animate-spin h-5 w-5 rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                  ) : participants.length === 0 ? (
                    <p className="text-muted-foreground text-xs">Sé el primero en inscribirte</p>
                  ) : (
                    <div className="space-y-1">
                      {participants.map((p, i) => (
                        <div key={p.user_id} className="flex items-center gap-2 py-1">
                          <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs flex items-center justify-center font-semibold">
                            {i + 1}
                          </span>
                          <span className={p.user_id === user?.id ? 'font-semibold' : ''}>{p.nombre}</span>
                          {p.user_id === user?.id && (
                            <span className="text-[10px] bg-primary/10 text-primary px-1.5 rounded">Tú</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-row">
                {detail.i_joined ? (
                  <Button variant="outline" className="text-destructive hover:text-destructive w-full sm:w-auto"
                    onClick={() => { setLeaveTarget(detail); setDetail(null); }}>
                    <X className="w-4 h-4 mr-1" /> No voy
                  </Button>
                ) : isFull(detail) ? (
                  <Button disabled className="w-full sm:w-auto">Cupos llenos</Button>
                ) : (
                  <Button variant="gym" className="w-full sm:w-auto" onClick={() => handleJoin(detail)}>
                    Me apunto
                  </Button>
                )}
                {detail.created_by === user?.id && (
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive"
                    onClick={() => handleDelete(detail)}>
                    Eliminar evento
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create event dialog */}
      <Dialog open={showCreate} onOpenChange={open => { setShowCreate(open); if (!open) setForm(EMPTY_FORM); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Crear salida deportiva</DialogTitle>
            <DialogDescription>Organiza una actividad y convoca a tus compañeros.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="titulo">Título *</Label>
              <Input id="titulo" placeholder="Ej: Trote en el cerro San Cristóbal" value={form.titulo} onChange={f('titulo')} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="fecha">Fecha *</Label>
                <Input id="fecha" type="date" min={today} value={form.fecha} onChange={f('fecha')} />
              </div>
              <div>
                <Label htmlFor="hora">Hora *</Label>
                <Input id="hora" type="time" value={form.hora} onChange={f('hora')} />
              </div>
            </div>
            <div>
              <Label htmlFor="ubicacion">Punto de encuentro *</Label>
              <Input id="ubicacion" placeholder="Ej: Entrada principal Parque Bicentenario" value={form.ubicacion} onChange={f('ubicacion')} />
            </div>
            <div>
              <Label htmlFor="ubicacion_url">Link Google Maps (opcional)</Label>
              <Input id="ubicacion_url" placeholder="https://maps.google.com/..." value={form.ubicacion_url} onChange={f('ubicacion_url')} />
            </div>
            <div>
              <Label htmlFor="descripcion">Descripción (opcional)</Label>
              <Textarea id="descripcion" placeholder="¿Qué van a hacer? ¿Qué llevar? ¿Dificultad?" rows={3} value={form.descripcion} onChange={f('descripcion')} />
            </div>
            <div>
              <Label htmlFor="max">Cupos máximos</Label>
              <Input id="max" type="number" min={2} max={100} value={form.max_participantes} onChange={f('max_participantes')} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setShowCreate(false); setForm(EMPTY_FORM); }}>Cancelar</Button>
            <Button variant="gym" onClick={handleCreate} disabled={saving}>
              {saving ? 'Guardando...' : 'Publicar salida'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <Mountain className="w-8 h-8 text-primary" />
          Comunidad
        </h1>
        <Button variant="gym" size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4 mr-1" /> Crear salida
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-muted/50 rounded-lg w-fit">
        {(['proximas', 'mis'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t === 'proximas' ? 'Próximas salidas' : 'Mis salidas'}
          </button>
        ))}
      </div>

      {/* Event list */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin h-8 w-8 rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : displayed.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center gap-4">
          <Mountain className="w-12 h-12 text-muted-foreground/40" />
          <div>
            <p className="font-semibold text-muted-foreground">
              {tab === 'mis' ? 'Aún no tienes salidas' : 'No hay salidas programadas'}
            </p>
            <p className="text-sm text-muted-foreground/70 mt-1">
              {tab === 'mis'
                ? 'Crea una o inscríbete en las próximas'
                : '¡Sé el primero en organizar una!'}
            </p>
          </div>
          <Button variant="gym" size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="w-4 h-4 mr-1" /> Crear salida
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {displayed.map(ev => {
            const full = isFull(ev);
            const ratio = ev.participant_count / ev.max_participantes;
            const borderColor = ev.i_joined
              ? 'border-l-primary'
              : full
              ? 'border-l-destructive'
              : ratio >= 0.75
              ? 'border-l-yellow-500'
              : 'border-l-green-500';

            return (
              <button
                key={ev.id}
                className={`glass-card p-4 flex items-start gap-3 w-full text-left border-l-4 ${borderColor} hover:bg-muted/30 transition-colors`}
                onClick={() => openDetail(ev)}
              >
                {/* Date badge */}
                <div className="flex flex-col items-center bg-primary/10 text-primary rounded-lg px-2.5 py-2 min-w-[46px] shrink-0">
                  <span className="text-[10px] font-medium uppercase leading-none">
                    {new Date(ev.fecha + 'T12:00:00').toLocaleDateString('es-CL', { month: 'short' })}
                  </span>
                  <span className="text-xl font-bold leading-tight">
                    {ev.fecha.split('-')[2]}
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{ev.titulo}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 shrink-0" />
                    {ev.hora.slice(0, 5)} h
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {ev.ubicacion}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${full ? 'bg-destructive/15 text-destructive' : 'bg-primary/10 text-primary'}`}>
                      <Users className="w-3 h-3 inline mr-1" />{ev.participant_count}/{ev.max_participantes}
                    </span>
                    {ev.i_joined && (
                      <span className="text-[10px] bg-green-500/15 text-green-600 px-2 py-0.5 rounded font-medium">
                        Inscrito
                      </span>
                    )}
                    {ev.created_by === user?.id && (
                      <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded font-medium">
                        Organizador
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground/60 ml-auto">{ev.creator_nombre}</span>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
