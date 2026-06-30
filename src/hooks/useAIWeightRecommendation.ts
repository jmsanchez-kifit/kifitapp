import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface ExerciseInput {
  id: string;
  nombre: string;
  series_objetivo: number;
  reps_objetivo: string;
}

export interface AIWeightRecommendation {
  weight: number;
  explanation: string;
}

export function useAIWeightRecommendation(
  exercises: ExerciseInput[],
  groupId: string | null
): Record<string, AIWeightRecommendation> {
  const { data } = useQuery({
    queryKey: ['ai-weight-recommendation', groupId, exercises.map((e) => e.id).join(',')],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('recommend-weight', {
        body: {
          group_id: groupId,
          exercises: exercises.map((e) => ({
            exercise_id: e.id,
            exercise_name: e.nombre,
            series_objetivo: e.series_objetivo,
            reps_objetivo: e.reps_objetivo,
          })),
        },
      });
      if (error) throw error;
      return (data?.recommendations ?? {}) as Record<string, AIWeightRecommendation>;
    },
    enabled: !!groupId && exercises.length > 0,
    staleTime: Infinity,
    retry: false,
  });

  return data ?? {};
}
