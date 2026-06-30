import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, ChevronLeft, ChevronRight, Dumbbell, Info, Layers } from 'lucide-react';
import { cn, toLocalDateString, getMonday } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { getCurrentPhase, getCurrentMacroNumber, getPhaseByName, type MacroPhase } from '@/lib/macrocycleUtils';
import { useGroupBlockNames } from '@/hooks/useGroupBlockNames';

interface Exercise {
  id: string;
  nombre: string;
  orden: number;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string | null;
  notas: string | null;
  bloque: number;
}

interface DayPlan {
  id: string;
  dia: number;
  notas: string | null;
  exercises: Exercise[];
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export default function Planificacion() {
  const { user } = useAuth();
  const [weekPlans, setWeekPlans] = useState<DayPlan[]>([]);
  const [selectedDay, setSelectedDay] = useState(1);
  const [groupName, setGroupName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [currentPhase, setCurrentPhase] = useState<MacroPhase | null>(null);
  const [macroNumber, setMacroNumber] = useState(1);
  const [phaseNotConfigured, setPhaseNotConfigured] = useState(false);


  const weekMonday = getMonday(new Date(), weekOffset);
  const weekStart = toLocalDateString(weekMonday);

  const [groupId, setGroupId] = useState<string | null>(null);
  const { getName: getBlockName } = useGroupBlockNames(groupId);

  const fetchPlans = async (gId: string) => {
    const { data: plans } = await supabase
      .from('weekly_plans')
      .select(`
        id, dia, notas,
        exercises(id, nombre, orden, series_objetivo, reps_objetivo, cargas_referencia, notas, bloque)
      `)
      .eq('group_id', gId)
      .eq('semana', weekStart)
      .order('dia');

    if (plans) {
      const typedPlans = plans.map((plan) => ({
        ...plan,
        exercises: (plan.exercises as Exercise[]).sort((a, b) => a.orden - b.orden),
      }));
      setWeekPlans(typedPlans);
    } else {
      setWeekPlans([]);
    }
  };

  useEffect(() => {
    if (!user) return;

    const fetchPlanificacion = async () => {
      const { data: membership } = await supabase
        .from('group_members')
        .select('group_id, groups(id, nombre)')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle();

      if (!membership?.groups) {
        setLoading(false);
        return;
      }

      const group = membership.groups as unknown as { id: string; nombre: string };
      setGroupName(group.nombre);
      setGroupId(group.id);

      await fetchPlans(group.id);

      // Fetch training config for macro cycle phase
      const { data: config } = await supabase
        .from('group_training_config')
        .select('program_start_date, current_phase_override')
        .eq('group_id', group.id)
        .maybeSingle();

      if (config && config.program_start_date) {
        setPhaseNotConfigured(false);
        if (config.current_phase_override) {
          const override = getPhaseByName(config.current_phase_override);
          if (override) setCurrentPhase(override);
          else setCurrentPhase(getCurrentPhase(config.program_start_date, weekMonday));
        } else {
          setCurrentPhase(getCurrentPhase(config.program_start_date, weekMonday));
        }
        setMacroNumber(getCurrentMacroNumber(config.program_start_date, weekMonday));
      } else {
        setCurrentPhase(null);
        setPhaseNotConfigured(true);
      }


      if (weekOffset === 0) {
        const dayOfWeek = new Date().getDay();
        if (dayOfWeek >= 1 && dayOfWeek <= 6) {
          setSelectedDay(dayOfWeek);
        }
      }

      setLoading(false);
    };

    fetchPlanificacion();
  }, [user, weekStart]);

  // Realtime subscription: refresh plans when coach modifies exercises
  useEffect(() => {
    if (!groupId) return;

    const channel = supabase
      .channel(`plans-${groupId}-${weekStart}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'exercises' },
        () => {
          fetchPlans(groupId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'weekly_plans', filter: `group_id=eq.${groupId}` },
        () => {
          fetchPlans(groupId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, weekStart]);

  const currentPlan = weekPlans.find((p) => p.dia === selectedDay);

  const groupedByBlock = () => {
    if (!currentPlan) return [];
    const blocks = new Map<number, Exercise[]>();
    for (const ex of currentPlan.exercises) {
      if (!blocks.has(ex.bloque)) blocks.set(ex.bloque, []);
      blocks.get(ex.bloque)!.push(ex);
    }
    return Array.from(blocks.entries()).sort((a, b) => a[0] - b[0]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const blocks = groupedByBlock();

  return (
    <div className="space-y-6 animate-fade-in w-full min-w-0 max-w-full overflow-x-hidden">
      <div className="min-w-0">
        <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-3 break-words">
          <Calendar className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
          <span className="min-w-0">Planificación Semanal</span>
        </h1>
        {groupName && (
          <p className="text-muted-foreground mt-1 break-words">Grupo: {groupName}</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" onClick={() => setWeekOffset(o => o - 1)} className="shrink-0">
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <div className="text-center min-w-0">
          <p className="font-semibold text-sm sm:text-base break-words">Semana del {weekMonday.toLocaleDateString('es-CL')}</p>
          {weekOffset !== 0 && (
            <button onClick={() => setWeekOffset(0)} className="text-xs text-primary underline">
              Volver a esta semana
            </button>
          )}
        </div>
        <Button variant="outline" size="icon" onClick={() => setWeekOffset(o => o + 1)} className="shrink-0">
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      {/* Phase suggestion badge */}
      {currentPhase && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border-2 border-primary/20 bg-primary/5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span className={cn('font-semibold text-sm break-words', currentPhase.color)}>
              Macro {macroNumber} — {currentPhase.name}
            </span>
            <span className="text-xs text-muted-foreground hidden sm:inline break-words">
              {currentPhase.description}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm font-mono font-semibold text-primary">{currentPhase.repRange}</span>
            <span className="text-xs text-muted-foreground">sugerido</span>
          </div>
        </div>
      )}

      {phaseNotConfigured && !currentPhase && (
        <div className="flex items-center gap-2 p-3 rounded-xl border border-dashed border-muted-foreground/30 bg-muted/30 text-sm text-muted-foreground">
          <Info className="w-4 h-4 shrink-0" />
          <span>Fase no configurada — contactá a tu coach</span>
        </div>
      )}


      <div className="flex flex-wrap gap-2">
        {DAYS.map((day, index) => (
          <button
            key={day}
            onClick={() => setSelectedDay(index + 1)}
            className={cn('day-tab', selectedDay === index + 1 ? 'active' : '')}
          >
            {day}
          </button>
        ))}
      </div>

      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-xl font-semibold">{DAYS[selectedDay - 1]}</h2>
          {currentPlan?.notas && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Info className="w-4 h-4" />
              {currentPlan.notas}
            </div>
          )}
        </div>

        {blocks.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <Dumbbell className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No hay ejercicios programados para este día</p>
          </div>
        ) : (
          <div className="space-y-6">
            {blocks.map(([bloqueNum, exercises]) => (
              <div key={bloqueNum} className="border-2 border-primary/20 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                   <Layers className="w-4 h-4 text-primary" />
                   <span className="text-sm font-semibold text-primary">
                     {exercises[0]?.notas?.startsWith('Estación') ? `Estación ${bloqueNum}` : getBlockName(bloqueNum)}
                   </span>
                </div>
                <div className="space-y-3">
                  {exercises.map((exercise, index) => (
                    <div
                      key={exercise.id}
                      className="exercise-card animate-slide-up"
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
                          <div className="w-10 h-10 shrink-0 rounded-lg bg-primary/10 flex items-center justify-center font-bold text-primary">
                            {exercise.orden}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-semibold text-base sm:text-lg break-words">{exercise.nombre}</h3>
                            <p className="text-muted-foreground text-sm break-words">
                              {exercise.series_objetivo} series × {exercise.reps_objetivo} reps
                              {exercise.cargas_referencia && ` @ ${exercise.cargas_referencia}`}
                            </p>
                          </div>
                        </div>
                        <Dumbbell className="w-5 h-5 text-muted-foreground shrink-0" />
                      </div>
                      {exercise.notas && (
                        <p className="mt-3 text-sm text-muted-foreground sm:pl-14 break-words">
                          💡 {exercise.notas}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
