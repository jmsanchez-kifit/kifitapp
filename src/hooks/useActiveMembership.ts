import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface ActiveMembership {
  plan_tipo: string;
  plan_fin: string;
  plan_inicio: string;
}

export function useActiveMembership() {
  const { user, role } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['active-membership', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_active_membership', {
        p_user_id: user!.id,
      });
      if (error) throw error;
      return (data as ActiveMembership[] | null)?.[0] ?? null;
    },
    enabled: !!user && role === 'alumno',
    staleTime: 5 * 60 * 1000,
  });

  if (role === 'coach' || role === 'admin') {
    return { hasAccess: true, membership: null as ActiveMembership | null, isLoading: false };
  }

  return {
    hasAccess: isLoading ? null : !!data,
    membership: data ?? null,
    isLoading,
  };
}
