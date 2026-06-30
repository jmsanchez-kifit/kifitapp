import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { ClipboardList, Plus, Edit, Trash2, Save, X, Layers, Settings, Pencil, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { ManualDayEditor } from '@/components/planificacion/ManualDayEditor';
import { useGroupBlockNames } from '@/hooks/useGroupBlockNames';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { cn, toLocalDateString, getMonday } from '@/lib/utils';
import { MACRO_PHASES, getCurrentPhase, getCurrentMacroNumber } from '@/lib/macrocycleUtils';
import { HyroxDayEditor } from '@/components/planificacion/HyroxDayEditor';
import { isHyroxDay } from '@/lib/hyroxUtils';

interface Group {
  id: string;
  nombre: string;
}

interface Exercise {
  id: string;
  nombre: string;
  orden: number;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string | null;
  notas: string | null;
  bloque: number;
  isNew?: boolean;
}

interface BlockExerciseForm {
  nombre: string;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string;
  notas: string;
}

interface DayPlan {
  id: string;
  dia: number;
  notas: string | null;
  exercises: Exercise[];
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const emptyExerciseForm = (): BlockExerciseForm => ({
  nombre: '',
  series_objetivo: 3,
  reps_objetivo: '10',
  cargas_referencia: '',
  notas: '',
});

export default function Planificaciones() {
  const { user, role } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [weekPlans, setWeekPlans] = useState<DayPlan[]>([]);
  const [selectedDay, setSelectedDay] = useState(1);
  const [loading, setLoading] = useState(true);
  
  // Block dialog state
  const [isBlockDialogOpen, setIsBlockDialogOpen] = useState(false);
  const [blockExercises, setBlockExercises] = useState<BlockExerciseForm[]>([emptyExerciseForm()]);
  
  // Edit single exercise dialog
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  // Macro cycle config state
  const [isMacroConfigOpen, setIsMacroConfigOpen] = useState(false);
  const [programStartDate, setProgramStartDate] = useState('');
  const [phaseOverride, setPhaseOverride] = useState<string>('auto');
  const [savingConfig, setSavingConfig] = useState(false);

  // Block name editing
  const { getName: getBlockName, saveName: saveBlockName } = useGroupBlockNames(selectedGroup);
  const [editingBlockNum, setEditingBlockNum] = useState<number | null>(null);
  const [blockNameDraft, setBlockNameDraft] = useState('');
  const [isManualEditorOpen, setIsManualEditorOpen] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState<string>(toLocalDateString(getMonday()));

  const handleStartEditBlockName = (bloqueNum: number) => {
    setEditingBlockNum(bloqueNum);
    setBlockNameDraft(getBlockName(bloqueNum));
  };

  const handleSaveBlockName = async () => {
    if (editingBlockNum == null) return;
    const { error } = await saveBlockName(editingBlockNum, blockNameDraft);
    if (error) {
      toast.error('Error al guardar nombre');
      return;
    }
    toast.success('Nombre actualizado');
    setEditingBlockNum(null);
  };

  useEffect(() => {
    if (!user) return;

    const fetchGroups = async () => {
      const { data } = await supabase.from('groups').select('id, nombre');
      if (data && data.length > 0) {
        setGroups(data);
        setSelectedGroup(data[0].id);
      }
      setLoading(false);
    };

    fetchGroups();
  }, [user, role]);

  const shiftWeek = (days: number) => {
    const [y, m, d] = selectedWeek.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + days);
    setSelectedWeek(dt.toISOString().slice(0, 10));
  };

  const weekLabel = () => {
    const currentMonday = toLocalDateString(getMonday());
    if (selectedWeek === currentMonday) return 'Semana actual';
    const [y, m, d] = selectedWeek.split('-').map(Number);
    const satDt = new Date(Date.UTC(y, m - 1, d + 5));
    return `${d}/${m} – ${satDt.getUTCDate()}/${satDt.getUTCMonth() + 1}`;
  };

  const fetchPlans = async (weekStart?: string) => {
    if (!selectedGroup) return;
    const week = weekStart ?? selectedWeek;

    const { data: plans } = await supabase
      .from('weekly_plans')
      .select(`
        id, dia, notas,
        exercises(id, nombre, orden, series_objetivo, reps_objetivo, cargas_referencia, notas, bloque)
      `)
      .eq('group_id', selectedGroup)
      .eq('semana', week);

    if (plans) {
      const typedPlans = plans.map((plan) => ({
        ...plan,
        exercises: (plan.exercises as Exercise[]).sort((a, b) => a.orden - b.orden),
      }));
      setWeekPlans(typedPlans);
    } else {
      setWeekPlans([]);
    }
  };

  useEffect(() => {
    if (!selectedGroup) return;

    const fetchConfig = async () => {
      const { data: config } = await supabase
        .from('group_training_config')
        .select('program_start_date, current_phase_override')
        .eq('group_id', selectedGroup)
        .maybeSingle();

      if (config) {
        setProgramStartDate(config.program_start_date);
        setPhaseOverride(config.current_phase_override || 'auto');
      } else {
        setProgramStartDate('');
        setPhaseOverride('auto');
      }
    };

    fetchConfig();
  }, [selectedGroup]);

  useEffect(() => {
    if (!selectedGroup) return;
    fetchPlans(selectedWeek);
  }, [selectedGroup, selectedWeek]); // eslint-disable-line

  const currentPlan = weekPlans.find((p) => p.dia === selectedDay);

  const createOrGetPlan = async () => {
    if (!selectedGroup) return null;

    let plan = weekPlans.find((p) => p.dia === selectedDay);
    if (!plan) {
      const { data, error } = await supabase
        .from('weekly_plans')
        .insert({ group_id: selectedGroup, semana: selectedWeek, dia: selectedDay })
        .select()
        .single();

      if (error) {
        toast.error('Error al crear el plan');
        return null;
      }
      plan = { ...data, exercises: [] };
      setWeekPlans([...weekPlans, plan]);
    }
    return plan;
  };

  // Get next block number
  const getNextBlockNumber = () => {
    if (!currentPlan || currentPlan.exercises.length === 0) return 1;
    return Math.max(...currentPlan.exercises.map(e => e.bloque)) + 1;
  };

  // Add block dialog
  const handleOpenAddBlock = () => {
    setBlockExercises([emptyExerciseForm()]);
    setIsBlockDialogOpen(true);
  };

  const addExerciseToBlock = () => {
    if (blockExercises.length >= 4) {
      toast.error('Máximo 4 ejercicios por bloque');
      return;
    }
    setBlockExercises([...blockExercises, emptyExerciseForm()]);
  };

  const removeExerciseFromBlock = (index: number) => {
    if (blockExercises.length <= 1) return;
    setBlockExercises(blockExercises.filter((_, i) => i !== index));
  };

  const updateBlockExercise = (index: number, field: keyof BlockExerciseForm, value: string | number) => {
    setBlockExercises(prev => prev.map((ex, i) => i === index ? { ...ex, [field]: value } : ex));
  };

  const handleSaveBlock = async () => {
    const validExercises = blockExercises.filter(e => e.nombre.trim());
    if (validExercises.length === 0) {
      toast.error('Agrega al menos un ejercicio con nombre');
      return;
    }

    const plan = await createOrGetPlan();
    if (!plan) return;

    const bloqueNum = getNextBlockNumber();
    const startOrden = (currentPlan?.exercises.length || 0) + 1;

    const inserts = validExercises.map((ex, i) => ({
      weekly_plan_id: plan.id,
      nombre: ex.nombre,
      orden: startOrden + i,
      series_objetivo: ex.series_objetivo,
      reps_objetivo: ex.reps_objetivo,
      cargas_referencia: ex.cargas_referencia || null,
      notas: ex.notas || null,
      bloque: bloqueNum,
    }));

    const { data, error } = await supabase
      .from('exercises')
      .insert(inserts)
      .select();

    if (error) {
      toast.error('Error al guardar el bloque');
      return;
    }

    setWeekPlans(prev => prev.map(p => {
      if (p.id === plan.id) {
        return { ...p, exercises: [...p.exercises, ...(data as Exercise[])] };
      }
      return p;
    }));

    toast.success(`Bloque con ${validExercises.length} ejercicio(s) creado`);
    setIsBlockDialogOpen(false);
  };

  // Edit individual exercise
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

    setWeekPlans(prev => prev.map(p => ({
      ...p,
      exercises: p.exercises.map(e =>
        e.id === editingExercise.id ? { ...editingExercise } : e
      ),
    })));

    toast.success('Ejercicio actualizado');
    setIsEditDialogOpen(false);
    setEditingExercise(null);
  };

  const handleDeleteExercise = async (exerciseId: string) => {
    const { error } = await supabase.from('exercises').delete().eq('id', exerciseId);
    if (error) {
      toast.error('Error al eliminar');
      return;
    }
    setWeekPlans(prev => prev.map(p => ({
      ...p,
      exercises: p.exercises.filter(e => e.id !== exerciseId),
    })));
    toast.success('Ejercicio eliminado');
  };

  const handleDeleteBlock = async (bloqueNum: number) => {
    if (!currentPlan) return;
    const blockExs = currentPlan.exercises.filter(e => e.bloque === bloqueNum);
    const ids = blockExs.map(e => e.id);

    const { error } = await supabase.from('exercises').delete().in('id', ids);
    if (error) {
      toast.error('Error al eliminar bloque');
      return;
    }

    setWeekPlans(prev => prev.map(p => ({
      ...p,
      exercises: p.exercises.filter(e => !ids.includes(e.id)),
    })));
    toast.success('Bloque eliminado');
  };

  const handleSaveMacroConfig = async () => {
    if (!selectedGroup || !programStartDate) {
      toast.error('Selecciona una fecha de inicio');
      return;
    }
    setSavingConfig(true);
    const { error } = await supabase
      .from('group_training_config')
      .upsert({
        group_id: selectedGroup,
        program_start_date: programStartDate,
        current_phase_override: phaseOverride === 'auto' ? null : phaseOverride,
      }, { onConflict: 'group_id' });

    if (error) {
      toast.error('Error al guardar configuración');
      console.error(error);
    } else {
      toast.success('Configuración de macrociclo guardada');
      setIsMacroConfigOpen(false);
    }
    setSavingConfig(false);
  };

  // Group exercises by block
  const groupedByBlock = () => {
    if (!currentPlan) return [];
    const blocks = new Map<number, Exercise[]>();
    for (const ex of currentPlan.exercises) {
      if (!blocks.has(ex.bloque)) blocks.set(ex.bloque, []);
      blocks.get(ex.bloque)!.push(ex);
    }
    return Array.from(blocks.entries()).sort((a, b) => a[0] - b[0]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const blocks = groupedByBlock();

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-3">
            <ClipboardList className="w-8 h-8 text-primary" />
            Planificaciones
          </h1>
          <p className="text-muted-foreground mt-1">
            Gestiona las planificaciones de tus grupos
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Week navigation */}
          <div className="flex items-center gap-1 border border-border rounded-lg px-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => shiftWeek(-7)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-sm font-medium min-w-[110px] text-center select-none">
              {weekLabel()}
            </span>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => shiftWeek(7)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
            {selectedWeek !== toLocalDateString(getMonday()) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setSelectedWeek(toLocalDateString(getMonday()))}
              >
                Hoy
              </Button>
            )}
          </div>
          <Button
            variant="outline"
            onClick={() => setIsManualEditorOpen(true)}
            disabled={!selectedGroup}
            className="gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Editor manual
          </Button>
          <Button variant="outline" size="icon" onClick={() => setIsMacroConfigOpen(true)} title="Configurar macrociclo">
            <Settings className="w-4 h-4" />
          </Button>
          <Select value={selectedGroup} onValueChange={setSelectedGroup}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Selecciona grupo" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((group) => (
                <SelectItem key={group.id} value={group.id}>{group.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Current phase indicator */}
      {programStartDate && (
        <div className="flex items-center justify-between p-3 rounded-xl border-2 border-primary/20 bg-primary/5">
          <div className="flex items-center gap-3">
            <span className={cn('font-semibold text-sm', getCurrentPhase(programStartDate).color)}>
              Macro {getCurrentMacroNumber(programStartDate)} — {phaseOverride !== 'auto' ? phaseOverride : getCurrentPhase(programStartDate).name}
            </span>
          </div>
          <span className="text-sm font-mono font-semibold text-primary">
            {phaseOverride !== 'auto'
              ? MACRO_PHASES.find(p => p.name === phaseOverride)?.repRange
              : getCurrentPhase(programStartDate).repRange}
          </span>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <ClipboardList className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Sin grupos asignados</h2>
          <p className="text-muted-foreground">No tienes grupos para gestionar aún</p>
        </div>
      ) : (
        <>
          {/* Day tabs */}
          <div className="flex flex-wrap gap-2">
            {DAYS.map((day, index) => (
              <button
                key={day}
                onClick={() => setSelectedDay(index + 1)}
                className={cn('day-tab', selectedDay === index + 1 ? 'active' : '')}
              >
                {day}
              </button>
            ))}
          </div>

          {/* Blocks */}
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-xl font-semibold">{DAYS[selectedDay - 1]}</h2>
                {isHyroxDay(selectedDay) && (
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-500 text-xs font-bold tracking-wider">
                    HYROX
                  </span>
                )}
              </div>
              {!isHyroxDay(selectedDay) && (
                <Button variant="gym" onClick={handleOpenAddBlock}>
                  <Plus className="w-4 h-4 mr-2" />
                  Agregar bloque
                </Button>
              )}
            </div>

            {isHyroxDay(selectedDay) ? (
              <HyroxDayEditor
                groupId={selectedGroup}
                weekStart={toLocalDateString(getMonday())}
                planId={currentPlan?.id ?? null}
                exercises={(currentPlan?.exercises ?? []) as any}
                onChanged={() => fetchPlans(selectedWeek)}
              />
            ) : blocks.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Layers className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No hay ejercicios programados para este día</p>
                <Button variant="outline" className="mt-4" onClick={handleOpenAddBlock}>
                  <Plus className="w-4 h-4 mr-2" />
                  Agregar primer bloque
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                {blocks.map(([bloqueNum, exercises]) => (
                  <div
                    key={bloqueNum}
                    className="border-2 border-primary/20 rounded-xl p-4 relative"
                  >
                    {/* Block header */}
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <Layers className="w-5 h-5 text-primary shrink-0" />
                        {editingBlockNum === bloqueNum ? (
                          <div className="flex items-center gap-2 flex-1">
                            <Input
                              value={blockNameDraft}
                              onChange={(e) => setBlockNameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveBlockName();
                                if (e.key === 'Escape') setEditingBlockNum(null);
                              }}
                              autoFocus
                              className="h-8 max-w-xs"
                            />
                            <Button size="sm" variant="gym" onClick={handleSaveBlockName}>
                              <Save className="w-3 h-3" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingBlockNum(null)}>
                              <X className="w-3 h-3" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <span className="font-display font-semibold text-primary truncate">
                              {exercises[0]?.notas?.startsWith('Estación')
                                ? `Estación ${bloqueNum}`
                                : `${getBlockName(bloqueNum)} (Bloque ${bloqueNum})`}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={() => handleStartEditBlockName(bloqueNum)}
                              title="Editar nombre del bloque"
                            >
                              <Pencil className="w-3 h-3" />
                            </Button>
                            <span className="text-xs text-muted-foreground">
                              ({exercises.length} ejercicio{exercises.length > 1 ? 's' : ''})
                            </span>
                          </>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteBlock(bloqueNum)}
                        className="text-destructive hover:text-destructive shrink-0"
                      >
                        <Trash2 className="w-4 h-4 mr-1" />
                        Eliminar
                      </Button>
                    </div>

                    {/* Exercises in block */}
                    <div className="space-y-2">
                      {exercises.map((exercise) => (
                        <div
                          key={exercise.id}
                          className="exercise-card flex items-center justify-between"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center font-bold text-primary text-sm">
                              {exercise.orden}
                            </div>
                            <div>
                              <h3 className="font-semibold">{exercise.nombre}</h3>
                              <p className="text-sm text-muted-foreground">
                                {exercise.series_objetivo}×{exercise.reps_objetivo}
                                {exercise.cargas_referencia && ` @ ${exercise.cargas_referencia}`}
                              </p>
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => handleEditExercise(exercise)}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDeleteExercise(exercise.id)}>
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Block Dialog */}
      <Dialog open={isBlockDialogOpen} onOpenChange={setIsBlockDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              Agregar bloque
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {blockExercises.map((ex, i) => (
              <div key={i} className="border border-border rounded-lg p-4 space-y-3 relative">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-primary">Ejercicio {i + 1}</span>
                  {blockExercises.length > 1 && (
                    <Button variant="ghost" size="sm" onClick={() => removeExerciseFromBlock(i)}>
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
                <Input
                  value={ex.nombre}
                  onChange={(e) => updateBlockExercise(i, 'nombre', e.target.value)}
                  placeholder="Nombre del ejercicio *"
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground">Series</label>
                    <Input
                      type="number"
                      value={ex.series_objetivo}
                      onChange={(e) => updateBlockExercise(i, 'series_objetivo', parseInt(e.target.value) || 1)}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Reps</label>
                    <Input
                      value={ex.reps_objetivo}
                      onChange={(e) => updateBlockExercise(i, 'reps_objetivo', e.target.value)}
                      placeholder="8-10"
                    />
                  </div>
                </div>
                <Input
                  value={ex.cargas_referencia}
                  onChange={(e) => updateBlockExercise(i, 'cargas_referencia', e.target.value)}
                  placeholder="Carga referencia (ej: 60% RM)"
                />
                <Input
                  value={ex.notas}
                  onChange={(e) => updateBlockExercise(i, 'notas', e.target.value)}
                  placeholder="Notas (opcional)"
                />
              </div>
            ))}

            {blockExercises.length < 4 && (
              <Button variant="outline" className="w-full" onClick={addExerciseToBlock}>
                <Plus className="w-4 h-4 mr-2" />
                Agregar ejercicio al bloque
              </Button>
            )}

            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => setIsBlockDialogOpen(false)}>
                Cancelar
              </Button>
              <Button variant="gym" onClick={handleSaveBlock}>
                <Save className="w-4 h-4 mr-2" />
                Guardar bloque
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Exercise Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar ejercicio</DialogTitle>
          </DialogHeader>
          {editingExercise && (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Nombre *</label>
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
                    onChange={(e) => setEditingExercise({ ...editingExercise, series_objetivo: parseInt(e.target.value) || 1 })}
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
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancelar</Button>
                <Button variant="gym" onClick={handleSaveEdit}>
                  <Save className="w-4 h-4 mr-2" />
                  Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Macro Cycle Config Dialog */}
      <Dialog open={isMacroConfigOpen} onOpenChange={setIsMacroConfigOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              Configurar Macrociclo
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Fecha de inicio del programa</label>
              <Input
                type="date"
                value={programStartDate}
                onChange={(e) => setProgramStartDate(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                El sistema calculará automáticamente la fase actual (ciclos de 5 semanas)
              </p>
            </div>

            <div>
              <label className="text-sm font-medium">Fase actual</label>
              <Select value={phaseOverride} onValueChange={setPhaseOverride}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">
                    Automático {programStartDate ? `(${getCurrentPhase(programStartDate).name})` : ''}
                  </SelectItem>
                  {MACRO_PHASES.map((phase) => (
                    <SelectItem key={phase.name} value={phase.name}>
                      {phase.name} — {phase.repRange}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                Usa "Automático" o selecciona manualmente la fase para este grupo
              </p>
            </div>

            {programStartDate && (
              <div className="p-3 rounded-lg bg-muted text-sm space-y-1">
                <p><strong>Ciclo de 5 semanas:</strong></p>
                {MACRO_PHASES.map((p, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className={cn('text-xs', p.color)}>Semana {i + 1}: {p.name}</span>
                    <span className="text-xs font-mono text-muted-foreground">{p.repRange}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setIsMacroConfigOpen(false)}>Cancelar</Button>
              <Button variant="gym" onClick={handleSaveMacroConfig} disabled={savingConfig}>
                <Save className="w-4 h-4 mr-2" />
                {savingConfig ? 'Guardando...' : 'Guardar'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ManualDayEditor
        open={isManualEditorOpen}
        onOpenChange={setIsManualEditorOpen}
        groupId={selectedGroup}
        onSaved={() => fetchPlans(selectedWeek)}
      />
    </div>
  );
}
