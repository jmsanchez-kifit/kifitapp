import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export function useExerciseOverrides() {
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
      .from('exercise_overrides')
      .select('exercise_id, nombre_custom')
      .eq('user_id', user.id);
    const map: Record<string, string> = {};
    (data ?? []).forEach((row: { exercise_id: string; nombre_custom: string }) => {
      map[row.exercise_id] = row.nombre_custom;
    });
    setOverrides(map);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const setOverride = useCallback(async (exerciseId: string, nombre: string) => {
    if (!user) return { error: new Error('No autenticado') };
    const trimmed = nombre.trim();
    if (!trimmed) return { error: new Error('Nombre vacío') };
    const { error } = await supabase
      .from('exercise_overrides')
      .upsert(
        { user_id: user.id, exercise_id: exerciseId, nombre_custom: trimmed },
        { onConflict: 'user_id,exercise_id' }
      );
    if (!error) {
      setOverrides(prev => ({ ...prev, [exerciseId]: trimmed }));
    }
    return { error };
  }, [user]);

  const clearOverride = useCallback(async (exerciseId: string) => {
    if (!user) return { error: new Error('No autenticado') };
    const { error } = await supabase
      .from('exercise_overrides')
      .delete()
      .eq('user_id', user.id)
      .eq('exercise_id', exerciseId);
    if (!error) {
      setOverrides(prev => {
        const next = { ...prev };
        delete next[exerciseId];
        return next;
      });
    }
    return { error };
  }, [user]);

  const getDisplayName = useCallback(
    (exerciseId: string, originalName: string) => overrides[exerciseId] ?? originalName,
    [overrides]
  );

  const isOverridden = useCallback(
    (exerciseId: string) => exerciseId in overrides,
    [overrides]
  );

  return { overrides, loading, setOverride, clearOverride, getDisplayName, isOverridden, refresh };
}
