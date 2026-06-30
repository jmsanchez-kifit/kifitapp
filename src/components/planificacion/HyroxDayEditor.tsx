import { useState, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Plus, Edit, Trash2, Save, Sparkles, Layers, Timer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  HYROX_STATIONS,
  HYROX_MAX_EX_PER_STATION,
  buildEmptyHyroxTemplate,
  stationNote,
} from '@/lib/hyroxUtils';

export interface HyroxExercise {
  id: string;
  nombre: string;
  orden: number;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string | null;
  notas: string | null;
  bloque: number;
}

interface Props {
  groupId: string;
  weekStart: string; // YYYY-MM-DD del lunes
  planId: string | null;
  exercises: HyroxExercise[];
  onChanged: () => Promise<void> | void;
}

interface DraftExercise {
  nombre: string;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string;
  notas: string;
  porTiempo: boolean;
}

const emptyDraft = (): DraftExercise => ({
  nombre: '',
  series_objetivo: 3,
  reps_objetivo: '10',
  cargas_referencia: '',
  notas: '',
  porTiempo: false,
});

// Detecta si reps_objetivo representa un tiempo (ej: "60s", "2min", "1:30")
const isTimeValue = (v: string) => /^\s*\d+\s*(s|seg|min|m|')\s*$|^\s*\d+:\d{2}\s*$/i.test(v || '');

const stripStationPrefix = (notas: string | null) =>
  (notas || '').replace(/^Estación\s+\d+\s*(—\s*)?/i, '').trim();

export function HyroxDayEditor({ groupId, weekStart, planId, exercises, onChanged }: Props) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{
    stationNum: number;
    exerciseId: string | null;
    draft: DraftExercise;
  } | null>(null);

  // Agrupa por estación
  const stations = useMemo(() => {
    const map = new Map<number, HyroxExercise[]>();
    for (const ex of exercises) {
      if (!map.has(ex.bloque)) map.set(ex.bloque, []);
      map.get(ex.bloque)!.push(ex);
    }
    return Array.from({ length: HYROX_STATIONS }, (_, i) => {
      const num = i + 1;
      const exs = (map.get(num) || []).sort((a, b) => a.orden - b.orden);
      return { num, exs };
    });
  }, [exercises]);

  const ensurePlan = async (): Promise<string | null> => {
    if (planId) return planId;
    const { data, error } = await supabase
      .from('weekly_plans')
      .insert({ group_id: groupId, semana: weekStart, dia: 3 })
      .select('id')
      .single();
    if (error || !data) {
      toast.error('No se pudo crear el plan del miércoles');
      return null;
    }
    return data.id;
  };

  const handleInitTemplate = async () => {
    setBusy(true);
    const pid = await ensurePlan();
    if (!pid) { setBusy(false); return; }
    const tpl = buildEmptyHyroxTemplate().map((ex) => ({
      weekly_plan_id: pid,
      nombre: ex.nombre,
      orden: ex.orden,
      series_objetivo: ex.series_objetivo,
      reps_objetivo: ex.reps_objetivo,
      cargas_referencia: ex.cargas_referencia,
      notas: ex.notas,
      bloque: ex.bloque,
    }));
    const { error } = await supabase.from('exercises').insert(tpl);
    if (error) {
      toast.error('Error al crear plantilla Hyrox');
    } else {
      toast.success('Plantilla Hyrox creada (8 estaciones)');
      await onChanged();
    }
    setBusy(false);
  };

  const handleOpenAdd = (stationNum: number) => {
    setEditing({ stationNum, exerciseId: null, draft: emptyDraft() });
  };

  const handleOpenEdit = (stationNum: number, ex: HyroxExercise) => {
    setEditing({
      stationNum,
      exerciseId: ex.id,
      draft: {
        nombre: ex.nombre,
        series_objetivo: ex.series_objetivo,
        reps_objetivo: ex.reps_objetivo,
        cargas_referencia: ex.cargas_referencia || '',
        notas: stripStationPrefix(ex.notas),
        porTiempo: isTimeValue(ex.reps_objetivo),
      },
    });
  };

  const handleSaveDraft = async () => {
    if (!editing) return;
    if (!editing.draft.nombre.trim()) {
      toast.error('El nombre es obligatorio');
      return;
    }
    const stationExs = stations.find(s => s.num === editing.stationNum)?.exs || [];
    if (!editing.exerciseId && stationExs.length >= HYROX_MAX_EX_PER_STATION) {
      toast.error(`Máximo ${HYROX_MAX_EX_PER_STATION} ejercicios por estación`);
      return;
    }

    const notas = stationNote(editing.stationNum, editing.draft.notas || null);

    if (editing.exerciseId) {
      const { error } = await supabase
        .from('exercises')
        .update({
          nombre: editing.draft.nombre,
          series_objetivo: editing.draft.series_objetivo,
          reps_objetivo: editing.draft.reps_objetivo,
          cargas_referencia: editing.draft.cargas_referencia || null,
          notas,
        })
        .eq('id', editing.exerciseId);
      if (error) { toast.error('Error al actualizar'); return; }
      toast.success('Ejercicio actualizado');
    } else {
      const pid = await ensurePlan();
      if (!pid) return;
      // Calcular orden global
      const maxOrden = Math.max(0, ...exercises.map(e => e.orden));
      const { error } = await supabase.from('exercises').insert({
        weekly_plan_id: pid,
        nombre: editing.draft.nombre,
        orden: maxOrden + 1,
        series_objetivo: editing.draft.series_objetivo,
        reps_objetivo: editing.draft.reps_objetivo,
        cargas_referencia: editing.draft.cargas_referencia || null,
        notas,
        bloque: editing.stationNum,
      });
      if (error) { toast.error('Error al agregar'); return; }
      toast.success('Ejercicio agregado');
    }
    setEditing(null);
    await onChanged();
  };

  const handleDelete = async (exId: string) => {
    const { error } = await supabase.from('exercises').delete().eq('id', exId);
    if (error) { toast.error('Error al eliminar'); return; }
    toast.success('Ejercicio eliminado');
    await onChanged();
  };

  const handleClearStation = async (stationNum: number) => {
    const exs = stations.find(s => s.num === stationNum)?.exs || [];
    if (exs.length === 0) return;
    if (!confirm(`¿Vaciar la Estación ${stationNum}? Se eliminarán ${exs.length} ejercicio(s).`)) return;
    const ids = exs.map(e => e.id);
    const { error } = await supabase.from('exercises').delete().in('id', ids);
    if (error) { toast.error('Error al vaciar estación'); return; }
    toast.success(`Estación ${stationNum} vaciada`);
    await onChanged();
  };

  const isEmpty = exercises.length === 0;

  if (isEmpty) {
    return (
      <div className="text-center py-12 space-y-4">
        <div className="inline-flex w-16 h-16 rounded-2xl bg-orange-500/10 items-center justify-center text-3xl">
          🏋️
        </div>
        <div>
          <h3 className="font-display text-xl font-semibold">Día Hyrox</h3>
          <p className="text-muted-foreground mt-1">
            Estructura estandarizada de 8 estaciones con hasta 2 ejercicios cada una.
          </p>
        </div>
        <Button variant="gym" size="lg" onClick={handleInitTemplate} disabled={busy} className="gap-2">
          <Sparkles className="w-4 h-4" />
          Crear estructura Hyrox de 8 estaciones
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {stations.map(({ num, exs }) => (
          <div
            key={num}
            className="border-2 border-orange-500/30 rounded-xl p-4 bg-orange-500/5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-lg bg-orange-500/20 flex items-center justify-center font-bold text-orange-500">
                  {num}
                </div>
                <span className="font-display font-semibold">Estación {num}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {exs.length}/{HYROX_MAX_EX_PER_STATION}
                </span>
                {exs.length > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="Vaciar estación"
                    onClick={() => handleClearStation(num)}
                  >
                    <X className="w-4 h-4 text-destructive" />
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {exs.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-background/60 border border-border"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{ex.nombre}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      {isTimeValue(ex.reps_objetivo) ? (
                        <>
                          <Timer className="w-3 h-3" />
                          {ex.series_objetivo > 1 ? `${ex.series_objetivo} × ` : ''}{ex.reps_objetivo}
                        </>
                      ) : (
                        <>{ex.series_objetivo}×{ex.reps_objetivo}</>
                      )}
                      {ex.cargas_referencia && ` @ ${ex.cargas_referencia}`}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenEdit(num, ex)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDelete(ex.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}

              {exs.length < HYROX_MAX_EX_PER_STATION && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-1"
                  onClick={() => handleOpenAdd(num)}
                >
                  <Plus className="w-3 h-3" />
                  {exs.length === 0 ? 'Agregar ejercicio' : 'Agregar 2do ejercicio'}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-orange-500" />
              {editing?.exerciseId ? 'Editar' : 'Agregar'} ejercicio — Estación {editing?.stationNum}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium">Nombre *</label>
                <Input
                  value={editing.draft.nombre}
                  onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, nombre: e.target.value } })}
                  placeholder="Ej: Sled Push"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-3 bg-background/40">
                <div className="flex items-center gap-2">
                  <Timer className="w-4 h-4 text-orange-500" />
                  <div>
                    <p className="text-sm font-medium">Por tiempo</p>
                    <p className="text-xs text-muted-foreground">
                      La estación se mide en tiempo en vez de repeticiones.
                    </p>
                  </div>
                </div>
                <Switch
                  checked={editing.draft.porTiempo}
                  onCheckedChange={(checked) =>
                    setEditing({
                      ...editing,
                      draft: {
                        ...editing.draft,
                        porTiempo: checked,
                        reps_objetivo: checked
                          ? (isTimeValue(editing.draft.reps_objetivo) ? editing.draft.reps_objetivo : '60s')
                          : (isTimeValue(editing.draft.reps_objetivo) ? '10' : editing.draft.reps_objetivo),
                      },
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Series</label>
                  <Input
                    type="number"
                    value={editing.draft.series_objetivo}
                    onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, series_objetivo: parseInt(e.target.value) || 1 } })}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    {editing.draft.porTiempo ? 'Tiempo' : 'Reps'}
                  </label>
                  <Input
                    value={editing.draft.reps_objetivo}
                    onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, reps_objetivo: e.target.value } })}
                    placeholder={editing.draft.porTiempo ? 'Ej: 60s, 2min, 1:30' : '50m / 20'}
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Carga referencia</label>
                <Input
                  value={editing.draft.cargas_referencia}
                  onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, cargas_referencia: e.target.value } })}
                  placeholder="Ej: 100kg"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Notas</label>
                <Input
                  value={editing.draft.notas}
                  onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, notas: e.target.value } })}
                  placeholder="Opcional"
                />
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
                <Button variant="gym" onClick={handleSaveDraft}>
                  <Save className="w-4 h-4 mr-2" />
                  Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
