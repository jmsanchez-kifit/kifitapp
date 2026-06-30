export type GoalEstado = 'en_progreso' | 'cumplido' | 'pausado';
export type GoalTipo = 'principal' | 'secundario';

export interface StudentGoal {
  id: string;
  user_id: string;
  tipo: GoalTipo;
  titulo: string;
  metric: string | null;
  exercise_id: string | null;
  valor_inicial: number | null;
  valor_objetivo: number | null;
  fecha_objetivo: string | null;
  estado: GoalEstado;
  notas: string | null;
  created_at?: string;
}

export interface GoalContext {
  pesoCorporalActual: number | null;
  porcentajeGrasaActual: number | null;
  /** Nuevo · masa muscular del último InBody (kg). */
  masaMuscularActual?: number | null;
  /** Máximo histórico de peso por exercise_id (kg). */
  exerciseMaxKg: Record<string, number | null>;
  /** Nuevo · 1RM Epley estimado por exercise_id (kg). */
  exerciseMax1RM?: Record<string, number | null>;
  /** Nuevo · días distintos entrenados desde una fecha ISO (yyyy-mm-dd). */
  diasEntrenadosDesde?: (fechaIso: string) => number;
  /** Nuevo · semanas seguidas cumpliendo el plan. */
  rachaSemanasActual?: number;
  /** Nuevo · frecuencia semanal del plan contratado. */
  frecuenciaSemanal?: number;
  /** Nuevo · fecha "hoy" inyectable (testing). */
  hoy?: Date;
}

export type GoalStatus =
  | 'adelantado'
  | 'en_ritmo'
  | 'atrasado'
  | 'sin_fecha'
  | 'cumplido'
  | 'pausado';

export interface GoalProgressResult {
  progress: number; // 0..100
  expected: number | null; // 0..100 si hay fechas; null si no
  status: GoalStatus;
  source: 'medicion' | 'actividad' | 'estado';
  cumplido: boolean;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function getActual(goal: StudentGoal, ctx: GoalContext): number | null {
  switch (goal.metric) {
    case 'peso_corporal':
      return ctx.pesoCorporalActual ?? null;
    case 'grasa_corporal':
      return ctx.porcentajeGrasaActual ?? null;
    case 'masa_muscular':
      return ctx.masaMuscularActual ?? null;
    case 'peso_ejercicio':
      return goal.exercise_id ? ctx.exerciseMaxKg[goal.exercise_id] ?? null : null;
    case 'rm_ejercicio':
      return goal.exercise_id ? ctx.exerciseMax1RM?.[goal.exercise_id] ?? null : null;
    case 'asistencia':
      if (!goal.created_at || !ctx.diasEntrenadosDesde) return null;
      return ctx.diasEntrenadosDesde(goal.created_at.slice(0, 10));
    case 'racha_semanal':
      return ctx.rachaSemanasActual ?? null;
    default:
      return null;
  }
}

/**
 * Avance "crudo" entre inicial y objetivo. Soporta dirección invertida
 * (bajar grasa: inicial > objetivo). Clamp 0..100.
 */
function rawProgress(actual: number, inicial: number, objetivo: number): number {
  if (inicial === objetivo) return actual >= objetivo ? 100 : 0;
  const ratio = (actual - inicial) / (objetivo - inicial);
  return clamp(Math.round(ratio * 100), 0, 100);
}

/**
 * Cálculo detallado del avance de un objetivo. Considera mediciones,
 * tiempo transcurrido vs fecha objetivo, y un fallback por actividad.
 */
export function computeGoalProgressDetailed(
  goal: StudentGoal,
  ctx: GoalContext
): GoalProgressResult {
  if (goal.estado === 'cumplido') {
    return { progress: 100, expected: null, status: 'cumplido', source: 'estado', cumplido: true };
  }
  if (goal.estado === 'pausado') {
    return { progress: 0, expected: null, status: 'pausado', source: 'estado', cumplido: false };
  }

  const hoy = ctx.hoy ?? new Date();

  // % esperado por tiempo
  let expected: number | null = null;
  if (goal.fecha_objetivo && goal.created_at) {
    const start = new Date(goal.created_at).getTime();
    const end = new Date(goal.fecha_objetivo + 'T23:59:59').getTime();
    const now = hoy.getTime();
    if (end > start) {
      expected = clamp(Math.round(((now - start) / (end - start)) * 100), 0, 100);
    }
  }

  // 1) Cálculo por medición numérica
  const actual = getActual(goal, ctx);
  if (
    actual !== null &&
    goal.valor_inicial !== null &&
    goal.valor_objetivo !== null
  ) {
    const progress = rawProgress(actual, Number(goal.valor_inicial), Number(goal.valor_objetivo));
    const cumplido = progress >= 100;
    return {
      progress,
      expected,
      status: cumplido ? 'cumplido' : statusFromExpected(progress, expected),
      source: 'medicion',
      cumplido,
    };
  }

  // 2) Métricas con sólo objetivo (asistencia, racha): inicial = 0 implícito
  if (
    actual !== null &&
    goal.valor_objetivo !== null &&
    (goal.metric === 'asistencia' || goal.metric === 'racha_semanal')
  ) {
    const progress = rawProgress(actual, 0, Number(goal.valor_objetivo));
    const cumplido = progress >= 100;
    return {
      progress,
      expected,
      status: cumplido ? 'cumplido' : statusFromExpected(progress, expected),
      source: 'medicion',
      cumplido,
    };
  }

  // 3) Fallback por actividad
  if (ctx.diasEntrenadosDesde && goal.created_at) {
    const desde = goal.created_at.slice(0, 10);
    const dias = ctx.diasEntrenadosDesde(desde);
    const start = new Date(goal.created_at).getTime();
    const end = goal.fecha_objetivo
      ? new Date(goal.fecha_objetivo + 'T23:59:59').getTime()
      : start + 30 * 24 * 60 * 60 * 1000;
    const totalDays = Math.max(1, (end - start) / (1000 * 60 * 60 * 24));
    const freq = ctx.frecuenciaSemanal ?? 3;
    const esperados = Math.max(1, (totalDays * freq) / 7);
    const progress = clamp(Math.round((dias / esperados) * 100), 0, 100);
    return {
      progress,
      expected,
      status: statusFromExpected(progress, expected),
      source: 'actividad',
      cumplido: false,
    };
  }

  // 4) Sin nada que medir
  return {
    progress: 0,
    expected,
    status: expected === null ? 'sin_fecha' : 'atrasado',
    source: 'estado',
    cumplido: false,
  };
}

function statusFromExpected(progress: number, expected: number | null): GoalStatus {
  if (expected === null) return 'sin_fecha';
  if (progress >= expected + 5) return 'adelantado';
  if (progress < expected - 5) return 'atrasado';
  return 'en_ritmo';
}

/** Compatibilidad: devuelve sólo el % de avance (0..100). */
export function computeGoalProgress(goal: StudentGoal, ctx: GoalContext): number {
  return computeGoalProgressDetailed(goal, ctx).progress;
}

export function diasRestantes(fecha: string | null): number | null {
  if (!fecha) return null;
  const target = new Date(fecha + 'T12:00:00');
  const now = new Date();
  const diff = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

/** 1RM estimado con fórmula de Epley. */
export function epley1RM(peso: number, reps: number): number {
  if (!peso || !reps) return 0;
  return peso * (1 + reps / 30);
}

export const STATUS_LABEL: Record<GoalStatus, string> = {
  adelantado: 'Adelantado',
  en_ritmo: 'En ritmo',
  atrasado: 'Atrasado',
  sin_fecha: 'Sin fecha',
  cumplido: 'Cumplido',
  pausado: 'Pausado',
};
