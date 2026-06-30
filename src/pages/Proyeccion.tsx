import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Maximize, Minimize, Dumbbell, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn, toLocalDateString } from '@/lib/utils';
import { useGroupBlockNames } from '@/hooks/useGroupBlockNames';

interface Group {
  id: string;
  nombre: string;
}

interface Exercise {
  id: string;
  nombre: string;
  orden: number;
  bloque: number;
  notas: string | null;
}

interface DayPlan {
  id: string;
  dia: number;
  exercises: Exercise[];
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export default function Proyeccion() {
  const { user, role } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [weekPlans, setWeekPlans] = useState<DayPlan[]>([]);
  const [selectedDay, setSelectedDay] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);

  const getMonday = useCallback((offset: number) => {
    const monday = new Date();
    monday.setDate(monday.getDate() - monday.getDay() + 1 + offset * 7);
    return monday;
  }, []);

  const weekLabel = (() => {
    const m = getMonday(weekOffset);
    return m.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  })();

  useEffect(() => {
    if (!user) return;
    const fetchGroups = async () => {
      const { data } = await supabase.from('groups').select('id, nombre').order('nombre');
      if (data && data.length > 0) {
        setGroups(data);
        setSelectedGroup(data[0].id);
      }
      setLoading(false);
    };
    fetchGroups();
  }, [user, role]);

  useEffect(() => {
    if (!selectedGroup) return;
    const fetchPlans = async () => {
      const monday = getMonday(weekOffset);
      const weekStart = toLocalDateString(monday);
      const { data: plans } = await supabase
        .from('weekly_plans')
        .select('id, dia, exercises(id, nombre, orden, bloque, notas)')
        .eq('group_id', selectedGroup)
        .eq('semana', weekStart);

      if (plans) {
        setWeekPlans(
          plans.map((p) => ({
            ...p,
            exercises: (p.exercises as Exercise[]).sort((a, b) => a.orden - b.orden),
          }))
        );
      } else {
        setWeekPlans([]);
      }
    };
    fetchPlans();
  }, [selectedGroup, weekOffset, getMonday]);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const currentPlan = weekPlans.find((p) => p.dia === selectedDay);
  const { getName: getBlockName } = useGroupBlockNames(selectedGroup);

  // Group exercises by their actual bloque field from the DB
  const allExercises = currentPlan?.exercises ?? [];
  const grouped: Record<number, Exercise[]> = {};
  for (const ex of allExercises) {
    const b = ex.bloque || 1;
    if (!grouped[b]) grouped[b] = [];
    grouped[b].push(ex);
  }
  const sortedBlocks: Array<[number, Exercise[]]> = Object.entries(grouped)
    .map(([k, v]) => [Number(k), v.sort((a, b) => a.orden - b.orden)] as [number, Exercise[]])
    .sort(([a], [b]) => a - b);

  const groupName = groups.find((g) => g.id === selectedGroup)?.nombre || '';
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] lg:h-[calc(100vh-2rem)]">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          <Dumbbell className="w-7 h-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">KIFIT</h1>
          <span className="text-muted-foreground text-lg">— {DAYS[selectedDay - 1]}</span>
          {groupName && (
            <span className="text-muted-foreground text-lg hidden sm:inline">
              · {groupName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Select value={selectedGroup} onValueChange={setSelectedGroup}>
            <SelectTrigger className="w-44 bg-card border-border">
              <SelectValue placeholder="Grupo" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>{g.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={toggleFullscreen} title="Pantalla completa">
            {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
          </Button>
        </div>
      </div>

      {/* Week navigation */}
      <div className="flex items-center justify-center gap-3 mb-3">
        <Button variant="ghost" size="icon" onClick={() => setWeekOffset((o) => o - 1)}>
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <span className="text-sm text-muted-foreground font-medium">Semana del {weekLabel}</span>
        <Button variant="ghost" size="icon" onClick={() => setWeekOffset((o) => o + 1)}>
          <ChevronRight className="w-5 h-5" />
        </Button>
      </div>

      {/* Day tabs */}
      <div className="flex gap-2 mb-4 flex-wrap justify-center">
        {DAYS.map((day, i) => (
          <button
            key={day}
            onClick={() => setSelectedDay(i + 1)}
            className={cn(
              'px-5 py-2.5 rounded-lg text-base font-semibold transition-all duration-200',
              selectedDay === i + 1
                ? 'bg-primary text-primary-foreground shadow-glow'
                : 'bg-secondary text-secondary-foreground hover:bg-accent'
            )}
          >
            {day}
          </button>
        ))}
      </div>

      {/* Blocks as horizontal rows, exercises as columns inside each */}
      <div className="flex-1 min-h-0 overflow-auto">
        {sortedBlocks.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-muted-foreground text-xl">No hay ejercicios para este día</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {sortedBlocks.map(([bloqueNum, exercises]) => (
              <div
                key={bloqueNum}
                className="bg-card rounded-xl border border-border p-5"
              >
                <h2 className="text-lg font-bold text-primary mb-3 tracking-wide uppercase">
                   {exercises[0]?.notas?.startsWith('Estación') ? `Estación ${bloqueNum}` : getBlockName(bloqueNum)}
                 </h2>
                <div
                  className="grid gap-3"
                  style={{ gridTemplateColumns: `repeat(${Math.min(exercises.length, 4)}, 1fr)` }}
                >
                  {exercises.map((ex, idx) => (
                    <div
                      key={ex.id}
                      className="bg-secondary/50 rounded-lg p-4 text-center"
                    >
                      <span className="text-primary font-bold text-lg">{idx + 1}.</span>
                      <p className="text-foreground text-base font-semibold leading-snug mt-1">
                        {ex.nombre}
                      </p>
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
