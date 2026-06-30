// Utilidades para el día Hyrox (miércoles)

export const HYROX_DAYS = [3, 6] as const; // Miércoles y Sábado
export const HYROX_DAY = 3; // legacy: día Hyrox por defecto (miércoles)
export const HYROX_STATIONS = 8;
export const HYROX_MAX_EX_PER_STATION = 2;

export const isHyroxDay = (dia: number) => (HYROX_DAYS as readonly number[]).includes(dia);
export const hyroxDayLabel = (dia: number) =>
  dia === 3 ? 'Miércoles' : dia === 6 ? 'Sábado' : `Día ${dia}`;

export interface HyroxExerciseLike {
  nombre: string;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia?: string | null;
  notas?: string | null;
  bloque?: number;
  orden?: number;
}

export const stationNote = (n: number, extra?: string | null) =>
  extra && !extra.startsWith('Estación') ? `Estación ${n} — ${extra}` : `Estación ${n}`;

export const isStationExercise = (notas?: string | null) =>
  !!notas && notas.startsWith('Estación');

/**
 * Normaliza una lista cruda de ejercicios al formato Hyrox estándar:
 * exactamente 8 estaciones, cada una con máximo 2 ejercicios.
 *
 * - Si vienen más de 8 estaciones → recorta a 8.
 * - Si vienen menos → completa con placeholders vacíos.
 * - Si una estación tiene más de 2 ejercicios → recorta.
 * - Reordena `bloque` 1..8 y `orden` global 1..N.
 *
 * Devuelve también un mensaje informativo de los ajustes realizados.
 */
export function normalizeToHyroxStations<T extends HyroxExerciseLike>(
  raw: T[]
): { exercises: T[]; warnings: string[] } {
  const warnings: string[] = [];

  // Agrupa por bloque actual (preservando el orden de aparición)
  const byBloque = new Map<number, T[]>();
  for (const ex of raw) {
    const b = ex.bloque ?? 1;
    if (!byBloque.has(b)) byBloque.set(b, []);
    byBloque.get(b)!.push(ex);
  }

  let stations = Array.from(byBloque.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, exs]) => exs);

  if (stations.length > HYROX_STATIONS) {
    warnings.push(
      `Se detectaron ${stations.length} estaciones, se conservarán las primeras ${HYROX_STATIONS}`
    );
    stations = stations.slice(0, HYROX_STATIONS);
  }

  // Recorta a máx 2 ejercicios por estación
  let trimmed = 0;
  stations = stations.map((exs) => {
    if (exs.length > HYROX_MAX_EX_PER_STATION) {
      trimmed += exs.length - HYROX_MAX_EX_PER_STATION;
      return exs.slice(0, HYROX_MAX_EX_PER_STATION);
    }
    return exs;
  });
  if (trimmed > 0) {
    warnings.push(`Se descartaron ${trimmed} ejercicio(s) extra (máx 2 por estación)`);
  }

  // Completa hasta 8 estaciones
  while (stations.length < HYROX_STATIONS) {
    const n = stations.length + 1;
    stations.push([
      {
        nombre: `Ejercicio ${n}`,
        series_objetivo: 3,
        reps_objetivo: '10',
        cargas_referencia: null,
        notas: stationNote(n),
      } as unknown as T,
    ]);
  }

  // Reasigna bloque y orden, y notas con prefijo "Estación N"
  let orden = 1;
  const out: T[] = [];
  stations.forEach((exs, idx) => {
    const stationNum = idx + 1;
    exs.forEach((ex) => {
      const cleanedNotas = ex.notas
        ? ex.notas.replace(/^Estación\s+\d+\s*(—\s*)?/i, '').trim()
        : '';
      out.push({
        ...ex,
        bloque: stationNum,
        orden: orden++,
        notas: cleanedNotas ? `Estación ${stationNum} — ${cleanedNotas}` : `Estación ${stationNum}`,
      });
    });
  });

  return { exercises: out, warnings };
}

export function buildEmptyHyroxTemplate(): {
  nombre: string;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: null;
  notas: string;
  bloque: number;
  orden: number;
}[] {
  return Array.from({ length: HYROX_STATIONS }, (_, i) => ({
    nombre: `Ejercicio ${i + 1}`,
    series_objetivo: 3,
    reps_objetivo: '10',
    cargas_referencia: null,
    notas: stationNote(i + 1),
    bloque: i + 1,
    orden: i + 1,
  }));
}
