import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { normalizeExerciseName } from '@/lib/movementPatterns';

export interface RecentMatch {
  dia: number;
  hace: 1 | 2;
}

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function dayLabel(dia: number): string {
  return DAY_NAMES[dia - 1] || `Día ${dia}`;
}

/**
 * Devuelve un mapa de nombres normalizados de ejercicios usados en
 * el día anterior y dos días anteriores (cruza a la semana previa si dia===1).
 * Sirve para alertar cuando un ejercicio se repite muy seguido.
 */
export function useRecentGroupExercises(
  groupId: string | null | undefined,
  semana: string | null | undefined,
  dia: number | null | undefined
) {
  const [matches, setMatches] = useState<Map<string, RecentMatch>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!groupId || !semana || !dia) {
      setMatches(new Map());
      return;
    }

    const load = async () => {
      setLoading(true);

      // Calcular pares (semana, dia) de los 2 días anteriores
      const targets: { semana: string; dia: number; hace: 1 | 2 }[] = [];

      const subDay = (s: string, days: number) => {
        const d = new Date(s + 'T00:00:00');
        d.setDate(d.getDate() - days);
        return d.toISOString().split('T')[0];
      };

      // Sistema Lun-Sáb (1..6). Si dia=1 → ambos previos en semana anterior (sáb=6, vie=5)
      // Si dia=2 → previo en misma semana (1), y -2 en semana anterior (6)
      if (dia === 1) {
        targets.push({ semana: subDay(semana, 7), dia: 6, hace: 1 });
        targets.push({ semana: subDay(semana, 7), dia: 5, hace: 2 });
      } else if (dia === 2) {
        targets.push({ semana, dia: 1, hace: 1 });
        targets.push({ semana: subDay(semana, 7), dia: 6, hace: 2 });
      } else {
        targets.push({ semana, dia: dia - 1, hace: 1 });
        targets.push({ semana, dia: dia - 2, hace: 2 });
      }

      const orFilter = targets
        .map((t) => `and(semana.eq.${t.semana},dia.eq.${t.dia})`)
        .join(',');

      const { data: plans } = await supabase
        .from('weekly_plans')
        .select('id, semana, dia, exercises(nombre)')
        .eq('group_id', groupId)
        .or(orFilter);

      const map = new Map<string, RecentMatch>();
      if (plans) {
        for (const plan of plans as any[]) {
          const t = targets.find(
            (x) => x.semana === plan.semana && x.dia === plan.dia
          );
          if (!t) continue;
          for (const ex of plan.exercises || []) {
            const key = normalizeExerciseName(ex.nombre);
            if (!key) continue;
            const existing = map.get(key);
            // Quedarnos con el más reciente (hace=1 prevalece)
            if (!existing || existing.hace > t.hace) {
              map.set(key, { dia: t.dia, hace: t.hace });
            }
          }
        }
      }
      setMatches(map);
      setLoading(false);
    };

    load();
  }, [groupId, semana, dia]);

  return { matches, loading };
}
