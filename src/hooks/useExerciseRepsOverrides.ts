import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export function useExerciseRepsOverrides() {
  const { user } = useAuth();
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setOverrides({});
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('exercise_reps_overrides')
      .select('exercise_id, reps')
      .eq('user_id', user.id);
    const map: Record<string, string> = {};
    (data ?? []).forEach((row: { exercise_id: string; reps: string }) => {
      map[row.exercise_id] = row.reps;
    });
    setOverrides(map);
    setLoading(false);
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const setReps = useCallback(async (exerciseId: string, reps: string) => {
    if (!user) return { error: new Error('No autenticado') };
    const trimmed = reps.trim();
    if (!trimmed) return clearReps(exerciseId);
    const { error } = await supabase
      .from('exercise_reps_overrides')
      .upsert({ user_id: user.id, exercise_id: exerciseId, reps: trimmed }, { onConflict: 'user_id,exercise_id' });
    if (!error) setOverrides(prev => ({ ...prev, [exerciseId]: trimmed }));
    return { error };
  }, [user]);

  const clearReps = useCallback(async (exerciseId: string) => {
    if (!user) return { error: new Error('No autenticado') };
    const { error } = await supabase
      .from('exercise_reps_overrides')
      .delete()
      .eq('user_id', user.id)
      .eq('exercise_id', exerciseId);
    if (!error) setOverrides(prev => { const n = { ...prev }; delete n[exerciseId]; return n; });
    return { error };
  }, [user]);

  const getReps = useCallback((exerciseId: string, fallback: string) => overrides[exerciseId] ?? fallback, [overrides]);
  const isOverridden = useCallback((exerciseId: string) => exerciseId in overrides, [overrides]);

  return { overrides, loading, setReps, clearReps, getReps, isOverridden, refresh };
}
