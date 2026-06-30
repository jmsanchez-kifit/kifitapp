import { supabase } from '@/integrations/supabase/client';

export interface UserExerciseMaxes {
  maxKg: Record<string, number>;
  max1RM: Record<string, number>;
  fechas: string[];
}

const PAGE_SIZE = 1000;

/**
 * Trae TODOS los exercise_logs del usuario (paginado, sin límite artificial)
 * y calcula:
 *  - maxKg: peso máximo real por exercise_id
 *  - max1RM: 1RM Epley máximo por exercise_id (peso * (1 + reps/30))
 *  - fechas: lista ordenada de fechas únicas con registros
 */
export async function fetchUserExerciseMaxes(userId: string): Promise<UserExerciseMaxes> {
  const maxKg: Record<string, number> = {};
  const max1RM: Record<string, number> = {};
  const fechasSet = new Set<string>();

  let from = 0;
  // Paginamos hasta agotar
  // (cada bloque de 1000 filas)
  while (true) {
    const { data, error } = await supabase
      .from('exercise_logs')
      .select('exercise_id, peso_real, reps_reales, fecha')
      .eq('user_id', userId)
      .order('fecha', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error('fetchUserExerciseMaxes error', error);
      break;
    }
    if (!data || data.length === 0) break;

    for (const l of data) {
      if (l.fecha) fechasSet.add(l.fecha);
      if (l.peso_real != null) {
        const peso = Number(l.peso_real);
        const cur = maxKg[l.exercise_id];
        if (cur == null || peso > cur) maxKg[l.exercise_id] = peso;
        if (l.reps_reales) {
          const rm = peso * (1 + Number(l.reps_reales) / 30);
          const cur2 = max1RM[l.exercise_id];
          const rounded = Math.round(rm * 10) / 10;
          if (cur2 == null || rounded > cur2) max1RM[l.exercise_id] = rounded;
        }
      }
    }

    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return {
    maxKg,
    max1RM,
    fechas: Array.from(fechasSet).sort(),
  };
}
