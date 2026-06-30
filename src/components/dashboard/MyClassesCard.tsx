import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, Clock, Users, ArrowRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  DAYS_ES_SHORT,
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

export function MyClassesCard() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<AvailableClass[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase.rpc('list_available_classes', {
      _from: today,
      _days: 14,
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
  }, [user?.id]);

  const weeklyUsed = classes[0]?.weekly_used ?? 0;
  const weeklyLimit = classes[0]?.weekly_limit ?? 3;

  const misReservas = useMemo(
    () =>
      classes
        .filter((s) => s.my_booking_id && s.my_booking_estado === 'reservada' && !s.already_started)
        .slice(0, 5),
    [classes]
  );

  const disponibles = useMemo(
    () =>
      classes
        .filter(
          (s) =>
            !s.already_started &&
            !s.my_booking_id &&
            s.my_waitlist_position == null
        )
        .slice(0, 8),
    [classes]
  );

  const handleBook = async (id: string) => {
    const { data, error } = await supabase.rpc('book_class', { _session_id: id });
    if (error) return toast.error(error.message);
    const r = data as any;
    if (r?.status === 'booked') toast.success('Reserva confirmada');
    else if (r?.status === 'waitlist') toast.info(`En lista de espera (posición ${r.position})`);
    load();
  };

  const handleCancel = async (s: AvailableClass) => {
    const late = s.hours_until < 1;
    if (
      !confirm(
        late
          ? 'Faltan menos de 1 hora. Cancelar contará como clase usada. ¿Confirmas?'
          : '¿Cancelar reserva?'
      )
    )
      return;
    const { data, error } = await supabase.rpc('cancel_booking', { _booking_id: s.my_booking_id! });
    if (error) return toast.error(error.message);
    if ((data as any)?.promoted_booking) {
      supabase.functions.invoke('notify-waitlist-promoted', { body: { session_id: s.id } }).catch(() => {});
    }
    toast.success(late ? 'Cancelada (cuenta como usada)' : 'Reserva cancelada');
    load();
  };

  const dayLabel = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay();
    const idx = dow === 0 ? 6 : dow - 1;
    return `${DAYS_ES_SHORT[idx]} ${formatFechaCorta(iso)}`;
  };

  return (
    <div className="glass-card p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-semibold flex items-center gap-2">
            <Calendar className="w-5 h-5 text-primary shrink-0" /> Mis clases
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Semana: <span className="font-semibold text-foreground">{weeklyUsed}/{weeklyLimit}</span> usadas
          </p>
        </div>
        <Link to="/clases" className="shrink-0">
          <Button variant="outline" size="sm" className="h-8 px-2 text-xs">
            Ver todas <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="flex justify-center py-6">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
        </div>
      ) : (
        <>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">Próximas reservas</p>
            {misReservas.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center border border-dashed border-border rounded-lg">
                No tienes reservas activas
              </p>
            ) : (
              <div className="space-y-2">
                {misReservas.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border bg-secondary/30"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate text-sm">{s.nombre}</p>
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" /> <span className="truncate">{dayLabel(s.fecha)} · {formatHora(s.hora_inicio)}</span>
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" className="h-8 px-2 shrink-0" onClick={() => handleCancel(s)}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
              Próximas clases
            </p>
            {disponibles.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center border border-dashed border-border rounded-lg">
                No hay clases próximas
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {disponibles.map((s) => {
                  const planLleno = s.weekly_used >= s.weekly_limit;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border bg-card"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate text-sm">{s.nombre}</p>
                        <p className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                          <span className="flex items-center gap-1 truncate">
                            <Clock className="w-3 h-3 shrink-0" /> {dayLabel(s.fecha)} {formatHora(s.hora_inicio)}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Users className="w-3 h-3" /> {s.ocupados}/{s.cupo}
                          </span>
                        </p>
                      </div>
                      {!s.within_booking_window ? (
                        <span className="text-[10px] text-muted-foreground shrink-0 text-right leading-tight">
                          Abre<br/>24h antes
                        </span>
                      ) : planLleno && !s.is_full ? (
                        <span className="text-[10px] text-destructive shrink-0">Sin cupo</span>
                      ) : (
                        <Button
                          variant={s.is_full ? 'outline' : 'gym'}
                          size="sm"
                          className="h-8 px-2.5 text-xs shrink-0"
                          onClick={() => handleBook(s.id)}
                          disabled={planLleno && !s.is_full}
                        >
                          {s.is_full ? 'Espera' : 'Reservar'}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
