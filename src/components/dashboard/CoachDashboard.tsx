import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Users, ClipboardList, Calendar, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CoachWellnessPanel } from '@/components/wellness/CoachWellnessPanel';
import { CoachTodayPlan } from '@/components/dashboard/CoachTodayPlan';

interface Group {
  id: string;
  nombre: string;
  member_count?: number;
}

export function CoachDashboard() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [totalAlumnos, setTotalAlumnos] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      // Get coach's groups
      const { data: groupsData } = await supabase
        .from('groups')
        .select('id, nombre');

      if (groupsData && groupsData.length > 0) {
        // Get member counts for each group
        const groupsWithCounts = await Promise.all(
          groupsData.map(async (group) => {
            const { count } = await supabase
              .from('group_members')
              .select('*', { count: 'exact', head: true })
              .eq('group_id', group.id);
            return { ...group, member_count: count || 0 };
          })
        );
        setGroups(groupsWithCounts);
        setTotalAlumnos(groupsWithCounts.reduce((acc, g) => acc + (g.member_count || 0), 0));
      }

      setLoading(false);
    };

    fetchData();
  }, [user]);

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
        <h1 className="font-display text-3xl font-bold">Panel Coach 🏋️</h1>
        <p className="text-muted-foreground mt-1">
          Gestiona tus clases y el progreso de tus alumnos
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Mis grupos</p>
              <p className="text-2xl font-bold mt-1">{groups.length}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <ClipboardList className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total alumnos</p>
              <p className="text-2xl font-bold mt-1">{totalAlumnos}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Users className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Semana actual</p>
              <p className="text-2xl font-bold mt-1">
                {new Date().toLocaleDateString('es-CL', { month: 'short', day: 'numeric' })}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Calendar className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>
      </div>

      {/* Groups list */}
      <div className="glass-card p-6">
        <h2 className="font-display text-xl font-semibold mb-4">Mis grupos</h2>
        {groups.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">
            No tienes grupos asignados aún
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groups.map((group) => (
              <div key={group.id} className="exercise-card">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">{group.nombre}</h3>
                    <p className="text-sm text-muted-foreground">
                      {group.member_count} {group.member_count === 1 ? 'alumno' : 'alumnos'}
                    </p>
                  </div>
                  <Users className="w-5 h-5 text-muted-foreground" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Today's plan */}
      <CoachTodayPlan />

      {/* Team Wellness */}
      <CoachWellnessPanel />

      {/* Quick actions */}
      <div className="glass-card p-6">
        <h2 className="font-display text-xl font-semibold mb-4">Acciones rápidas</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link to="/planificaciones">
            <Button variant="gym" className="w-full h-20 flex-col gap-2">
              <ClipboardList className="w-6 h-6" />
              <span>Gestionar planificaciones</span>
            </Button>
          </Link>
          <Link to="/alumnos">
            <Button variant="outline" className="w-full h-20 flex-col gap-2">
              <TrendingUp className="w-6 h-6" />
              <span>Ver progreso alumnos</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
