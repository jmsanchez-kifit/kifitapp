import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from 'react-router-dom';
import {
  TrendingUp, TrendingDown, Minus, Filter, Calendar,
  ChevronLeft, ChevronRight, Target, ChevronDown, ChevronUp,
  Trophy, Flame, Scale, Activity,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { startOfWeek, parseISO, format, subWeeks, addDays } from 'date-fns';
import { cn, toLocalDateString } from '@/lib/utils';
import { computeGoalProgressDetailed, diasRestantes, epley1RM, STATUS_LABEL, type StudentGoal } from '@/lib/goalProgress';

interface ExerciseLog {
  id: string;
  fecha: string;
  serie_numero: number;
  peso_real: number | null;
  reps_reales: number | null;
  exercise_name: string;
  exercise_id: string;
}

interface ExerciseOption {
  id: string;
  nombre: string;
}

interface ChartData {
  fecha: string;
  peso: number;
  volumen: number;
}

interface InBodyRecord {
  fecha: string;
  peso_corporal: number | null;
  masa_muscular: number | null;
  porcentaje_grasa: number | null;
}

interface PRRecord {
  exercise_id: string;
  exercise_name: string;
  peso: number;
  reps: number | null;
  fecha: string;
  isRecent: boolean;
}

function detectPRs(logs: ExerciseLog[]): PRRecord[] {
  const byExercise = new Map<string, ExerciseLog[]>();
  for (const log of logs) {
    if (!log.peso_real) continue;
    if (!byExercise.has(log.exercise_id)) byExercise.set(log.exercise_id, []);
    byExercise.get(log.exercise_id)!.push(log);
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyStr = format(thirtyDaysAgo, 'yyyy-MM-dd');

  const prs: PRRecord[] = [];
  for (const [, exLogs] of byExercise) {
    const sorted = [...exLogs].sort((a, b) => a.fecha.localeCompare(b.fecha));
    let max = 0;
    let maxDate = '';
    let maxReps: number | null = null;
    for (const log of sorted) {
      if ((log.peso_real ?? 0) > max) {
        max = log.peso_real!;
        maxDate = log.fecha;
        maxReps = log.reps_reales;
      }
    }
    if (max > 0) {
      prs.push({
        exercise_id: exLogs[0].exercise_id,
        exercise_name: exLogs[0].exercise_name,
        peso: max,
        reps: maxReps,
        fecha: maxDate,
        isRecent: maxDate >= thirtyStr,
      });
    }
  }

  return prs.sort((a, b) => {
    if (a.isRecent !== b.isRecent) return a.isRecent ? -1 : 1;
    return b.fecha.localeCompare(a.fecha);
  });
}

function calcStreak(trainingDates: string[], planFreq: number): number {
  if (!trainingDates.length) return 0;
  const dateSet = new Set(trainingDates);
  const today = new Date();
  let streak = 0;

  for (let offset = 0; offset < 52; offset++) {
    const weekStart = startOfWeek(subWeeks(today, offset), { weekStartsOn: 1 });
    let count = 0;
    for (let d = 0; d < 7; d++) {
      const day = addDays(weekStart, d);
      if (day > today) continue;
      if (dateSet.has(format(day, 'yyyy-MM-dd'))) count++;
    }
    const required = offset === 0 ? 1 : planFreq;
    if (count >= required) streak++;
    else break;
  }
  return streak;
}

export default function Progreso() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<ExerciseLog[]>([]);
  const [exercises, setExercises] = useState<ExerciseOption[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<string>('');
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWeights, setShowWeights] = useState(false);
  const [rpeByDate, setRpeByDate] = useState<Record<string, number>>({});

  const [goals, setGoals] = useState<StudentGoal[]>([]);
  const [inbodyHistory, setInbodyHistory] = useState<InBodyRecord[]>([]);
  const [planFreq, setPlanFreq] = useState<number>(3);

  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      const [
        { data: logsData },
        { data: gs },
        { data: inbData },
        { data: plan },
        { data: sessions },
      ] = await Promise.all([
        supabase
          .from('exercise_logs')
          .select('id, fecha, serie_numero, peso_real, reps_reales, exercise_id, exercises(nombre)')
          .eq('user_id', user.id)
          .order('fecha', { ascending: false }),
        supabase
          .from('student_goals')
          .select('*')
          .eq('user_id', user.id)
          .order('tipo', { ascending: true })
          .order('created_at', { ascending: false }),
        supabase
          .from('inbody_measurements')
          .select('fecha, peso_corporal, masa_muscular, porcentaje_grasa')
          .eq('user_id', user.id)
          .order('fecha', { ascending: true }),
        supabase.from('student_plans').select('frecuencia_semanal').eq('user_id', user.id).maybeSingle(),
        supabase.from('training_sessions').select('fecha, rpe').eq('user_id', user.id),
      ]);

      if (logsData) {
        const formatted: ExerciseLog[] = logsData.map((log) => ({
          id: log.id,
          fecha: log.fecha,
          serie_numero: log.serie_numero,
          peso_real: log.peso_real,
          reps_reales: log.reps_reales,
          exercise_id: log.exercise_id,
          exercise_name: (log.exercises as { nombre: string })?.nombre || 'Desconocido',
        }));
        setLogs(formatted);
        const unique = formatted.reduce((acc, log) => {
          if (!acc.find((e) => e.id === log.exercise_id)) acc.push({ id: log.exercise_id, nombre: log.exercise_name });
          return acc;
        }, [] as ExerciseOption[]);
        setExercises(unique);
        if (unique.length > 0 && !selectedExercise) setSelectedExercise(unique[0].id);
      }

      if (sessions) {
        const map: Record<string, number> = {};
        for (const s of sessions) if (s.fecha && s.rpe != null) map[s.fecha] = Number(s.rpe);
        setRpeByDate(map);
      }

      setGoals((gs ?? []) as StudentGoal[]);
      setInbodyHistory(
        (inbData ?? []).map((r) => ({
          fecha: r.fecha,
          peso_corporal: r.peso_corporal ? Number(r.peso_corporal) : null,
          masa_muscular: r.masa_muscular ? Number(r.masa_muscular) : null,
          porcentaje_grasa: r.porcentaje_grasa ? Number(r.porcentaje_grasa) : null,
        }))
      );
      setPlanFreq(plan?.frecuencia_semanal ?? 3);
      setLoading(false);
    };
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!selectedExercise) { setChartData([]); return; }
    const filtered = logs.filter((l) => l.exercise_id === selectedExercise);
    const byDate = filtered.reduce((acc, log) => {
      if (!acc[log.fecha]) acc[log.fecha] = { maxWeight: 0, totalVolume: 0 };
      if (log.peso_real && log.peso_real > acc[log.fecha].maxWeight) acc[log.fecha].maxWeight = log.peso_real;
      if (log.peso_real && log.reps_reales) acc[log.fecha].totalVolume += log.peso_real * log.reps_reales;
      return acc;
    }, {} as Record<string, { maxWeight: number; totalVolume: number }>);
    const points: ChartData[] = Object.entries(byDate)
      .map(([fecha, data]) => ({
        fecha: new Date(fecha).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }),
        peso: data.maxWeight,
        volumen: Math.round(data.totalVolume),
      }))
      .reverse()
      .slice(-14);
    setChartData(points);
  }, [logs, selectedExercise]);

  // ── Derived values ──────────────────────────────────────────────────────────
  const exerciseMaxKg: Record<string, number | null> = {};
  const exerciseMax1RM: Record<string, number | null> = {};
  const fechasSet = new Set<string>();
  for (const log of logs) {
    fechasSet.add(log.fecha);
    if (log.peso_real !== null) {
      const cur = exerciseMaxKg[log.exercise_id];
      if (cur === undefined || cur === null || log.peso_real > cur) exerciseMaxKg[log.exercise_id] = log.peso_real;
      if (log.reps_reales) {
        const rm = epley1RM(log.peso_real, log.reps_reales);
        const c2 = exerciseMax1RM[log.exercise_id];
        if (c2 === undefined || c2 === null || rm > c2) exerciseMax1RM[log.exercise_id] = Math.round(rm * 10) / 10;
      }
    }
  }

  const trainingDates = Array.from(fechasSet).sort();
  const diasEntrenadosDesde = (fechaIso: string) => trainingDates.filter((d) => d >= fechaIso).length;
  const latestInbody = inbodyHistory.length > 0 ? inbodyHistory[inbodyHistory.length - 1] : null;
  const goalCtx = {
    pesoCorporalActual: latestInbody?.peso_corporal ?? null,
    porcentajeGrasaActual: latestInbody?.porcentaje_grasa ?? null,
    masaMuscularActual: latestInbody?.masa_muscular ?? null,
    exerciseMaxKg,
    exerciseMax1RM,
    diasEntrenadosDesde,
    frecuenciaSemanal: planFreq,
  };

  const principal = goals.find((g) => g.tipo === 'principal');
  const secundarios = goals.filter((g) => g.tipo === 'secundario');
  const prs = detectPRs(logs);
  const recentPRs = prs.filter((p) => p.isRecent);
  const streak = calcStreak(trainingDates, planFreq);
  const totalDays = trainingDates.length;

  const calculateTrend = () => {
    if (chartData.length < 2) return { trend: 'neutral', percentage: '0' };
    const first = chartData[0].peso;
    const last = chartData[chartData.length - 1].peso;
    if (first === 0) return { trend: 'neutral', percentage: '0' };
    const change = ((last - first) / first) * 100;
    return { trend: change > 0 ? 'up' : change < 0 ? 'down' : 'neutral', percentage: Math.abs(change).toFixed(1) };
  };
  const trend = calculateTrend();
  const filteredLogs = selectedExercise ? logs.filter((l) => l.exercise_id === selectedExercise) : logs;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <TrendingUp className="w-8 h-8 text-primary" />
          Mi Progreso
        </h1>
        <p className="text-muted-foreground mt-1">Tu evolución real, semana a semana.</p>
      </div>

      {/* ── 1. MIS LOGROS ─────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold flex items-center gap-2">
          <Trophy className="w-5 h-5 text-primary" />
          Mis Logros
        </h2>

        {prs.length === 0 ? (
          <div className="glass-card p-6 text-center text-muted-foreground text-sm">
            Registra entrenamientos para ver tus mejores marcas aquí.
          </div>
        ) : (
          <div className="space-y-3">
            {/* PRs recientes */}
            {recentPRs.length > 0 && (
              <div className="glass-card p-5 space-y-3 border border-primary/40">
                <p className="text-xs uppercase tracking-widest text-primary font-semibold">
                  Nuevos récords personales — últimos 30 días
                </p>
                <div className="divide-y divide-border/50">
                  {recentPRs.map((pr) => (
                    <div key={pr.exercise_id} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold">{pr.exercise_name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(pr.fecha + 'T12:00:00').toLocaleDateString('es-CL')}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-primary font-extrabold text-xl">{pr.peso} kg</span>
                        {pr.reps && <span className="text-muted-foreground text-sm ml-1.5">× {pr.reps} reps</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Mejores marcas históricas */}
            <div className="glass-card p-5 space-y-3">
              <p className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">
                Mejores marcas de todos los tiempos
              </p>
              <div className="divide-y divide-border/40">
                {prs.slice(0, 10).map((pr) => (
                  <div key={pr.exercise_id} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                    <span className="text-sm">{pr.exercise_name}</span>
                    <div className="text-right">
                      <span className="font-bold">{pr.peso} kg</span>
                      {pr.reps && <span className="text-muted-foreground text-xs ml-1.5">× {pr.reps}</span>}
                    </div>
                  </div>
                ))}
                {prs.length > 10 && (
                  <p className="text-xs text-muted-foreground text-center pt-2">
                    +{prs.length - 10} ejercicios más
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ── 2. MI CUERPO ──────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold flex items-center gap-2">
          <Scale className="w-5 h-5 text-primary" />
          Mi Cuerpo
        </h2>

        {inbodyHistory.length === 0 ? (
          <div className="glass-card p-6 text-center space-y-3">
            <p className="text-muted-foreground text-sm">
              Registra tus mediciones InBody en tu perfil para ver tu evolución corporal aquí.
            </p>
            <Link to="/perfil">
              <Button variant="outline" size="sm">Ir al perfil</Button>
            </Link>
          </div>
        ) : inbodyHistory.length === 1 ? (
          <div className="glass-card p-5 space-y-3">
            <p className="text-xs text-muted-foreground">
              Tienes 1 medición registrada. Agrega más para ver tu evolución en el tiempo.
            </p>
            {latestInbody && <InBodySnapshot inbody={latestInbody} />}
          </div>
        ) : (
          <div className="glass-card p-5 space-y-5">
            {/* Antes vs Ahora */}
            {(() => {
              const first = inbodyHistory[0];
              const last = inbodyHistory[inbodyHistory.length - 1];
              const items = [
                { label: 'Peso', unit: 'kg', from: first.peso_corporal, to: last.peso_corporal, lessIsBetter: false },
                { label: 'Músculo', unit: 'kg', from: first.masa_muscular, to: last.masa_muscular, lessIsBetter: false },
                { label: '% Grasa', unit: '%', from: first.porcentaje_grasa, to: last.porcentaje_grasa, lessIsBetter: true },
              ].filter((i) => i.from != null && i.to != null);
              return (
                <div>
                  <p className="text-xs text-muted-foreground mb-3">
                    Desde {new Date(first.fecha + 'T12:00:00').toLocaleDateString('es-CL')} hasta hoy
                  </p>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    {items.map(({ label, unit, from, to, lessIsBetter }) => {
                      const diff = (to as number) - (from as number);
                      const improved = lessIsBetter ? diff < 0 : diff > 0;
                      return (
                        <div key={label} className="space-y-0.5">
                          <p className="text-xs text-muted-foreground">{label}</p>
                          <p className="text-2xl font-extrabold">{to}{unit}</p>
                          <p className={cn(
                            'text-xs font-semibold',
                            diff === 0 ? 'text-muted-foreground' : improved ? 'text-green-500' : 'text-destructive'
                          )}>
                            {diff > 0 ? '+' : ''}{Math.round(diff * 10) / 10}{unit}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Gráfico histórico */}
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{inbodyHistory.length} mediciones registradas</p>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={inbodyHistory.map((r) => ({
                      fecha: new Date(r.fecha + 'T12:00:00').toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }),
                      peso: r.peso_corporal,
                      musculo: r.masa_muscular,
                      grasa: r.porcentaje_grasa,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                    <XAxis dataKey="fecha" tick={{ fontSize: 10 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: 12,
                      }}
                    />
                    <Line type="monotone" dataKey="peso" name="Peso (kg)" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="musculo" name="Músculo (kg)" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="4 2" />
                    <Line type="monotone" dataKey="grasa" name="Grasa (%)" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="2 3" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {/* Leyenda */}
              <div className="flex gap-4 justify-center text-[11px] text-muted-foreground pt-1">
                <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-primary inline-block" /> Peso</span>
                <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-green-500 inline-block" /> Músculo</span>
                <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-amber-500 inline-block" /> % Grasa</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ── 3. MI CONSTANCIA ──────────────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold flex items-center gap-2">
          <Flame className="w-5 h-5 text-primary" />
          Mi Constancia
        </h2>

        <div className="glass-card p-5 space-y-5">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-5xl font-extrabold text-primary leading-none">{streak}</p>
              <p className="text-xs text-muted-foreground mt-1.5">semana{streak !== 1 ? 's' : ''} seguidas</p>
            </div>
            <div>
              <p className="text-5xl font-extrabold text-primary leading-none">{totalDays}</p>
              <p className="text-xs text-muted-foreground mt-1.5">días entrenados</p>
            </div>
            <div>
              <p className="text-5xl font-extrabold text-primary leading-none">{planFreq}×</p>
              <p className="text-xs text-muted-foreground mt-1.5">meta semanal</p>
            </div>
          </div>

          {/* Heatmap */}
          {totalDays > 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Asistencia — últimas 15 semanas</p>
              <AttendanceHeatmap trainingDates={trainingDates} />
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground justify-end">
                <span className="w-3 h-3 rounded-[2px] bg-muted/60 inline-block" /> Sin entreno
                <span className="w-3 h-3 rounded-[2px] bg-primary inline-block" /> Entrenado
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center">Registra entrenamientos para ver tu mapa de asistencia.</p>
          )}
        </div>
      </section>

      {/* ── 4. MIS OBJETIVOS ──────────────────────────────────────────────── */}
      {goals.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              Mis Objetivos
            </h2>
            <Link to="/perfil" className="text-xs text-primary underline">Editar →</Link>
          </div>

          {principal && (() => {
            const detail = computeGoalProgressDetailed(principal, goalCtx);
            const pct = detail.progress;
            const dias = diasRestantes(principal.fecha_objetivo);
            const statusColor =
              detail.status === 'adelantado' || detail.status === 'cumplido'
                ? 'bg-primary/20 text-primary border-primary/40'
                : detail.status === 'atrasado'
                ? 'bg-destructive/15 text-destructive border-destructive/40'
                : 'bg-secondary/60 text-muted-foreground border-border';
            return (
              <div className="glass-card p-5 space-y-3 border border-primary/30">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-primary font-semibold">Objetivo principal</p>
                    <h3 className="font-semibold text-lg mt-0.5">{principal.titulo}</h3>
                    {principal.fecha_objetivo && dias !== null && (
                      <p className="text-xs text-muted-foreground">
                        {dias >= 0 ? `${dias} día${dias === 1 ? '' : 's'} restantes` : 'Fecha vencida'}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-4xl font-extrabold text-primary">{pct}%</p>
                    {detail.expected !== null && (
                      <p className="text-[11px] text-muted-foreground">esperado {detail.expected}%</p>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <Progress value={pct} className="h-4" />
                  {detail.expected !== null && (
                    <div className="absolute top-0 bottom-0 w-0.5 bg-foreground/70" style={{ left: `${detail.expected}%` }} />
                  )}
                </div>
                <div className="flex justify-end">
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColor}`}>
                    {STATUS_LABEL[detail.status]}
                    {detail.source === 'actividad' && ' · estimado'}
                  </span>
                </div>
              </div>
            );
          })()}

          {secundarios.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {secundarios.map((g) => {
                const pct = computeGoalProgressDetailed(g, goalCtx).progress;
                const dias = diasRestantes(g.fecha_objetivo);
                return (
                  <div key={g.id} className="glass-card p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-sm leading-tight">{g.titulo}</h4>
                      <span className="font-bold text-primary shrink-0">{pct}%</span>
                    </div>
                    <Progress value={pct} className="h-2" />
                    {g.fecha_objetivo && dias !== null && (
                      <p className="text-xs text-muted-foreground">
                        {dias >= 0 ? `${dias} días restantes` : 'Fecha vencida'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ── 5. ANÁLISIS DE ENTRENAMIENTO ─────────────────────────────────── */}
      {logs.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            Análisis de Entrenamiento
          </h2>

          <Tabs defaultValue="volumen" className="space-y-4">
            <TabsList className="grid w-full grid-cols-3 max-w-md">
              <TabsTrigger value="volumen">Volumen</TabsTrigger>
              <TabsTrigger value="ejercicio">Por ejercicio</TabsTrigger>
              <TabsTrigger value="historial">Historial</TabsTrigger>
            </TabsList>

            <TabsContent value="volumen">
              {(() => {
                const dailyVol = new Map<string, number>();
                for (const l of logs) {
                  if (l.peso_real == null || l.reps_reales == null) continue;
                  dailyVol.set(l.fecha, (dailyVol.get(l.fecha) ?? 0) + Number(l.peso_real) * Number(l.reps_reales));
                }
                const weekMap = new Map<string, number>();
                for (const [fecha, vol] of dailyVol.entries()) {
                  const rpe = rpeByDate[fecha] ?? 5;
                  const wkStart = startOfWeek(parseISO(fecha), { weekStartsOn: 1 });
                  const key = format(wkStart, 'yyyy-MM-dd');
                  weekMap.set(key, (weekMap.get(key) ?? 0) + vol * rpe);
                }
                const weekly = Array.from(weekMap.entries())
                  .sort((a, b) => a[0].localeCompare(b[0]))
                  .slice(-12)
                  .map(([k, v]) => ({ semana: format(parseISO(k), 'dd/MM'), volumen: Math.round(v) }));
                if (!weekly.length) return <p className="text-center text-muted-foreground py-8">Sin datos de volumen aún</p>;
                return (
                  <div className="glass-card p-5 space-y-3">
                    <div>
                      <h3 className="font-semibold">Volumen semanal</h3>
                      <p className="text-xs text-muted-foreground">kg × reps × RPE · últimas {weekly.length} semanas</p>
                    </div>
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weekly}>
                          <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                          <XAxis dataKey="semana" tick={{ fontSize: 11 }} tickLine={false} />
                          <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                            formatter={(v: number) => [`${v.toLocaleString('es-CL')} u.a.`, 'Volumen × RPE']}
                          />
                          <Bar dataKey="volumen" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                );
              })()}
            </TabsContent>

            <TabsContent value="ejercicio" className="space-y-4">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-muted-foreground" />
                <Select value={selectedExercise} onValueChange={setSelectedExercise}>
                  <SelectTrigger className="w-[260px]">
                    <SelectValue placeholder="Selecciona un ejercicio" />
                  </SelectTrigger>
                  <SelectContent>
                    {exercises.map((ex) => (
                      <SelectItem key={ex.id} value={ex.id}>{ex.nombre}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="glass-card overflow-hidden">
                <button
                  onClick={() => setShowWeights((v) => !v)}
                  className="w-full flex items-center justify-between px-5 py-3 hover:bg-secondary/30 transition"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-muted-foreground">Evolución de peso</span>
                    {chartData.length >= 2 && (
                      <span className={cn(
                        'text-xs flex items-center gap-1',
                        trend.trend === 'up' && 'text-success',
                        trend.trend === 'down' && 'text-destructive',
                        trend.trend === 'neutral' && 'text-muted-foreground'
                      )}>
                        {trend.trend === 'up' && <TrendingUp className="w-3 h-3" />}
                        {trend.trend === 'down' && <TrendingDown className="w-3 h-3" />}
                        {trend.trend === 'neutral' && <Minus className="w-3 h-3" />}
                        {trend.percentage}%
                      </span>
                    )}
                  </div>
                  {showWeights ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showWeights && (
                  <div className="p-5 border-t border-border">
                    {chartData.length > 0 ? (
                      <div className="h-40">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                            <XAxis dataKey="fecha" tick={{ fontSize: 11 }} tickLine={false} />
                            <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                            <Line type="monotone" dataKey="peso" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: 'hsl(var(--primary))', strokeWidth: 0 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="text-center text-muted-foreground text-sm py-4">Sin datos para este ejercicio</p>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="historial">
              <WeeklyLogsSection logs={filteredLogs} />
            </TabsContent>
          </Tabs>
        </section>
      )}
    </div>
  );
}

// ── Helper components ────────────────────────────────────────────────────────

function InBodySnapshot({ inbody }: { inbody: InBodyRecord }) {
  return (
    <div className="grid grid-cols-3 gap-3 text-center">
      {inbody.peso_corporal != null && (
        <div>
          <p className="text-xl font-bold">{inbody.peso_corporal} kg</p>
          <p className="text-xs text-muted-foreground">Peso</p>
        </div>
      )}
      {inbody.masa_muscular != null && (
        <div>
          <p className="text-xl font-bold">{inbody.masa_muscular} kg</p>
          <p className="text-xs text-muted-foreground">Músculo</p>
        </div>
      )}
      {inbody.porcentaje_grasa != null && (
        <div>
          <p className="text-xl font-bold">{inbody.porcentaje_grasa}%</p>
          <p className="text-xs text-muted-foreground">% Grasa</p>
        </div>
      )}
    </div>
  );
}

function AttendanceHeatmap({ trainingDates }: { trainingDates: string[] }) {
  const today = new Date();
  const WEEKS = 15;
  const startMonday = startOfWeek(subWeeks(today, WEEKS - 1), { weekStartsOn: 1 });
  const dateSet = new Set(trainingDates);
  const todayStr = format(today, 'yyyy-MM-dd');

  const weeks: string[][] = [];
  for (let w = 0; w < WEEKS; w++) {
    const week: string[] = [];
    for (let d = 0; d < 7; d++) {
      week.push(format(addDays(startMonday, w * 7 + d), 'yyyy-MM-dd'));
    }
    weeks.push(week);
  }

  const dayLabels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

  return (
    <div className="flex gap-1 items-start">
      <div className="flex flex-col gap-1 mr-1 pt-0">
        {dayLabels.map((d) => (
          <div key={d} className="h-3.5 w-3 text-[9px] text-muted-foreground flex items-center justify-end">{d}</div>
        ))}
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {week.map((dateStr, di) => {
              const isFuture = dateStr > todayStr;
              const trained = dateSet.has(dateStr);
              return (
                <div
                  key={di}
                  className={cn(
                    'w-3.5 h-3.5 rounded-[2px]',
                    isFuture ? 'opacity-0' : trained ? 'bg-primary' : 'bg-muted/60'
                  )}
                  title={trained ? `Entrenado ${dateStr}` : dateStr}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const DAY_TABS = ['Todos', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function WeeklyLogsSection({ logs }: { logs: ExerciseLog[] }) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState(0);

  const getWeekMonday = (offset: number) => {
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - today.getDay() + 1 + offset * 7);
    return monday;
  };

  const currentMonday = getWeekMonday(weekOffset);
  const weekEnd = new Date(currentMonday);
  weekEnd.setDate(currentMonday.getDate() + 5);

  const mondayStr = toLocalDateString(currentMonday);
  const saturdayStr = toLocalDateString(weekEnd);

  let weekLogs = logs.filter((l) => l.fecha >= mondayStr && l.fecha <= saturdayStr);

  if (selectedDay > 0) {
    const targetDate = new Date(currentMonday);
    targetDate.setDate(currentMonday.getDate() + selectedDay - 1);
    weekLogs = weekLogs.filter((l) => l.fecha === toLocalDateString(targetDate));
  }

  const bestByDayExercise = new Map<string, ExerciseLog>();
  for (const l of weekLogs) {
    const key = `${l.fecha}|${l.exercise_id}`;
    const cur = bestByDayExercise.get(key);
    const lp = l.peso_real ?? -1;
    const lr = l.reps_reales ?? 0;
    if (!cur) { bestByDayExercise.set(key, l); continue; }
    const cp = cur.peso_real ?? -1;
    const cr = cur.reps_reales ?? 0;
    if (lp > cp || (lp === cp && lr > cr)) bestByDayExercise.set(key, l);
  }
  const bestLogs = Array.from(bestByDayExercise.values())
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.exercise_name.localeCompare(b.exercise_name));

  const daysWithLogs = new Set(
    logs.filter((l) => l.fecha >= mondayStr && l.fecha <= saturdayStr).map((l) => {
      const d = new Date(l.fecha + 'T12:00:00');
      const dow = d.getDay();
      return dow === 0 ? 7 : dow;
    })
  );

  return (
    <div className="glass-card p-6 space-y-4">
      <div>
        <h3 className="font-display text-xl font-semibold">Historial de registros</h3>
        <p className="text-xs text-muted-foreground mt-1">Mejor serie de cada ejercicio por día</p>
      </div>

      <div className="flex items-center justify-between">
        <Button variant="outline" size="icon" onClick={() => setWeekOffset((o) => o - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <div className="text-center">
          <p className="font-semibold text-sm">Semana del {currentMonday.toLocaleDateString('es-CL')}</p>
          {weekOffset !== 0 && (
            <button onClick={() => setWeekOffset(0)} className="text-xs text-primary underline">Semana actual</button>
          )}
        </div>
        <Button variant="outline" size="icon" onClick={() => setWeekOffset((o) => o + 1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {DAY_TABS.map((day, index) => {
          const hasLogs = index === 0 ? daysWithLogs.size > 0 : daysWithLogs.has(index);
          return (
            <button
              key={day}
              onClick={() => setSelectedDay(index)}
              className={cn('day-tab', selectedDay === index ? 'active' : '', index > 0 && hasLogs && selectedDay !== index ? 'ring-2 ring-primary/50' : '')}
            >
              {day}
              {index > 0 && hasLogs && <span className="ml-1 text-xs text-primary">•</span>}
            </button>
          );
        })}
      </div>

      {bestLogs.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">Sin registros para este período</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Fecha</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Ejercicio</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Peso (kg)</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Reps</th>
              </tr>
            </thead>
            <tbody>
              {bestLogs.map((log) => (
                <tr key={log.id} className="border-b border-border/50 hover:bg-accent/50 transition-colors">
                  <td className="py-3 px-4 text-sm">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                      {new Date(log.fecha + 'T12:00:00').toLocaleDateString('es-CL')}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-medium">
                    <div className="flex items-center gap-2">
                      <span>{log.exercise_name}</span>
                      <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/15 text-primary font-semibold">Top</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-semibold text-primary">{log.peso_real ?? '-'}</td>
                  <td className="py-3 px-4">{log.reps_reales ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
