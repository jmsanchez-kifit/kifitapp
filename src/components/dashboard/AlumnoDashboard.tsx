import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toLocalDateString, getMonday } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, Dumbbell, TrendingUp, Target, User, Trophy, Flame, Sparkles, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { WellnessDashboardSection } from '@/components/wellness/WellnessDashboardSection';

import { computeGoalProgressDetailed, diasRestantes, STATUS_LABEL, type StudentGoal } from '@/lib/goalProgress';
import { fetchUserExerciseMaxes } from '@/lib/exerciseStats';


interface GroupInfo {
  id: string;
  nombre: string;
}

interface DashboardData {
  group: GroupInfo | null;
  todayExercises: number;
  weekTrainings: number;
  goals: StudentGoal[];
  pesoCorporal: number | null;
  porcentajeGrasa: number | null;
  masaMuscular: number | null;
  exerciseMaxKg: Record<string, number>;
  exerciseMax1RM: Record<string, number>;
  trainingDates: string[];
  streak: number;
  planFrecuencia: number | null;
  planNombre: string | null;
}

async function loadDashboard(userId: string): Promise<DashboardData> {
  let group: GroupInfo | null = null;
  let todayExercises = 0;

  const { data: membership } = await supabase
    .from('group_members')
    .select('group_id, groups(id, nombre)')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();

  if (membership?.groups) {
    group = membership.groups as unknown as GroupInfo;

    const today = new Date();
    const dayOfWeek = today.getDay() === 0 ? 6 : today.getDay();
    const monday = getMonday(today);
    const weekStart = toLocalDateString(monday);

    const { data: plans } = await supabase
      .from('weekly_plans')
      .select('id')
      .eq('group_id', group.id)
      .eq('semana', weekStart)
      .eq('dia', dayOfWeek);

    if (plans && plans.length > 0) {
      const { count } = await supabase
        .from('exercises')
        .select('*', { count: 'exact', head: true })
        .eq('weekly_plan_id', plans[0].id);
      todayExercises = count || 0;
    }
  }

  const today = new Date();
  const monday = getMonday(today);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekStartStr = toLocalDateString(monday);
  const weekEndStr = toLocalDateString(sunday);

  const [{ data: weekLogs }, { data: gs }, { data: inb }, maxes, { data: plan }] = await Promise.all([
    supabase
      .from('exercise_logs')
      .select('fecha')
      .eq('user_id', userId)
      .gte('fecha', weekStartStr)
      .lte('fecha', weekEndStr),
    supabase.from('student_goals').select('*').eq('user_id', userId)
      .order('tipo', { ascending: true }).order('created_at', { ascending: false }),
    supabase.from('inbody_measurements').select('peso_corporal, porcentaje_grasa, masa_muscular')
      .eq('user_id', userId).order('fecha', { ascending: false }).limit(1),
    fetchUserExerciseMaxes(userId),
    supabase.from('student_plans').select('plan_nombre, frecuencia_semanal')
      .eq('user_id', userId).maybeSingle(),
  ]);

  const weekTrainings = new Set(weekLogs?.map(l => l.fecha) || []).size;
  const fechasSet = new Set(maxes.fechas);

  // Racha: semanas consecutivas (Lun-Sáb) cumpliendo la frecuencia del plan
  const objetivoSemanal = plan?.frecuencia_semanal ?? 3;
  let streak = 0;
  const currentMonday = getMonday(new Date());
  const currentMondayStr = toLocalDateString(currentMonday);
  const countWeek = (mondayStr: string) => {
    const mon = new Date(mondayStr + 'T12:00:00');
    const days = new Set<string>();
    for (let d = 0; d < 6; d++) {
      const cur = new Date(mon);
      cur.setDate(mon.getDate() + d);
      const ds = toLocalDateString(cur);
      if (fechasSet.has(ds)) days.add(ds);
    }
    return days.size;
  };
  if (countWeek(currentMondayStr) >= objetivoSemanal) streak++;
  const back = new Date(currentMonday);
  for (let i = 0; i < 52; i++) {
    back.setDate(back.getDate() - 7);
    const ds = toLocalDateString(back);
    if (countWeek(ds) >= objetivoSemanal) streak++;
    else break;
  }

  return {
    group,
    todayExercises,
    weekTrainings,
    goals: (gs ?? []) as StudentGoal[],
    pesoCorporal: inb?.[0]?.peso_corporal ?? null,
    porcentajeGrasa: inb?.[0]?.porcentaje_grasa ?? null,
    masaMuscular: inb?.[0]?.masa_muscular ?? null,
    exerciseMaxKg: maxes.maxKg,
    exerciseMax1RM: maxes.max1RM,
    trainingDates: maxes.fechas,
    streak,
    planFrecuencia: plan?.frecuencia_semanal ?? null,
    planNombre: plan?.plan_nombre ?? null,
  };
}

export function AlumnoDashboard() {
  const { user } = useAuth();
  const { data, isLoading: loading } = useQuery({
    queryKey: ['alumno-dashboard', user?.id],
    queryFn: () => loadDashboard(user!.id),
    enabled: !!user,
    staleTime: 60 * 1000,
  });

  const group = data?.group ?? null;
  const todayExercises = data?.todayExercises ?? 0;
  const weekTrainings = data?.weekTrainings ?? 0;
  const goals = data?.goals ?? [];
  const pesoCorporal = data?.pesoCorporal ?? null;
  const porcentajeGrasa = data?.porcentajeGrasa ?? null;
  const masaMuscular = data?.masaMuscular ?? null;
  const exerciseMaxKg = data?.exerciseMaxKg ?? {};
  const exerciseMax1RM = data?.exerciseMax1RM ?? {};
  const trainingDates = data?.trainingDates ?? [];
  const streak = data?.streak ?? 0;
  const planFrecuencia = data?.planFrecuencia ?? null;
  const planNombre = data?.planNombre ?? null;


  const getDayName = () => {
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return days[new Date().getDay()];
  };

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
        <h1 className="font-display text-3xl font-bold">¡Hola! 💪</h1>
        <p className="text-muted-foreground mt-1">
          Hoy es {getDayName()}. {todayExercises > 0 ? '¡Es hora de entrenar!' : 'Descansa o revisa tu progreso.'}
        </p>
      </div>




      {/* Adherencia + Objetivos hero */}
      {(() => {
        const diasEntrenadosDesde = (fechaIso: string) =>
          trainingDates.filter((d) => d >= fechaIso).length;
        const ctx = {
          pesoCorporalActual: pesoCorporal,
          porcentajeGrasaActual: porcentajeGrasa,
          masaMuscularActual: masaMuscular,
          exerciseMaxKg,
          exerciseMax1RM,
          diasEntrenadosDesde,
          rachaSemanasActual: streak,
          frecuenciaSemanal: planFrecuencia ?? 3,
        };
        const principal = goals.find((g) => g.tipo === 'principal') ?? goals[0] ?? null;
        const secundarios = goals.filter((g) => g.id !== principal?.id).slice(0, 4);
        const adherenciaBase = planFrecuencia ?? 6;
        const adherencia = Math.round((Math.min(weekTrainings, adherenciaBase) / adherenciaBase) * 100);
        const principalDetail = principal ? computeGoalProgressDetailed(principal, ctx) : null;
        const principalPct = principalDetail?.progress ?? 0;
        const principalDias = principal ? diasRestantes(principal.fecha_objetivo) : null;
        const cumplidos = goals.filter((g) => g.estado === 'cumplido').length;

        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* HERO objetivo principal */}
            <div className="lg:col-span-2 relative overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-6 sm:p-8">
              <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-primary/10 blur-3xl" />
              <div className="relative space-y-4">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-primary" />
                  <span className="text-xs uppercase tracking-widest text-primary font-semibold">Objetivo principal</span>
                </div>

                {principal ? (
                  <>
                    <div>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">{principal.titulo}</h2>
                      {principal.fecha_objetivo && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Meta: {new Date(principal.fecha_objetivo + 'T12:00:00').toLocaleDateString('es-CL')}
                          {principalDias !== null && principalDias >= 0 && ` · ${principalDias} día${principalDias === 1 ? '' : 's'} restantes`}
                          {principalDias !== null && principalDias < 0 && ' · vencida'}
                        </p>
                      )}
                    </div>
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs text-muted-foreground uppercase tracking-wider">Avance</p>
                          {principalDetail && principalDetail.status !== 'sin_fecha' && (
                            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                              principalDetail.status === 'adelantado' || principalDetail.status === 'cumplido'
                                ? 'bg-primary/20 text-primary border-primary/40'
                                : principalDetail.status === 'atrasado'
                                ? 'bg-destructive/15 text-destructive border-destructive/40'
                                : 'bg-secondary/60 text-muted-foreground border-border'
                            }`}>
                              {STATUS_LABEL[principalDetail.status]}
                            </span>
                          )}
                        </div>
                        <p className="text-5xl sm:text-6xl font-bold text-primary leading-none">{principalPct}<span className="text-2xl">%</span></p>
                        {principalDetail?.expected !== null && principalDetail?.expected !== undefined && (
                          <p className="text-[11px] text-muted-foreground mt-1">Esperado a esta fecha: {principalDetail.expected}%</p>
                        )}
                      </div>
                      <Link to="/perfil">
                        <Button variant="outline" size="sm" className="border-primary/40">
                          Editar <ArrowRight className="w-4 h-4 ml-1" />
                        </Button>
                      </Link>
                    </div>
                    <div className="relative">
                      <Progress value={principalPct} className="h-4" />
                      {principalDetail?.expected !== null && principalDetail?.expected !== undefined && (
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-foreground/70"
                          style={{ left: `${principalDetail.expected}%` }}
                          title={`Esperado: ${principalDetail.expected}%`}
                        />
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">Define tu objetivo principal</h2>
                    <p className="text-sm text-muted-foreground">Marca a dónde quieres llegar para ver tu avance aquí cada vez que entrenes.</p>
                    <Link to="/perfil">
                      <Button variant="gym">
                        <Target className="w-4 h-4 mr-2" /> Crear objetivo
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Tarjetas pequeñas de adherencia y percepción */}
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
              <div className="rounded-2xl border border-border bg-secondary/30 p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-primary" />
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Adherencia semanal</p>
                </div>
                <p className="text-3xl font-bold">{adherencia}<span className="text-base text-muted-foreground">%</span></p>
                <Progress value={adherencia} className="h-2" />
                <p className="text-xs text-muted-foreground">{weekTrainings} de {adherenciaBase} {planNombre ? `· ${planNombre}` : 'días'}</p>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/30 p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Racha del plan · Objetivos</p>
                </div>
                <div className="flex items-baseline gap-3">
                  <p className="text-3xl font-bold">{streak}<span className="text-base text-muted-foreground"> sem</span></p>
                  <span className="text-sm text-muted-foreground">·</span>
                  <p className="text-2xl font-bold text-primary">{cumplidos}<span className="text-sm text-muted-foreground">/{goals.length || 0}</span></p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {planFrecuencia ? `Semanas seguidas cumpliendo ${planFrecuencia}× · objetivos cumplidos` : 'Define tu plan en /perfil para activar la racha'}
                </p>
              </div>
            </div>

            {/* Secundarios */}
            {secundarios.length > 0 && (
              <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {secundarios.map((g) => {
                  const pct = computeGoalProgressDetailed(g, ctx).progress;
                  return (
                    <Link key={g.id} to="/perfil" className="rounded-xl border border-border bg-card hover:border-primary/40 transition-colors p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Secundario</span>
                        <span className="text-sm font-bold text-primary">{pct}%</span>
                      </div>
                      <p className="text-sm font-semibold line-clamp-2 min-h-[2.5rem]">{g.titulo}</p>
                      <Progress value={pct} className="h-1.5" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Grupo</p>
              <p className="text-2xl font-bold mt-1">{group?.nombre || 'Sin asignar'}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Target className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Ejercicios hoy</p>
              <p className="text-2xl font-bold mt-1">{todayExercises}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Dumbbell className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Entrenos esta semana</p>
              <p className="text-2xl font-bold mt-1">{weekTrainings}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Día</p>
              <p className="text-2xl font-bold mt-1">{getDayName().slice(0, 3)}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Calendar className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>
      </div>




      {/* Wellness Section */}
      {user && <WellnessDashboardSection userId={user.id} />}

      {/* Quick actions */}
      <div className="glass-card p-6">
        <h2 className="font-display text-xl font-semibold mb-4">Acciones rápidas</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Link to="/planificacion">
            <Button variant="outline" className="w-full h-24 flex-col gap-2">
              <Calendar className="w-6 h-6" />
              <span>Ver planificación</span>
            </Button>
          </Link>
          <Link to="/entrenar">
            <Button variant="gym" className="w-full h-24 flex-col gap-2">
              <Dumbbell className="w-6 h-6" />
              <span>Entrenar ahora</span>
            </Button>
          </Link>
          <Link to="/progreso">
            <Button variant="outline" className="w-full h-24 flex-col gap-2">
              <TrendingUp className="w-6 h-6" />
              <span>Ver progreso</span>
            </Button>
          </Link>
          <Link to="/perfil">
            <Button variant="outline" className="w-full h-24 flex-col gap-2 border-primary/40">
              <User className="w-6 h-6 text-primary" />
              <span>Mi perfil</span>
              <span className="text-[10px] text-muted-foreground -mt-1">Objetivos · InBody</span>
            </Button>
          </Link>
        </div>
      </div>

      
    </div>
  );
}
