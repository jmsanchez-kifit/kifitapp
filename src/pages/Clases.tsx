import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, Clock, Users, ChevronLeft, ChevronRight, AlertTriangle, X, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  DAYS_ES_SHORT,
  addDaysISO,
  formatFechaCorta,
  formatHora,
  getChileMondayISO,
} from '@/lib/classBookingUtils';

interface AvailableClass {
  id: string;
  group_id: string;
  group_nombre: string;
  nombre: string;
  fecha: string;
  hora_inicio: string;
  duracion_min: number;
  cupo: number;
  coach_id: string | null;
  coach_nombre: string | null;
  estado: string;
  ocupados: number;
  waitlist_count: number;
  my_booking_id: string | null;
  my_booking_estado: string | null;
  my_waitlist_position: number | null;
  is_full: boolean;
  hours_until: number;
  within_booking_window: boolean;
  already_started: boolean;
  weekly_used: number;
  weekly_limit: number;
}

function getChileTodayISO(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric', month: '2-digit', day: '2-digit',
  });
  return fmt.format(new Date());
}

export default function Clases() {
  const { user } = useAuth();
  const [monday, setMonday] = useState<string>(getChileMondayISO());
  const [classes, setClasses] = useState<AvailableClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<AvailableClass | null>(null);
  const today = getChileTodayISO();
  const dayRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i)),
    [monday]
  );

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase.rpc('list_available_classes', {
      _from: monday,
      _days: 7,
    });
    if (error) {
      toast.error(error.message);
      setClasses([]);
    } else {
      setClasses((data as any[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monday, user?.id]);

  const weeklyUsed = classes[0]?.weekly_used ?? 0;
  const weeklyLimit = classes[0]?.weekly_limit ?? 3;

  const myUpcomingBookings = useMemo(
    () =>
      classes
        .filter(
          (s) =>
            s.my_booking_id &&
            s.my_booking_estado === 'reservada' &&
            !s.already_started
        )
        .sort(
          (a, b) =>
            a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio)
        ),
    [classes]
  );

  const notifyWaitlistPromotion = async (sessionId: string, promotedUserId: string) => {
    try {
      await supabase.functions.invoke('notify-waitlist', {
        body: { session_id: sessionId, promoted_user_id: promotedUserId },
      });
    } catch {
      // silent — notification is best-effort
    }
  };

  const handleBook = async (sessionId: string) => {
    const { data, error } = await supabase.rpc('book_class', { _session_id: sessionId });
    if (error) {
      toast.error(error.message);
      return;
    }
    const res = data as any;
    if (res?.status === 'booked') toast.success('Reserva confirmada');
    else if (res?.status === 'waitlist') toast.info(`Estás en lista de espera (posición ${res.position})`);
    load();
  };

  const handleCancel = (s: AvailableClass) => {
    setCancelTarget(s);
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    const s = cancelTarget;
    const late = s.hours_until < 1;
    setCancelTarget(null);
    const { data, error } = await supabase.rpc('cancel_booking', { _booking_id: s.my_booking_id! });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(late ? 'Cancelada (cuenta como usada)' : 'Reserva cancelada');
    const res = data as any;
    if (res?.promoted_user_id && res?.session_id) {
      notifyWaitlistPromotion(res.session_id, res.promoted_user_id);
    }
    load();
  };

  const handleLeaveWaitlist = async (sessionId: string) => {
    const { error } = await supabase.rpc('leave_waitlist', { _session_id: sessionId });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Saliste de la lista de espera');
    load();
  };

  // Auto-scroll a "hoy" cuando carga la semana actual
  useEffect(() => {
    if (!loading && dayRefs.current[today]) {
      dayRefs.current[today]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [loading, today]);

  const scrollToDay = (day: string) => {
    dayRefs.current[day]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Color del borde según ocupación
  const sessionBorderColor = (s: AvailableClass) => {
    if (s.my_booking_id && s.my_booking_estado === 'reservada') return 'border-l-4 border-l-primary';
    if (s.my_waitlist_position != null) return 'border-l-4 border-l-yellow-500';
    if (s.is_full) return 'border-l-4 border-l-destructive';
    const ratio = s.ocupados / s.cupo;
    if (ratio >= 0.75) return 'border-l-4 border-l-yellow-500';
    return 'border-l-4 border-l-green-500';
  };

  const sessionsByDay = useMemo(() => {
    const map: Record<string, AvailableClass[]> = {};
    classes.forEach((s) => {
      map[s.fecha] = map[s.fecha] || [];
      map[s.fecha].push(s);
    });
    return map;
  }, [classes]);

  const renderSession = (s: AvailableClass) => {
    const planLleno = s.weekly_used >= s.weekly_limit && !s.my_booking_id && s.my_waitlist_position == null;

    return (
      <div key={s.id} className={`glass-card p-4 flex flex-col gap-2 ${sessionBorderColor(s)}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{s.nombre}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
              <Clock className="w-3 h-3 shrink-0" /> {formatHora(s.hora_inicio)} · {s.duracion_min} min
            </p>
            {s.coach_nombre && (
              <p className="text-xs text-muted-foreground mt-0.5">{s.coach_nombre}</p>
            )}
          </div>
          <div className="text-right shrink-0">
            <span
              className={`text-xs font-medium px-2 py-1 rounded ${
                s.is_full ? 'bg-destructive/15 text-destructive' : 'bg-primary/10 text-primary'
              }`}
            >
              <Users className="w-3 h-3 inline mr-1" />
              {s.ocupados}/{s.cupo}
            </span>
            {s.waitlist_count > 0 && (
              <p className="text-[10px] text-muted-foreground mt-1">{s.waitlist_count} en espera</p>
            )}
          </div>
        </div>

        {s.my_booking_id ? (
          <Button variant="outline" size="sm" onClick={() => handleCancel(s)} className="text-destructive hover:text-destructive">
            <X className="w-4 h-4 mr-1" /> Cancelar reserva
            {s.hours_until > 0 && s.hours_until < 1 && (
              <span className="ml-1 text-[10px]">(cuenta como usada)</span>
            )}
          </Button>
        ) : s.my_waitlist_position != null ? (
          <div className="flex items-center justify-between gap-2 bg-muted/50 rounded-md px-3 py-2">
            <span className="text-xs text-muted-foreground">
              En lista de espera · posición <strong>{s.my_waitlist_position}</strong>
            </span>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => handleLeaveWaitlist(s.id)}>
              Salir
            </Button>
          </div>
        ) : s.already_started ? (
          <span className="text-xs text-muted-foreground">Ya comenzó</span>
        ) : !s.within_booking_window ? (
          <span className="text-xs text-muted-foreground">
            Reservas abren 24 h antes
          </span>
        ) : planLleno ? (
          <span className="text-xs text-destructive flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Sin cupo semanal ({s.weekly_used}/{s.weekly_limit})
          </span>
        ) : s.is_full ? (
          <Button variant="outline" size="sm" onClick={() => handleBook(s.id)}>
            Unirme a lista de espera
          </Button>
        ) : (
          <Button variant="gym" size="sm" onClick={() => handleBook(s.id)}>
            Reservar
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Diálogo de confirmación de cancelación */}
      <Dialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar reserva</DialogTitle>
            <DialogDescription>
              {cancelTarget && cancelTarget.hours_until < 1
                ? 'Faltan menos de 1 hora para esta clase. Si cancelas ahora, igual contará como usada en tu plan semanal esta semana.'
                : `¿Confirmas que quieres cancelar tu reserva en "${cancelTarget?.nombre}"?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Volver
            </Button>
            <Button variant="destructive" onClick={confirmCancel}>
              Sí, cancelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="font-display text-3xl font-bold flex items-center gap-3">
            <Calendar className="w-8 h-8 text-primary" />
            Reservar clases
          </h1>
          {/* Barra de progreso cupo semanal */}
          <div className="mt-2 flex items-center gap-3 max-w-xs">
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              Esta semana
            </span>
            <Progress
              value={(weeklyUsed / weeklyLimit) * 100}
              className={`h-2 flex-1 ${weeklyUsed >= weeklyLimit ? '[&>div]:bg-destructive' : ''}`}
            />
            <span className={`text-xs font-semibold whitespace-nowrap ${weeklyUsed >= weeklyLimit ? 'text-destructive' : 'text-foreground'}`}>
              {weeklyUsed}/{weeklyLimit}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => setMonday(addDaysISO(monday, -7))}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMonday(getChileMondayISO())}>
            Hoy
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setMonday(addDaysISO(monday, 7))}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Tira de días */}
      <div className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1">
        {weekDays.map((day, idx) => {
          const hasClasses = (sessionsByDay[day] || []).length > 0;
          const isToday = day === today;
          return (
            <button
              key={day}
              onClick={() => scrollToDay(day)}
              className={`flex flex-col items-center px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex-shrink-0 ${
                isToday
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <span>{DAYS_ES_SHORT[idx]}</span>
              <span className={`text-[10px] mt-0.5 ${isToday ? 'text-primary-foreground/80' : ''}`}>
                {formatFechaCorta(day).split(' ')[0]}
              </span>
              {hasClasses && (
                <span className={`w-1 h-1 rounded-full mt-1 ${isToday ? 'bg-primary-foreground/60' : 'bg-primary'}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* Mis próximas reservas */}
      {myUpcomingBookings.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            Mis próximas reservas
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
            {myUpcomingBookings.map((s) => (
              <div
                key={s.id}
                className="glass-card p-3 flex-shrink-0 min-w-[160px] border-l-4 border-l-primary"
              >
                <p className="font-semibold text-sm truncate">{s.nombre}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatFechaCorta(s.fecha)} · {formatHora(s.hora_inicio)}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full mt-2 h-7 text-xs text-destructive hover:text-destructive"
                  onClick={() => handleCancel(s)}
                >
                  <X className="w-3 h-3 mr-1" /> Cancelar
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1">
          {weekDays.map((day, idx) => {
            const items = sessionsByDay[day] || [];
            const isToday = day === today;
            return (
              <div key={day} className="space-y-3 min-w-[220px] flex-shrink-0" ref={(el) => { dayRefs.current[day] = el; }}>
                <div className="flex items-baseline gap-2">
                  <h2 className={`font-semibold ${isToday ? 'text-primary' : ''}`}>
                    {DAYS_ES_SHORT[idx]}
                    {isToday && (
                      <span className="ml-1 text-[10px] bg-primary text-primary-foreground rounded px-1 py-0.5 align-middle">
                        Hoy
                      </span>
                    )}
                  </h2>
                  <span className="text-xs text-muted-foreground">{formatFechaCorta(day)}</span>
                </div>
                {items.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
                    Sin clases
                  </p>
                ) : (
                  items.map(renderSession)
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
