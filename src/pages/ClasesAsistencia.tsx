import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { CalendarCheck, Users, Clock, Check, X, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { DAYS_ES_SHORT, formatFechaCorta, formatHora, addDaysISO, getChileMondayISO } from '@/lib/classBookingUtils';

interface CoachSession {
  id: string;
  group_id: string;
  group_nombre: string;
  nombre: string;
  fecha: string;
  hora_inicio: string;
  duracion_min: number;
  cupo: number;
  estado: string;
  reservados: number;
  asistieron: number;
  no_show: number;
}

interface Booking {
  booking_id: string;
  user_id: string;
  nombre: string;
  email: string;
  estado: 'reservada' | 'asistida' | 'no_show' | 'cancelada' | 'cancelada_tardia';
  created_at: string;
}

const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const idx = dow === 0 ? 6 : dow - 1;
  return `${DAYS_ES_SHORT[idx]} ${formatFechaCorta(iso)}`;
};

export default function ClasesAsistencia() {
  const { user } = useAuth();
  const [from, setFrom] = useState(() => addDaysISO(getChileMondayISO(), -7));
  const [sessions, setSessions] = useState<CoachSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [openSession, setOpenSession] = useState<CoachSession | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('list_coach_sessions', { _from: from, _days: 21 });
    if (error) {
      toast.error(error.message);
      setSessions([]);
    } else {
      setSessions((data as any[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (user) loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, from]);

  const loadBookings = async (sessionId: string) => {
    setLoadingBookings(true);
    const { data, error } = await supabase.rpc('list_session_bookings', { _session_id: sessionId });
    if (error) {
      toast.error(error.message);
      setBookings([]);
    } else {
      setBookings((data as any[]) || []);
    }
    setLoadingBookings(false);
  };

  const openAttendance = async (s: CoachSession) => {
    setOpenSession(s);
    await loadBookings(s.id);
  };

  const mark = async (booking_id: string, estado: 'asistida' | 'no_show' | 'reservada') => {
    const { error } = await supabase.rpc('mark_attendance', { _booking_id: booking_id, _estado: estado });
    if (error) return toast.error(error.message);
    if (openSession) await loadBookings(openSession.id);
    loadSessions();
  };

  // Agrupar por fecha
  const byDate: Record<string, CoachSession[]> = {};
  sessions.forEach((s) => {
    byDate[s.fecha] = byDate[s.fecha] || [];
    byDate[s.fecha].push(s);
  });
  const fechas = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-3">
            <CalendarCheck className="w-8 h-8 text-primary" />
            Asistencia a clases
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Marca quién asistió a cada clase
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => setFrom(addDaysISO(from, -7))}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setFrom(addDaysISO(getChileMondayISO(), -7))}>
            Esta semana
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setFrom(addDaysISO(from, 7))}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      ) : fechas.length === 0 ? (
        <div className="glass-card p-8 text-center text-muted-foreground">
          No hay clases en este rango
        </div>
      ) : (
        <div className="space-y-6">
          {fechas.map((fecha) => (
            <div key={fecha} className="space-y-2">
              <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">
                {dayLabel(fecha)}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {byDate[fecha].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => openAttendance(s)}
                    className="glass-card p-4 text-left hover:border-primary transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{s.nombre}</p>
                        <p className="text-xs text-muted-foreground truncate">{s.group_nombre}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" /> {formatHora(s.hora_inicio)} · {s.duracion_min}min
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-medium px-2 py-1 rounded bg-primary/10 text-primary inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> {s.reservados}/{s.cupo}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-3 text-xs">
                      <span className="text-emerald-500">✓ {s.asistieron}</span>
                      <span className="text-destructive">✗ {s.no_show}</span>
                      <span className="text-muted-foreground ml-auto">Pasar lista →</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!openSession} onOpenChange={(o) => !o && setOpenSession(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {openSession?.nombre} · {openSession && dayLabel(openSession.fecha)} {openSession && formatHora(openSession.hora_inicio)}
            </DialogTitle>
          </DialogHeader>

          {loadingBookings ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
            </div>
          ) : bookings.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Sin inscritos</p>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto">
              {bookings.map((b) => {
                const isPresent = b.estado === 'asistida';
                const isAbsent = b.estado === 'no_show';
                const isLate = b.estado === 'cancelada_tardia';
                return (
                  <div key={b.booking_id} className="flex items-center gap-2 p-2 rounded-lg border border-border">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate">{b.nombre}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {isLate ? 'Canceló tarde (cuenta como usada)' : b.estado}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={isPresent ? 'gym' : 'outline'}
                      className="h-8 px-2"
                      onClick={() => mark(b.booking_id, 'asistida')}
                      title="Asistió"
                    >
                      <Check className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant={isAbsent ? 'destructive' : 'outline'}
                      className="h-8 px-2"
                      onClick={() => mark(b.booking_id, 'no_show')}
                      title="No vino"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                    {(isPresent || isAbsent) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2"
                        onClick={() => mark(b.booking_id, 'reservada')}
                        title="Limpiar"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
