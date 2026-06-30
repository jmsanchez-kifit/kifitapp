import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface LoadDistributionEntry {
  semana_numero: number;
  fase: string | null;
  porcentaje_carga: number; // 0..2 (ej. 0.75 = 75%)
  reps_default: string | null;
}

const WEEKS_PER_CYCLE = 5;

function diffWeeks(a: Date, b: Date) {
  return Math.floor((a.getTime() - b.getTime()) / (7 * 24 * 60 * 60 * 1000));
}

/**
 * Devuelve la distribución de carga para la semana actual del grupo.
 * Usa group_training_config.program_start_date para calcular la posición en el macrociclo.
 */
export function useGroupLoadForWeek(groupId: string | null, weekStart: string | null) {
  const [entry, setEntry] = useState<LoadDistributionEntry | null>(null);
  const [allEntries, setAllEntries] = useState<LoadDistributionEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    async function run() {
      if (!groupId || !weekStart) {
        setEntry(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const [{ data: dist }, { data: cfg }] = await Promise.all([
        supabase
          .from('group_load_distribution')
          .select('semana_numero, fase, porcentaje_carga, reps_default')
          .eq('group_id', groupId)
          .order('semana_numero', { ascending: true }),
        supabase
          .from('group_training_config')
          .select('program_start_date')
          .eq('group_id', groupId)
          .maybeSingle(),
      ]);

      if (cancel) return;
      const entries = (dist ?? []) as LoadDistributionEntry[];
      setAllEntries(entries);

      if (entries.length === 0) {
        setEntry(null);
        setLoading(false);
        return;
      }

      const startStr = cfg?.program_start_date ?? weekStart;
      const startDate = new Date(startStr + 'T00:00:00');
      const curDate = new Date(weekStart + 'T00:00:00');
      const wk = Math.max(0, diffWeeks(curDate, startDate));
      const semana = (wk % WEEKS_PER_CYCLE) + 1;
      const found = entries.find(e => e.semana_numero === semana) ?? null;
      setEntry(found);
      setLoading(false);
    }
    run();
    return () => { cancel = true; };
  }, [groupId, weekStart]);

  return { entry, allEntries, loading };
}
