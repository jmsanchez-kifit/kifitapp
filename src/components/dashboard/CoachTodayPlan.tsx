import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Dumbbell, Edit, Save, X, Layers, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { cn, toLocalDateString, getMonday } from '@/lib/utils';
import { getDefaultBlockName } from '@/hooks/useGroupBlockNames';

interface Exercise {
  id: string;
  nombre: string;
  orden: number;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string | null;
  notas: string | null;
  bloque: number;
}

interface GroupPlan {
  groupId: string;
  groupName: string;
  planId: string;
  exercises: Exercise[];
  blockNames: Record<number, string>;
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function CoachTodayPlan() {
  const { user, role } = useAuth();
  const [groupPlans, setGroupPlans] = useState<GroupPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const today = new Date();
  const dayOfWeek = today.getDay(); // 0=Sun, 1=Mon...6=Sat
  const todayDayNum = dayOfWeek >= 1 && dayOfWeek <= 6 ? dayOfWeek : null;
  const monday = getMonday(today);
  const weekStart = toLocalDateString(monday);

  useEffect(() => {
    if (!user || !todayDayNum) return;

    const fetchTodayPlans = async () => {
      let groups: { id: string; nombre: string }[] | null = null;

      if (role === 'admin') {
        const { data } = await supabase.from('groups').select('id, nombre');
        groups = data ?? [];
      } else {
        // Coach: only groups where user is a member OR is the coach
        const [memberRes, coachRes] = await Promise.all([
          supabase
            .from('group_members')
            .select('group_id, groups(id, nombre)')
            .eq('user_id', user.id),
          supabase.from('groups').select('id, nombre').eq('coach_id', user.id),
        ]);
        const map = new Map<string, { id: string; nombre: string }>();
        memberRes.data?.forEach((row: any) => {
          const g = row.groups;
          if (g?.id) map.set(g.id, { id: g.id, nombre: g.nombre });
        });
        coachRes.data?.forEach((g) => map.set(g.id, g));
        groups = Array.from(map.values());
      }

      if (!groups || groups.length === 0) {
        setLoading(false);
        return;
      }


      const plans: GroupPlan[] = [];

      for (const group of groups) {
        const { data: weeklyPlans } = await supabase
          .from('weekly_plans')
          .select(`
            id, dia, notas,
            exercises(id, nombre, orden, series_objetivo, reps_objetivo, cargas_referencia, notas, bloque)
          `)
          .eq('group_id', group.id)
          .eq('semana', weekStart)
          .eq('dia', todayDayNum);

        const plan = weeklyPlans?.find(p => Array.isArray(p.exercises) && p.exercises.length > 0);
        if (plan) {
          const { data: blockNamesData } = await supabase
            .from('group_block_names')
            .select('bloque, nombre')
            .eq('group_id', group.id);
          const blockNames: Record<number, string> = {};
          blockNamesData?.forEach((row: { bloque: number; nombre: string }) => {
            blockNames[row.bloque] = row.nombre;
          });
          plans.push({
            groupId: group.id,
            groupName: group.nombre,
            planId: plan.id,
            exercises: (plan.exercises as Exercise[]).sort((a, b) => a.orden - b.orden),
            blockNames,
          });
        }
      }

      setGroupPlans(plans);
      setLoading(false);
    };

    fetchTodayPlans();
  }, [user, role, todayDayNum, weekStart]);

  const handleEditExercise = (exercise: Exercise) => {
    setEditingExercise({ ...exercise });
    setIsEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingExercise || !editingExercise.nombre.trim()) {
      toast.error('El nombre es requerido');
      return;
    }

    const { error } = await supabase
      .from('exercises')
      .update({
        nombre: editingExercise.nombre,
        series_objetivo: editingExercise.series_objetivo,
        reps_objetivo: editingExercise.reps_objetivo,
        cargas_referencia: editingExercise.cargas_referencia || null,
        notas: editingExercise.notas || null,
      })
      .eq('id', editingExercise.id);

    if (error) {
      toast.error('Error al actualizar');
      return;
    }

    setGroupPlans(prev =>
      prev.map(gp => ({
        ...gp,
        exercises: gp.exercises.map(e =>
          e.id === editingExercise.id ? { ...editingExercise } : e
        ),
      }))
    );

    toast.success('Ejercicio actualizado');
    setIsEditDialogOpen(false);
    setEditingExercise(null);
  };

  if (!todayDayNum) {
    return (
      <div className="glass-card p-6">
        <h2 className="font-display text-xl font-semibold mb-2 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          Planificación de hoy
        </h2>
        <p className="text-muted-foreground text-center py-4">
          Hoy es domingo — no hay planificación programada 🏖️
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="glass-card p-6">
        <h2 className="font-display text-xl font-semibold mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          Planificación de hoy
        </h2>
        <div className="flex items-center justify-center h-24">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
        </div>
      </div>
    );
  }

  const groupedByBlock = (exercises: Exercise[]) => {
    const blocks = new Map<number, Exercise[]>();
    for (const ex of exercises) {
      if (!blocks.has(ex.bloque)) blocks.set(ex.bloque, []);
      blocks.get(ex.bloque)!.push(ex);
    }
    return Array.from(blocks.entries()).sort((a, b) => a[0] - b[0]);
  };

  return (
    <>
      <div className="glass-card p-6">
        <h2 className="font-display text-xl font-semibold mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          Planificación de hoy — {DAYS[todayDayNum - 1]}
        </h2>

        {groupPlans.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Dumbbell className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p>No hay ejercicios programados para hoy en tus grupos</p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupPlans.map((gp) => (
              <div key={gp.groupId}>
                <h3 className="font-semibold text-lg mb-3">{gp.groupName}</h3>
                <div className="space-y-4">
                  {groupedByBlock(gp.exercises).map(([bloqueNum, exercises]) => (
                    <div key={bloqueNum} className="border-2 border-primary/20 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Layers className="w-4 h-4 text-primary" />
                        <span className="text-sm font-semibold text-primary">
                          {exercises[0]?.notas?.startsWith('Estación') ? `Estación ${bloqueNum}` : (gp.blockNames[bloqueNum] ?? getDefaultBlockName(bloqueNum))}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {exercises.map((exercise) => (
                          <div
                            key={exercise.id}
                            className="exercise-card flex items-center justify-between"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center font-bold text-primary text-sm">
                                {exercise.orden}
                              </div>
                              <div>
                                <p className="font-semibold">{exercise.nombre}</p>
                                <p className="text-sm text-muted-foreground">
                                  {exercise.series_objetivo}×{exercise.reps_objetivo}
                                  {exercise.cargas_referencia && ` @ ${exercise.cargas_referencia}`}
                                </p>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditExercise(exercise)}
                              className="h-8 w-8"
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit exercise dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar ejercicio</DialogTitle>
            <DialogDescription>Modificá los datos del ejercicio para la clase de hoy</DialogDescription>
          </DialogHeader>
          {editingExercise && (
            <div className="space-y-4 pt-2">
              <div>
                <label className="text-sm font-medium">Nombre</label>
                <Input
                  value={editingExercise.nombre}
                  onChange={(e) => setEditingExercise({ ...editingExercise, nombre: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Series</label>
                  <Input
                    type="number"
                    value={editingExercise.series_objetivo}
                    onChange={(e) =>
                      setEditingExercise({ ...editingExercise, series_objetivo: parseInt(e.target.value) || 1 })
                    }
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Reps</label>
                  <Input
                    value={editingExercise.reps_objetivo}
                    onChange={(e) => setEditingExercise({ ...editingExercise, reps_objetivo: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Carga referencia</label>
                <Input
                  value={editingExercise.cargas_referencia || ''}
                  onChange={(e) => setEditingExercise({ ...editingExercise, cargas_referencia: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Notas</label>
                <Input
                  value={editingExercise.notas || ''}
                  onChange={(e) => setEditingExercise({ ...editingExercise, notas: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                  <X className="w-4 h-4 mr-1" /> Cancelar
                </Button>
                <Button variant="gym" onClick={handleSaveEdit}>
                  <Save className="w-4 h-4 mr-1" /> Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
