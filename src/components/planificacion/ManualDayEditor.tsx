import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Trash2, ArrowUp, ArrowDown, Lightbulb, AlertTriangle, Save, Sparkles } from 'lucide-react';
import { cn, toLocalDateString, getMonday } from '@/lib/utils';
import { useGroupBlockNames } from '@/hooks/useGroupBlockNames';
import { useRecentGroupExercises, dayLabel } from '@/hooks/useRecentGroupExercises';
import {
  PATTERN_LABELS,
  PATTERN_OPTIONS,
  suggestExercises,
  normalizeExerciseName,
  type MovementPattern,
} from '@/lib/movementPatterns';
import { isHyroxDay } from '@/lib/hyroxUtils';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  onSaved?: () => void;
}

interface RowDraft {
  id: string;
  nombre: string;
  series: number;
  reps: string;
  carga: string;
  notas: string;
  patron: MovementPattern | '';
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const newRow = (): RowDraft => ({
  id: crypto.randomUUID(),
  nombre: '',
  series: 3,
  reps: '10',
  carga: '',
  notas: '',
  patron: '',
});

export function ManualDayEditor({ open, onOpenChange, groupId, onSaved }: Props) {
  const semana = toLocalDateString(getMonday());
  const [dia, setDia] = useState(1);
  const [blocks, setBlocks] = useState<RowDraft[][]>([
    [newRow()],
    [newRow()],
    [newRow()],
    [newRow()],
  ]);
  const [saving, setSaving] = useState(false);

  const { getName: getBlockName } = useGroupBlockNames(groupId);
  const { matches } = useRecentGroupExercises(groupId, semana, dia);

  // Cargar contenido existente del día seleccionado al abrir o cambiar día
  useEffect(() => {
    if (!open || !groupId || isHyroxDay(dia)) return;

    const load = async () => {
      const { data: plan } = await supabase
        .from('weekly_plans')
        .select('id, exercises(id, nombre, orden, series_objetivo, reps_objetivo, cargas_referencia, notas, bloque)')
        .eq('group_id', groupId)
        .eq('semana', semana)
        .eq('dia', dia)
        .maybeSingle();

      if (!plan || !plan.exercises || plan.exercises.length === 0) {
        setBlocks([[newRow()], [newRow()], [newRow()], [newRow()]]);
        return;
      }

      const exs = (plan.exercises as any[]).sort((a, b) => a.orden - b.orden);
      const grouped: RowDraft[][] = [[], [], [], []];
      for (const e of exs) {
        const idx = Math.min(Math.max((e.bloque || 1) - 1, 0), 3);
        grouped[idx].push({
          id: e.id,
          nombre: e.nombre,
          series: e.series_objetivo ?? 3,
          reps: e.reps_objetivo ?? '10',
          carga: e.cargas_referencia ?? '',
          notas: e.notas ?? '',
          patron: '',
        });
      }
      setBlocks(grouped.map((b) => (b.length === 0 ? [newRow()] : b)));
    };

    load();
  }, [open, groupId, semana, dia]);

  const updateRow = (bIdx: number, rIdx: number, patch: Partial<RowDraft>) => {
    setBlocks((prev) =>
      prev.map((b, i) =>
        i === bIdx ? b.map((r, j) => (j === rIdx ? { ...r, ...patch } : r)) : b
      )
    );
  };

  const addRow = (bIdx: number) => {
    setBlocks((prev) => prev.map((b, i) => (i === bIdx ? [...b, newRow()] : b)));
  };

  const removeRow = (bIdx: number, rIdx: number) => {
    setBlocks((prev) =>
      prev.map((b, i) => {
        if (i !== bIdx) return b;
        if (b.length <= 1) return [newRow()];
        return b.filter((_, j) => j !== rIdx);
      })
    );
  };

  const moveRow = (bIdx: number, rIdx: number, dir: -1 | 1) => {
    setBlocks((prev) =>
      prev.map((b, i) => {
        if (i !== bIdx) return b;
        const newIdx = rIdx + dir;
        if (newIdx < 0 || newIdx >= b.length) return b;
        const copy = [...b];
        [copy[rIdx], copy[newIdx]] = [copy[newIdx], copy[rIdx]];
        return copy;
      })
    );
  };

  const handleSave = async () => {
    if (!groupId) return;
    setSaving(true);
    try {
      // Upsert weekly_plan
      let planId: string;
      const { data: existing } = await supabase
        .from('weekly_plans')
        .select('id')
        .eq('group_id', groupId)
        .eq('semana', semana)
        .eq('dia', dia)
        .maybeSingle();

      if (existing) {
        planId = existing.id;
        await supabase.from('exercises').delete().eq('weekly_plan_id', planId);
      } else {
        const { data: created, error } = await supabase
          .from('weekly_plans')
          .insert({ group_id: groupId, semana, dia })
          .select('id')
          .single();
        if (error || !created) throw error;
        planId = created.id;
      }

      const inserts: any[] = [];
      let orden = 1;
      blocks.forEach((rows, bIdx) => {
        rows.forEach((r) => {
          if (!r.nombre.trim()) return;
          inserts.push({
            weekly_plan_id: planId,
            nombre: r.nombre.trim(),
            orden: orden++,
            series_objetivo: r.series || 3,
            reps_objetivo: r.reps || '10',
            cargas_referencia: r.carga || null,
            notas: r.notas || null,
            bloque: bIdx + 1,
          });
        });
      });

      if (inserts.length > 0) {
        const { error } = await supabase.from('exercises').insert(inserts);
        if (error) throw error;
      }

      toast.success(`Día ${DAYS[dia - 1]} guardado`);
      onSaved?.();
      onOpenChange(false);
    } catch (err: any) {
      toast.error('Error al guardar: ' + (err?.message || 'desconocido'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            Editor manual con sugerencias
          </DialogTitle>
        </DialogHeader>

        {/* Día */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-muted-foreground">Día:</span>
          {DAYS.map((d, i) => (
            <button
              key={d}
              onClick={() => setDia(i + 1)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border',
                dia === i + 1
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background border-border hover:border-primary/50'
              )}
            >
              {d}
            </button>
          ))}
        </div>

        {isHyroxDay(dia) ? (
          <div className="p-6 rounded-xl border-2 border-orange-500/30 bg-orange-500/5 text-center">
            <p className="font-semibold text-orange-500">{DAYS[dia - 1]} es día Hyrox</p>
            <p className="text-sm text-muted-foreground mt-2">
              Para días Hyrox, usá el editor Hyrox dedicado en la pestaña principal.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-6">
              {blocks.map((rows, bIdx) => (
                <BlockSection
                  key={bIdx}
                  title={getBlockName(bIdx + 1)}
                  dayName={DAYS[dia - 1]}
                  rows={rows}
                  matches={matches}
                  allDayExercises={blocks.flat().map((r) => r.nombre).filter(Boolean)}
                  recentExercises={Array.from(matches.keys())}
                  onAddRow={() => addRow(bIdx)}
                  onRemoveRow={(rIdx) => removeRow(bIdx, rIdx)}
                  onMoveRow={(rIdx, dir) => moveRow(bIdx, rIdx, dir)}
                  onUpdate={(rIdx, patch) => updateRow(bIdx, rIdx, patch)}
                />
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button variant="gym" onClick={handleSave} disabled={saving}>
                <Save className="w-4 h-4 mr-2" />
                {saving ? 'Guardando…' : `Guardar ${DAYS[dia - 1]}`}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface BlockProps {
  title: string;
  dayName: string;
  rows: RowDraft[];
  matches: Map<string, { dia: number; hace: 1 | 2 }>;
  allDayExercises: string[];
  recentExercises: string[];
  onAddRow: () => void;
  onRemoveRow: (rIdx: number) => void;
  onMoveRow: (rIdx: number, dir: -1 | 1) => void;
  onUpdate: (rIdx: number, patch: Partial<RowDraft>) => void;
}

function BlockSection({
  title,
  dayName,
  rows,
  matches,
  allDayExercises,
  recentExercises,
  onAddRow,
  onRemoveRow,
  onMoveRow,
  onUpdate,
}: BlockProps) {
  return (
    <div className="border-2 border-primary/20 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-primary">{title}</h3>
        <Button variant="outline" size="sm" onClick={onAddRow}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Agregar ejercicio
        </Button>
      </div>

      <div className="space-y-2">
        {rows.map((row, rIdx) => (
          <ExerciseRowEditor
            key={row.id}
            row={row}
            blockName={title}
            dayName={dayName}
            matches={matches}
            allDayExercises={allDayExercises}
            recentExercises={recentExercises}
            onUpdate={(patch) => onUpdate(rIdx, patch)}
            onRemove={() => onRemoveRow(rIdx)}
            onMove={(dir) => onMoveRow(rIdx, dir)}
          />
        ))}
      </div>
    </div>
  );
}

interface RowProps {
  row: RowDraft;
  blockName: string;
  dayName: string;
  matches: Map<string, { dia: number; hace: 1 | 2 }>;
  allDayExercises: string[];
  recentExercises: string[];
  onUpdate: (patch: Partial<RowDraft>) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}

function ExerciseRowEditor({
  row,
  matches,
  onUpdate,
  onRemove,
  onMove,
}: RowProps) {
  const match = useMemo(() => {
    if (!row.nombre.trim()) return null;
    return matches.get(normalizeExerciseName(row.nombre)) ?? null;
  }, [row.nombre, matches]);

  const suggestions = useMemo(() => {
    if (!row.patron) return [];
    return suggestExercises(row.patron as MovementPattern);
  }, [row.patron]);

  return (
    <div className="bg-muted/30 rounded-lg p-3 space-y-2">
      <div className="flex items-start gap-2">
        <div className="flex flex-col gap-1">
          <button
            onClick={() => onMove(-1)}
            className="text-muted-foreground hover:text-foreground"
            title="Subir"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMove(1)}
            className="text-muted-foreground hover:text-foreground"
            title="Bajar"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
          {/* Nombre + alerta */}
          <div className="sm:col-span-5 space-y-1">
            <Input
              placeholder="Nombre del ejercicio"
              value={row.nombre}
              onChange={(e) => onUpdate({ nombre: e.target.value })}
            />
            {match && (
              <div className="flex items-center gap-1.5 text-xs text-amber-500">
                <AlertTriangle className="w-3.5 h-3.5" />
                Repetido — usado el {dayLabel(match.dia)} (hace {match.hace} día{match.hace > 1 ? 's' : ''})
              </div>
            )}
          </div>

          {/* Series */}
          <Input
            type="number"
            min={1}
            placeholder="Series"
            value={row.series}
            onChange={(e) => onUpdate({ series: parseInt(e.target.value) || 0 })}
            className="sm:col-span-1"
          />
          {/* Reps */}
          <Input
            placeholder="Reps"
            value={row.reps}
            onChange={(e) => onUpdate({ reps: e.target.value })}
            className="sm:col-span-2"
          />
          {/* Carga */}
          <Input
            placeholder="Carga"
            value={row.carga}
            onChange={(e) => onUpdate({ carga: e.target.value })}
            className="sm:col-span-2"
          />
          {/* Patrón + sugerir */}
          <div className="sm:col-span-2 flex gap-1">
            <Select
              value={row.patron || undefined}
              onValueChange={(v) => onUpdate({ patron: v as MovementPattern })}
            >
              <SelectTrigger className="text-xs">
                <SelectValue placeholder="Patrón" />
              </SelectTrigger>
              <SelectContent>
                {PATTERN_OPTIONS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {PATTERN_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={!row.patron}
                  title="Sugerencias del catálogo"
                >
                  <Lightbulb className="w-4 h-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 max-h-72 overflow-y-auto p-2">
                {suggestions.length === 0 ? (
                  <p className="text-xs text-muted-foreground p-2">
                    Elegí un patrón primero
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-muted-foreground px-2 py-1">
                      Catálogo
                    </p>
                    {suggestions.map((name) => (
                      <button
                        key={name}
                        onClick={() => onUpdate({ nombre: name })}
                        className="w-full text-left px-2 py-1.5 text-sm rounded hover:bg-primary/10 transition-colors"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <button
          onClick={onRemove}
          className="text-destructive hover:opacity-70 mt-1.5"
          title="Eliminar"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <Input
        placeholder="Notas (opcional)"
        value={row.notas}
        onChange={(e) => onUpdate({ notas: e.target.value })}
        className="text-xs"
      />
    </div>
  );
}
