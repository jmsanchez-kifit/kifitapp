import { useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Upload, FileSpreadsheet, AlertCircle, Check, Calendar, Loader2, Info, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { getAvailableSheets, parseExcelSheet, parseLoadDistributionSheet, isLoadSheetName, type ParsedExercise, type SheetInfo, type LoadDistributionRow } from '@/lib/parseExcelPlanificacion';
import { cn, snapToMonday } from '@/lib/utils';

import { isHyroxDay, hyroxDayLabel, normalizeToHyroxStations } from '@/lib/hyroxUtils';


interface Group {
  id: string;
  nombre: string;
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function addWeeks(dateStr: string, weeks: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + weeks * 7);
  return d.toISOString().split('T')[0];
}

function formatWeekDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

function getEndOfWeek(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + 5); // Lunes + 5 = Sábado
  return d.toISOString().split('T')[0];
}

export default function CargarPlanificacion() {
  const { user, role } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [weekStart, setWeekStart] = useState('');
  const [fileName, setFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [rawFileData, setRawFileData] = useState<ArrayBuffer | null>(null);
  const [sheets, setSheets] = useState<SheetInfo[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<Set<number>>(new Set());
  const [previewSheet, setPreviewSheet] = useState<number | null>(null);
  const [previewData, setPreviewData] = useState<ParsedExercise[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [uploadedSheets, setUploadedSheets] = useState<Set<number>>(new Set());
  const [loadSheetIndex, setLoadSheetIndex] = useState<number | null>(null);
  const [loadRows, setLoadRows] = useState<LoadDistributionRow[]>([]);
  const [overwriteConfirm, setOverwriteConfirm] = useState<{ open: boolean; count: number; byWeek: { weekDate: string; days: number }[] }>({ open: false, count: 0, byWeek: [] });
  const [progress, setProgress] = useState<{ current: number; total: number; weekDate: string } | null>(null);
  const [errors, setErrors] = useState<{ sheet: string; message: string }[]>([]);
  const cancelRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    const fetchGroups = async () => {
      if (role === 'admin') {
        const { data } = await supabase.from('groups').select('id, nombre');
        if (data) setGroups(data);
        return;
      }
      // Coach: only groups where user is a member OR is the coach
      const [memberRes, coachRes] = await Promise.all([
        supabase
          .from('group_members')
          .select('group_id, groups(id, nombre)')
          .eq('user_id', user.id),
        supabase.from('groups').select('id, nombre').eq('coach_id', user.id),
      ]);
      const map = new Map<string, Group>();
      memberRes.data?.forEach((row: any) => {
        const g = row.groups;
        if (g?.id) map.set(g.id, { id: g.id, nombre: g.nombre });
      });
      coachRes.data?.forEach((g) => map.set(g.id, g));
      setGroups(Array.from(map.values()));
    };
    fetchGroups();
  }, [user, role]);


  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setUploadedSheets(new Set());
    setLoadSheetIndex(null);
    setLoadRows([]);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target?.result as ArrayBuffer;
        setRawFileData(data);

        const availableSheets = await getAvailableSheets(data);

        // Detectar hoja de Distribución de carga
        const loadSheet = availableSheets.find(s => isLoadSheetName(s.name));
        let weekSheets = availableSheets;
        if (loadSheet) {
          setLoadSheetIndex(loadSheet.index);
          const rows = await parseLoadDistributionSheet(data, loadSheet.index);
          setLoadRows(rows);
          weekSheets = availableSheets.filter(s => s.index !== loadSheet.index);
          toast.success(`Distribución de carga detectada (${rows.length} semanas)`);
        }

        setSheets(weekSheets);
        setSelectedSheets(new Set());

        if (weekSheets.length > 0) {
          setPreviewSheet(weekSheets[0].index);
          setLoadingPreview(true);
          const exercises = await parseExcelSheet(data, weekSheets[0].index);
          setPreviewData(exercises);
          setLoadingPreview(false);
        }

        toast.success(`${weekSheets.length} hojas de planificación detectadas`);

      } catch {
        toast.error('Error al leer el archivo Excel');
      }
    };
    reader.readAsArrayBuffer(file);
  }, []);

  const handlePreviewSheet = async (sheetIndex: number) => {
    if (!rawFileData) return;
    setPreviewSheet(sheetIndex);
    setLoadingPreview(true);
    const exercises = await parseExcelSheet(rawFileData, sheetIndex);
    setPreviewData(exercises);
    setLoadingPreview(false);
  };

  const toggleSheet = (index: number) => {
    setSelectedSheets(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const getWeekDateForSheet = (sheetIndex: number): string => {
    if (!weekStart) return '';
    // Only count among selected sheets so the preview label matches the upload
    const sortedSelected = sheets
      .filter(s => selectedSheets.has(s.index))
      .sort((a, b) => a.index - b.index);
    const position = sortedSelected.findIndex(s => s.index === sheetIndex);
    if (position < 0) return '';
    return addWeeks(weekStart, position);
  };

  const performUpload = async () => {
    setUploading(true);
    setErrors([]);
    cancelRef.current = false;
    const sortedSheets = [...sheets].filter(s => selectedSheets.has(s.index)).sort((a, b) => a.index - b.index);

    let totalExercises = 0;
    let sheetsUploaded = 0;
    const localErrors: { sheet: string; message: string }[] = [];

    // 1) Upsert distribución de carga del grupo (si existe)
    if (loadRows.length > 0) {
      try {
        const payload = loadRows.map(r => ({
          group_id: selectedGroup,
          semana_numero: r.semana_numero,
          fase: r.fase,
          porcentaje_carga: r.porcentaje_carga,
          reps_default: r.reps_default,
        }));
        const { error: loadErr } = await supabase
          .from('group_load_distribution')
          .upsert(payload, { onConflict: 'group_id,semana_numero' });
        if (loadErr) throw loadErr;
        toast.success(`Distribución de carga guardada (${loadRows.length} semanas)`);
      } catch (err: any) {
        toast.error('Error al guardar distribución de carga: ' + (err?.message || ''));
      }
    }

    setProgress({ current: 0, total: sortedSheets.length, weekDate: '' });

    for (let weekIdx = 0; weekIdx < sortedSheets.length; weekIdx++) {
      if (cancelRef.current) {
        toast.info(`Carga cancelada en la semana ${weekIdx + 1} de ${sortedSheets.length}`);
        break;
      }

      const sheet = sortedSheets[weekIdx];
      const weekDate = addWeeks(weekStart, weekIdx);
      setProgress({ current: weekIdx + 1, total: sortedSheets.length, weekDate });

      try {
        const exercises = await parseExcelSheet(rawFileData!, sheet.index);

        if (exercises.length === 0) {
          localErrors.push({ sheet: sheet.name, message: 'Hoja vacía o sin días válidos' });
          continue;
        }

        const loadForWeek = loadRows.find(r => r.semana_numero === weekIdx + 1);
        const defaultReps = loadForWeek?.reps_default ?? null;

        const byDay = new Map<number, ParsedExercise[]>();
        exercises.forEach((ex) => {
          const arr = byDay.get(ex.dia) || [];
          arr.push(ex);
          byDay.set(ex.dia, arr);
        });

        for (const [dia, dayExercisesRaw] of byDay) {
          let dayExercises = dayExercisesRaw;
          if (isHyroxDay(dia)) {
            const { exercises: norm, warnings } = normalizeToHyroxStations(dayExercisesRaw);
            dayExercises = norm as ParsedExercise[];
            warnings.forEach((w) => toast.info(`${hyroxDayLabel(dia)} (Hyrox): ${w}`));
          }

          const { data: existing } = await supabase
            .from('weekly_plans')
            .select('id')
            .eq('group_id', selectedGroup)
            .eq('semana', weekDate)
            .eq('dia', dia)
            .maybeSingle();

          let planId: string;

          if (existing) {
            await supabase.from('exercises').delete().eq('weekly_plan_id', existing.id);
            planId = existing.id;
          } else {
            const { data: newPlan, error } = await supabase
              .from('weekly_plans')
              .insert({ group_id: selectedGroup, semana: weekDate, dia })
              .select('id')
              .single();
            if (error || !newPlan) throw error;
            planId = newPlan.id;
          }

          const exercisesToInsert = dayExercises.map((ex, idx) => {
            const reps = (!ex.reps_objetivo || ex.reps_objetivo.trim() === '' || ex.reps_objetivo === '-')
              ? (defaultReps ?? ex.reps_objetivo)
              : ex.reps_objetivo;
            return {
              weekly_plan_id: planId,
              nombre: ex.nombre,
              orden: idx + 1,
              series_objetivo: ex.series_objetivo || 3,
              reps_objetivo: reps,
              cargas_referencia: ex.cargas_referencia || null,
              notas: ex.notas || null,
              bloque: ex.bloque,
            };
          });

          const { error: insertError } = await supabase.from('exercises').insert(exercisesToInsert);
          if (insertError) throw insertError;
          totalExercises += dayExercises.length;
        }

        sheetsUploaded++;
        setUploadedSheets(prev => new Set(prev).add(sheet.index));

        // Pequeño respiro entre semanas para no saturar conexiones
        if (weekIdx < sortedSheets.length - 1) {
          await new Promise(r => setTimeout(r, 50));
        }
      } catch (err: any) {
        localErrors.push({ sheet: sheet.name, message: err?.message || 'Error desconocido' });
      }
    }

    setErrors(localErrors);
    setProgress(null);

    if (localErrors.length === 0) {
      toast.success(`${sheetsUploaded} semanas cargadas (${totalExercises} ejercicios en total)`);
    } else if (sheetsUploaded > 0) {
      toast.warning(`${sheetsUploaded} semanas cargadas, ${localErrors.length} con error`);
    } else {
      toast.error(`Falló la carga: ${localErrors.length} errores`);
    }

    setUploading(false);
  };

  const handleUpload = async () => {
    if (!selectedGroup || !weekStart || selectedSheets.size === 0 || !rawFileData) {
      toast.error('Selecciona grupo, fecha de inicio y al menos una hoja');
      return;
    }

    const sortedSheets = [...sheets].filter(s => selectedSheets.has(s.index)).sort((a, b) => a.index - b.index);
    const weekDates = sortedSheets.map((_, i) => addWeeks(weekStart, i));

    try {
      const { data: existing } = await supabase
        .from('weekly_plans')
        .select('id, semana, exercises(id)')
        .eq('group_id', selectedGroup)
        .in('semana', weekDates);

      const conflictPlans = (existing ?? []).filter(
        (p: any) => Array.isArray(p.exercises) && p.exercises.length > 0
      );

      if (conflictPlans.length > 0) {
        // Agrupar por semana
        const byWeekMap = new Map<string, number>();
        conflictPlans.forEach((p: any) => {
          byWeekMap.set(p.semana, (byWeekMap.get(p.semana) || 0) + 1);
        });
        const byWeek = Array.from(byWeekMap.entries())
          .map(([weekDate, days]) => ({ weekDate, days }))
          .sort((a, b) => a.weekDate.localeCompare(b.weekDate));

        setOverwriteConfirm({ open: true, count: conflictPlans.length, byWeek });
        return;
      }
    } catch {
      // continuar
    }

    await performUpload();
  };


  // Group parsed data by day then block for preview
  const groupedPreview = () => {
    const byDay = new Map<number, Map<number, ParsedExercise[]>>();
    previewData.forEach((ex) => {
      if (!byDay.has(ex.dia)) byDay.set(ex.dia, new Map());
      const dayMap = byDay.get(ex.dia)!;
      if (!dayMap.has(ex.bloque)) dayMap.set(ex.bloque, []);
      dayMap.get(ex.bloque)!.push(ex);
    });
    return byDay;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-3xl font-bold">Cargar planificación 📊</h1>
        <p className="text-muted-foreground mt-1">
          Sube el archivo Excel con las semanas del mes para un grupo
        </p>
      </div>

      {/* Config */}
      <div className="glass-card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Grupo</label>
            <Select value={selectedGroup} onValueChange={setSelectedGroup}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar grupo" />
              </SelectTrigger>
              <SelectContent>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>{g.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Lunes de inicio (Semana 1)</label>
            <Input
              type="date"
              value={weekStart}
              onChange={(e) => {
                const snapped = snapToMonday(e.target.value);
                setWeekStart(snapped);
                if (snapped !== e.target.value) {
                  toast.info('Fecha ajustada al lunes más cercano');
                }
              }}
            />
          </div>
        </div>

        <div>
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button variant="outline" className="gap-2 pointer-events-none" asChild>
              <span>
                <FileSpreadsheet className="w-4 h-4" />
                {fileName || 'Seleccionar archivo Excel'}
              </span>
            </Button>
          </label>
        </div>
      </div>

      {/* Distribución de carga detectada */}
      {loadRows.length > 0 && (
        <div className="glass-card p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold">📊 Distribución de carga detectada</h2>
          <p className="text-sm text-muted-foreground">
            Se guardará para el grupo y se usará para prellenar las reps y sugerir el peso por semana.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {loadRows.map((r) => (
              <div key={r.semana_numero} className="flex items-center justify-between bg-muted/30 rounded-lg px-3 py-2 text-sm">
                <div>
                  <span className="font-semibold">Sem {r.semana_numero}</span>
                  {r.fase && <span className="text-muted-foreground"> · {r.fase}</span>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-primary font-semibold">{Math.round(r.porcentaje_carga * 100)}%</span>
                  {r.reps_default && <span className="text-muted-foreground">{r.reps_default} reps</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sheet selection */}
      {sheets.length > 0 && (

        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Hojas detectadas ({sheets.length} semanas)</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (selectedSheets.size === sheets.length) {
                  setSelectedSheets(new Set());
                } else {
                  setSelectedSheets(new Set(sheets.map(s => s.index)));
                }
              }}
            >
              {selectedSheets.size === sheets.length ? 'Deseleccionar todas' : 'Seleccionar todas'}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Seleccioná las semanas que querés cargar. Cada hoja se asigna a una semana consecutiva.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sheets.map((sheet, idx) => {
              const weekDate = weekStart ? addWeeks(weekStart, idx) : '';
              const isSelected = selectedSheets.has(sheet.index);
              const isUploaded = uploadedSheets.has(sheet.index);
              const isPreviewing = previewSheet === sheet.index;

              return (
                <div
                  key={sheet.index}
                  className={cn(
                    'p-4 rounded-xl border-2 transition-all cursor-pointer',
                    isPreviewing ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50',
                    isUploaded && 'border-green-500 bg-green-500/5'
                  )}
                  onClick={() => handlePreviewSheet(sheet.index)}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSheet(sheet.index)}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm">{sheet.name}</h3>
                        {isUploaded && (
                          <Badge className="bg-green-500/10 text-green-600 border-green-500/20" variant="outline">
                            <Check className="w-3 h-3 mr-1" /> Cargada
                          </Badge>
                        )}
                      </div>
                      {weekDate && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
                          <Calendar className="w-3 h-3" />
                          Semana del {formatWeekDate(weekDate)}
                          {' → '}
                          {formatWeekDate(getEndOfWeek(weekDate))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedSheets.size > 0 && (
            <div className="text-sm text-muted-foreground">
              <strong className="text-foreground">{selectedSheets.size}</strong> de {sheets.length} hojas seleccionadas
              {selectedSheets.size >= 4 && (
                <> · ≈ <strong className="text-foreground">{(selectedSheets.size / 4).toFixed(1)} meses</strong></>
              )}
            </div>
          )}

          {selectedSheets.size === 4 && (
            <Alert>
              <Info className="w-4 h-4" />
              <AlertTitle>Recordatorio del macrociclo</AlertTitle>
              <AlertDescription>
                El macrociclo KIFIT tiene 5 semanas (4 de trabajo + 1 de descarga).
                Si este es un mes completo, recordá cargar la semana de descarga por separado.
              </AlertDescription>
            </Alert>
          )}

          {selectedSheets.size >= 20 && selectedSheets.size < 50 && (
            <Alert>
              <Info className="w-4 h-4" />
              <AlertTitle>Carga de varias semanas</AlertTitle>
              <AlertDescription>
                Vas a cargar {selectedSheets.size} semanas (≈ {(selectedSheets.size / 4).toFixed(1)} meses).
                Confirmá que el orden de las hojas en el Excel coincida con la cronología deseada
                (la primera hoja seleccionada corresponde al lunes de inicio).
              </AlertDescription>
            </Alert>
          )}

          {selectedSheets.size >= 50 && (
            <Alert>
              <Info className="w-4 h-4" />
              <AlertTitle>Carga anual detectada 📅</AlertTitle>
              <AlertDescription>
                Vas a cargar {selectedSheets.size} semanas (≈ {(selectedSheets.size / 52).toFixed(1)} años).
                La importación puede tardar 1-2 minutos. <strong>No cierres ni recargues la ventana</strong> hasta que termine.
                Si una semana falla, las demás continúan y al final verás un resumen.
              </AlertDescription>
            </Alert>
          )}

          {progress && (
            <div className="space-y-2 p-4 rounded-xl border-2 border-primary/20 bg-primary/5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  Cargando semana {progress.current} de {progress.total}
                  {progress.weekDate && ` — ${formatWeekDate(progress.weekDate)}`}
                </span>
                <span className="text-muted-foreground">
                  {Math.round((progress.current / progress.total) * 100)}%
                </span>
              </div>
              <Progress value={(progress.current / progress.total) * 100} />
              <Button
                variant="outline"
                size="sm"
                onClick={() => { cancelRef.current = true; }}
                className="gap-2"
              >
                <X className="w-3 h-3" /> Cancelar carga
              </Button>
            </div>
          )}

          {errors.length > 0 && !uploading && (
            <Alert variant="destructive">
              <AlertCircle className="w-4 h-4" />
              <AlertTitle>{errors.length} semana{errors.length !== 1 ? 's' : ''} con error</AlertTitle>
              <AlertDescription>
                <ul className="mt-2 space-y-1 text-sm max-h-40 overflow-y-auto">
                  {errors.map((e, i) => (
                    <li key={i}>
                      <strong>{e.sheet}</strong>: {e.message}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          <Button
            variant="gym"
            onClick={handleUpload}
            disabled={uploading || !selectedGroup || !weekStart || selectedSheets.size === 0}
            className="w-full gap-2"
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            Cargar {selectedSheets.size} semana{selectedSheets.size !== 1 ? 's' : ''}
          </Button>
        </div>
      )}

      <AlertDialog
        open={overwriteConfirm.open}
        onOpenChange={(open) => setOverwriteConfirm((p) => ({ ...p, open }))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Sobrescribir planificación existente?</AlertDialogTitle>
            <AlertDialogDescription>
              Se encontraron <strong>{overwriteConfirm.count} día{overwriteConfirm.count !== 1 ? 's' : ''}</strong>{' '}
              con ejercicios ya cargados en el rango de fechas seleccionado.
              Si continuás, los ejercicios existentes se eliminarán y serán reemplazados por los del archivo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {overwriteConfirm.byWeek.length > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-lg bg-muted/30 p-3 text-sm space-y-1">
              {overwriteConfirm.byWeek.length > 14 ? (
                <>
                  <p className="font-medium text-muted-foreground mb-2">
                    {overwriteConfirm.byWeek.length} semanas afectadas (resumen):
                  </p>
                  {overwriteConfirm.byWeek.map(({ weekDate, days }) => (
                    <div key={weekDate} className="flex justify-between">
                      <span>Semana del {formatWeekDate(weekDate)}</span>
                      <span className="text-muted-foreground">{days} día{days !== 1 ? 's' : ''}</span>
                    </div>
                  ))}
                </>
              ) : (
                overwriteConfirm.byWeek.map(({ weekDate, days }) => (
                  <div key={weekDate} className="flex justify-between">
                    <span>Semana del {formatWeekDate(weekDate)}</span>
                    <span className="text-muted-foreground">{days} día{days !== 1 ? 's' : ''}</span>
                  </div>
                ))
              )}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setOverwriteConfirm({ open: false, count: 0, byWeek: [] });
                await performUpload();
              }}
            >
              Sobrescribir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>



      {/* Preview */}
      {previewSheet !== null && sheets.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-semibold">
            Vista previa — {sheets.find(s => s.index === previewSheet)?.name}
            {weekStart && (
              <span className="text-muted-foreground font-normal text-base ml-2">
                (semana del {formatWeekDate(getWeekDateForSheet(previewSheet))})
              </span>
            )}
          </h2>

          {loadingPreview ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : previewData.length === 0 ? (
            <div className="glass-card p-6 text-center text-muted-foreground">
              No se encontraron ejercicios en esta hoja
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{previewData.length} ejercicios encontrados</p>
              {Array.from(groupedPreview()).sort(([a], [b]) => a - b).map(([dia, blocks]) => (
                <div key={dia} className="glass-card p-4 space-y-3">
                  <h3 className="font-semibold text-lg">{DAYS[dia - 1] || `Día ${dia}`}</h3>
                  {Array.from(blocks).sort(([a], [b]) => a - b).map(([bloque, exercises]) => {
                    const blockName = exercises[0]?.bloqueNombre || `Bloque ${bloque}`;
                    return (
                      <div key={bloque} className="bg-muted/30 rounded-lg p-3 space-y-1">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          {blockName}
                        </p>
                        {exercises.map((ex, i) => (
                          <div key={i} className="flex items-center justify-between text-sm py-1 gap-2">
                            <span className="font-medium flex-1 min-w-0 truncate">{ex.nombre}</span>
                            <span className="text-muted-foreground whitespace-nowrap">
                              {ex.series_objetivo > 0 ? `${ex.series_objetivo}×` : ''}{ex.reps_objetivo}
                              {ex.cargas_referencia ? ` · ${ex.cargas_referencia}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* Instructions */}
      {sheets.length === 0 && !fileName && (
        <div className="glass-card p-6 space-y-3">
          <h3 className="font-semibold flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-muted-foreground" />
            Formato esperado
          </h3>
          <p className="text-sm text-muted-foreground">
            El archivo debe tener <strong>una hoja por semana</strong> (ej: Semana 1a, Semana 2a, Semana 3a, Semana 4a).
            Cada hoja organizada por días (Lunes a Viernes) con bloques de ejercicios.
            Se cargarán como semanas consecutivas desde la fecha de inicio.
          </p>
          <div className="bg-muted/30 rounded-lg p-4 text-sm font-mono space-y-1">
            <p><strong>Columna A</strong> — Nombre del bloque (BLOQUE POTENCIA, BLOQUE FUERZA, AMRAP...)</p>
            <p><strong>Columna B</strong> — Número de ejercicio en el bloque</p>
            <p><strong>Columna C</strong> — Día (encabezado) o patrón de movimiento</p>
            <p><strong>Columna D</strong> — Nombre del ejercicio</p>
            <p><strong>Columna E</strong> — Series</p>
            <p><strong>Columna F</strong> — Repeticiones</p>
            <p><strong>Columna G</strong> — Carga (opcional)</p>
            <p><strong>Columna H</strong> — RIR (opcional)</p>
          </div>
        </div>
      )}
    </div>
  );
}
