import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Dumbbell, Save, Check, Plus, Minus, Layers, ChevronLeft, ChevronRight, Pencil, RotateCcw, Sparkles, Activity } from 'lucide-react';
import { RestTimer } from '@/components/entrenar/RestTimer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { cn, toLocalDateString, getMonday } from '@/lib/utils';
import { useGroupBlockNames } from '@/hooks/useGroupBlockNames';
import { useExerciseOverrides } from '@/hooks/useExerciseOverrides';
import { useExerciseRepsOverrides } from '@/hooks/useExerciseRepsOverrides';
import { useGroupLoadForWeek } from '@/hooks/useGroupLoadForWeek';
import { getCurrentPhase, getCurrentMacroNumber, getPhaseByName, type MacroPhase } from '@/lib/macrocycleUtils';
import { WellnessQuestionnaire } from '@/components/wellness/WellnessQuestionnaire';
import { WellnessResult } from '@/components/wellness/WellnessResult';
import { calculateWellnessScore, calculateAlertStatus } from '@/lib/wellnessUtils';
import { getExerciseInputType, computePesoFromMode, BW_MODE_LABELS, type BWMode } from '@/lib/exerciseInputType';
import { fetchUserExerciseMaxes } from '@/lib/exerciseStats';
import { useAIWeightRecommendation } from '@/hooks/useAIWeightRecommendation';
import { useOfflineQueue } from '@/hooks/useOfflineQueue';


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

interface SerieLog {
  serie: number;
  peso: string;
  reps: string;
  saved: boolean;
  bwMode?: BWMode;
  bandColor?: BandColor;
  pesoTouched?: boolean;
  repsTouched?: boolean;
  aiSuggested?: boolean;
}

type BandColor = 'rojo' | 'negro' | 'morado' | 'verde' | 'azul';
const BAND_COLORS: { value: BandColor; label: string; dot: string }[] = [
  { value: 'rojo', label: 'Rojo', dot: 'bg-red-500' },
  { value: 'negro', label: 'Negro', dot: 'bg-zinc-900 border border-zinc-500' },
  { value: 'morado', label: 'Morado', dot: 'bg-purple-500' },
  { value: 'verde', label: 'Verde', dot: 'bg-green-500' },
  { value: 'azul', label: 'Azul', dot: 'bg-blue-500' },
];

interface ExerciseWithLogs extends Exercise {
  logs: SerieLog[];
}

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DAY_TABS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const BW_MODES: BWMode[] = ['bw', 'banda', 'bw_plus'];

const RPE_LABELS: Record<number, string> = {
  0: 'Sin esfuerzo', 1: 'Muy fácil', 2: 'Fácil', 3: 'Moderado', 4: 'Algo difícil',
  5: 'Difícil', 6: 'Más difícil', 7: 'Muy difícil', 8: 'Muy muy difícil', 9: 'Casi máximo', 10: 'Máximo esfuerzo',
};

// Wellness flow: 'questionnaire' → 'result' → 'training'
type WellnessStep = 'questionnaire' | 'result' | 'training';

export default function Entrenar() {
  const { user, role } = useAuth();
  const { isOnline, queueLog } = useOfflineQueue();
  const [exercises, setExercises] = useState<ExerciseWithLogs[]>([]);
  const [currentGroupId, setCurrentGroupId] = useState<string | null>(null);
  const { getName: getBlockName } = useGroupBlockNames(currentGroupId);
  const aiRecommendations = useAIWeightRecommendation(exercises, currentGroupId);
  const { getDisplayName, isOverridden, setOverride, clearOverride } = useExerciseOverrides();
  const { getReps: getRepsOverride, setReps: setRepsOverride, clearReps: clearRepsOverride, isOverridden: isRepsOverridden } = useExerciseRepsOverrides();
  const canOverride = role === 'alumno';
  const [overrideTarget, setOverrideTarget] = useState<{ id: string; original: string } | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [overrideSaving, setOverrideSaving] = useState(false);

  const openOverrideDialog = (exerciseId: string, originalName: string) => {
    setOverrideTarget({ id: exerciseId, original: originalName });
    setOverrideInput(getDisplayName(exerciseId, originalName));
  };

  const handleOverrideSave = async () => {
    if (!overrideTarget) return;
    setOverrideSaving(true);
    const { error } = await setOverride(overrideTarget.id, overrideInput);
    setOverrideSaving(false);
    if (error) {
      toast.error('No se pudo guardar la sustitución');
      return;
    }
    toast.success('Ejercicio sustituido');
    setOverrideTarget(null);
  };

  const handleOverrideClear = async () => {
    if (!overrideTarget) return;
    setOverrideSaving(true);
    const { error } = await clearOverride(overrideTarget.id);
    setOverrideSaving(false);
    if (error) {
      toast.error('No se pudo restaurar');
      return;
    }
    toast.success('Nombre original restaurado');
    setOverrideTarget(null);
  };
  const [loading, setLoading] = useState(true);
  const [savingBlock, setSavingBlock] = useState<number | null>(null);
  const [savedBlocks, setSavedBlocks] = useState<Set<number>>(new Set());
  const [weekOffset, setWeekOffset] = useState(0);
  const [emptyStateMessage, setEmptyStateMessage] = useState('No hay ejercicios programados para hoy. ¡Disfruta tu descanso!');
  const todayDayOfWeek = new Date().getDay() === 0 ? 6 : new Date().getDay();
  const [selectedDay, setSelectedDay] = useState(todayDayOfWeek >= 1 && todayDayOfWeek <= 6 ? todayDayOfWeek : 1);

  // Wellness state
  const [wellnessStep, setWellnessStep] = useState<WellnessStep>('training');
  const [wellnessScore, setWellnessScore] = useState(0);
  const [alertStatus, setAlertStatus] = useState<'green' | 'yellow' | 'red'>('green');
  const [savingWellness, setSavingWellness] = useState(false);
  const [wellnessPending, setWellnessPending] = useState(false);
  const [wellnessDialogOpen, setWellnessDialogOpen] = useState(false);

  // RPE dialog state
  const [rpeDialogOpen, setRpeDialogOpen] = useState(false);
  const [rpeValue, setRpeValue] = useState(5);
  const [savingRpe, setSavingRpe] = useState(false);

  // BW de InBody (última medición)
  const [bwKg, setBwKg] = useState<number | null>(null);

  // Máximos históricos del usuario (para detectar PRs)
  const [exerciseMaxKg, setExerciseMaxKg] = useState<Record<string, number>>({});
  const [exerciseMax1RM, setExerciseMax1RM] = useState<Record<string, number>>({});

  // Reps inline editor state
  const [repsEditTarget, setRepsEditTarget] = useState<{ id: string; original: string } | null>(null);
  const [repsEditInput, setRepsEditInput] = useState('');
  const [repsEditSaving, setRepsEditSaving] = useState(false);
  const openRepsEditor = (exerciseId: string, originalReps: string) => {
    setRepsEditTarget({ id: exerciseId, original: originalReps });
    setRepsEditInput(getRepsOverride(exerciseId, originalReps));
  };
  const handleRepsEditSave = async () => {
    if (!repsEditTarget) return;
    setRepsEditSaving(true);
    const { error } = await setRepsOverride(repsEditTarget.id, repsEditInput);
    setRepsEditSaving(false);
    if (error) { toast.error('No se pudo guardar'); return; }
    toast.success('Reps actualizadas');
    setRepsEditTarget(null);
  };
  const handleRepsEditClear = async () => {
    if (!repsEditTarget) return;
    setRepsEditSaving(true);
    const { error } = await clearRepsOverride(repsEditTarget.id);
    setRepsEditSaving(false);
    if (error) { toast.error('No se pudo restaurar'); return; }
    toast.success('Reps originales restauradas');
    setRepsEditTarget(null);
  };

  // Último registro de la semana pasada (mismo día) por ejercicio
  const [lastWeekByExercise, setLastWeekByExercise] = useState<Record<string, { peso: number | null; reps: number | null }>>({});

  useEffect(() => {
    if (!user) return;
    supabase
      .from('inbody_measurements')
      .select('peso_corporal')
      .eq('user_id', user.id)
      .order('fecha', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setBwKg(data?.peso_corporal ? Number(data.peso_corporal) : null));

    fetchUserExerciseMaxes(user.id).then((m) => { setExerciseMaxKg(m.maxKg); setExerciseMax1RM(m.max1RM); });
  }, [user]);


  const currentMonday = getMonday(new Date(), weekOffset);
  const weekStart = toLocalDateString(currentMonday);
  const selectedDate = new Date(currentMonday);
  selectedDate.setDate(currentMonday.getDate() + selectedDay - 1);
  const todayStr = toLocalDateString(selectedDate);
  const dayName = DAY_TABS[selectedDay - 1];
  const { entry: loadEntry } = useGroupLoadForWeek(currentGroupId, weekStart);
  const [currentPhase, setCurrentPhase] = useState<MacroPhase | null>(null);
  const [macroNumber, setMacroNumber] = useState(1);

  useEffect(() => {
    let cancel = false;
    async function loadPhase() {
      if (!currentGroupId) { setCurrentPhase(null); return; }
      const { data } = await supabase
        .from('group_training_config')
        .select('program_start_date, current_phase_override')
        .eq('group_id', currentGroupId)
        .maybeSingle();
      if (cancel) return;
      if (!data?.program_start_date) { setCurrentPhase(null); return; }
      const weekMonday = new Date(weekStart + 'T00:00:00');
      if (data.current_phase_override) {
        const override = getPhaseByName(data.current_phase_override);
        setCurrentPhase(override ?? getCurrentPhase(data.program_start_date, weekMonday));
      } else {
        setCurrentPhase(getCurrentPhase(data.program_start_date, weekMonday));
      }
      setMacroNumber(getCurrentMacroNumber(data.program_start_date, weekMonday));
    }
    loadPhase();
    return () => { cancel = true; };
  }, [currentGroupId, weekStart]);

  const roundToHalf = (n: number) => Math.round(n / 2.5) * 2.5;
  const suggestionFor = (exerciseId: string): { peso: number; oneRM: number } | null => {
    if (!loadEntry) return null;
    const rm = exerciseMax1RM[exerciseId];
    if (!rm || rm < 5) return null;
    const peso = roundToHalf(rm * loadEntry.porcentaje_carga);
    if (peso <= 0) return null;
    return { peso, oneRM: Math.round(rm) };
  };

  useEffect(() => {
    if (!user || !role) return;

    const fetchData = async () => {
      setLoading(true);
      setEmptyStateMessage('No hay ejercicios programados para hoy. ¡Disfruta tu descanso!');
      setExercises([]);
      setSavedBlocks(new Set());

      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id);

      const accessibleGroupIds = new Set((memberships ?? []).map((membership) => membership.group_id));

      if ((role === 'coach' || role === 'admin') && accessibleGroupIds.size === 0) {
        const groupsQuery = role === 'coach'
          ? supabase.from('groups').select('id').eq('coach_id', user.id)
          : supabase.from('groups').select('id');

        const { data: fallbackGroups } = await groupsQuery;
        for (const group of fallbackGroups ?? []) {
          accessibleGroupIds.add(group.id);
        }
      }

      if (accessibleGroupIds.size === 0) {
        setEmptyStateMessage(
          role === 'alumno'
            ? 'Todavía no estás asignado a un grupo con planificación.'
            : 'No tenés grupos disponibles para entrenar todavía.'
        );
        setLoading(false);
        return;
      }

      // Check if wellness already completed today
      const { data: existingWellness } = await supabase
        .from('wellness_logs')
        .select('*')
        .eq('user_id', user.id)
        .eq('fecha', todayStr)
        .maybeSingle();

      if (existingWellness) {
        setWellnessStep('training');
        setWellnessScore(Number(existingWellness.wellness_score));
        setAlertStatus(existingWellness.alert_status as 'green' | 'yellow' | 'red');
        setWellnessPending(false);
      } else {
        setWellnessStep('training');
        setWellnessPending(true);
      }

      const { data: plans } = await supabase
        .from('weekly_plans')
        .select(`id, group_id, exercises(id, nombre, orden, series_objetivo, reps_objetivo, cargas_referencia, notas, bloque)`)
        .in('group_id', Array.from(accessibleGroupIds))
        .eq('semana', weekStart)
        .eq('dia', selectedDay)
        .order('created_at', { ascending: false });

      const planWithExercises = (plans ?? []).find((plan) => Array.isArray(plan.exercises) && plan.exercises.length > 0);

      if (planWithExercises?.exercises) {
        setCurrentGroupId(planWithExercises.group_id);
        const exercisesList = (planWithExercises.exercises as Exercise[]).sort((a, b) => a.orden - b.orden);

        const { data: existingLogs } = await supabase
          .from('exercise_logs')
          .select('exercise_id, serie_numero, peso_real, reps_reales, band_color')
          .eq('user_id', user.id)
          .eq('fecha', todayStr)
          .in('exercise_id', exercisesList.map((exercise) => exercise.id));

        const exercisesWithLogs: ExerciseWithLogs[] = exercisesList.map((ex) => {
          const exLogs = existingLogs?.filter((log) => log.exercise_id === ex.id) || [];
          const logs: SerieLog[] = [];
          for (let i = 1; i <= ex.series_objetivo; i++) {
            const existingLog = exLogs.find((log) => log.serie_numero === i);
            const bandColor = (existingLog as any)?.band_color as BandColor | null | undefined;
            logs.push({
              serie: i,
              peso: existingLog?.peso_real?.toString() || '',
              reps: existingLog?.reps_reales?.toString() || '',
              saved: !!existingLog,
              bandColor: bandColor ?? undefined,
              bwMode: bandColor ? 'banda' : undefined,
            });
          }
          return { ...ex, logs };
        });

        setExercises(exercisesWithLogs);

        // "Última vez": logs del mismo día la semana pasada
        const lastWeekMonday = new Date(currentMonday);
        lastWeekMonday.setDate(currentMonday.getDate() - 7);
        const lastWeekDate = new Date(lastWeekMonday);
        lastWeekDate.setDate(lastWeekMonday.getDate() + selectedDay - 1);
        const lastWeekStr = toLocalDateString(lastWeekDate);
        const exerciseIds = exercisesList.map((ex) => ex.id);
        const { data: prevLogs } = await supabase
          .from('exercise_logs')
          .select('exercise_id, peso_real, reps_reales')
          .eq('user_id', user.id)
          .eq('fecha', lastWeekStr)
          .in('exercise_id', exerciseIds);

        const lastMap: Record<string, { peso: number | null; reps: number | null }> = {};
        for (const l of prevLogs ?? []) {
          const cur = lastMap[l.exercise_id];
          const peso = l.peso_real != null ? Number(l.peso_real) : null;
          // Quedarse con la serie de mayor peso
          if (!cur || (peso != null && (cur.peso == null || peso > cur.peso))) {
            lastMap[l.exercise_id] = { peso, reps: l.reps_reales != null ? Number(l.reps_reales) : null };
          }
        }
        setLastWeekByExercise(lastMap);

        const blocks = new Map<number, ExerciseWithLogs[]>();
        for (const ex of exercisesWithLogs) {
          if (!blocks.has(ex.bloque)) blocks.set(ex.bloque, []);
          blocks.get(ex.bloque)!.push(ex);
        }
        const alreadySaved = new Set<number>();
        for (const [bloqueNum, blockExs] of blocks) {
          if (blockExs.every((ex) => ex.logs.every((log) => log.saved))) {
            alreadySaved.add(bloqueNum);
          }
        }
        setSavedBlocks(alreadySaved);
      } else {
        setLastWeekByExercise({});
        setEmptyStateMessage('No hay ejercicios cargados para este día y esta semana.');
      }


      setLoading(false);
    };

    fetchData();
  }, [user, role, weekOffset, selectedDay]);

  const handleWellnessComplete = async (answers: {
    sleep_score: number; energy_score: number; soreness_score: number;
    stress_score: number; mood_score: number; sleep_hours: string; notes: string;
  }) => {
    if (!user) return;
    setSavingWellness(true);

    const scores = {
      sleep_score: answers.sleep_score,
      energy_score: answers.energy_score,
      soreness_score: answers.soreness_score,
      stress_score: answers.stress_score,
      mood_score: answers.mood_score,
    };
    const ws = calculateWellnessScore(scores);
    const alert = calculateAlertStatus(scores, ws);

    const { error } = await supabase
      .from('wellness_logs')
      .upsert({
        user_id: user.id,
        fecha: todayStr,
        ...scores,
        sleep_hours: answers.sleep_hours ? parseFloat(answers.sleep_hours) : null,
        notes: answers.notes || null,
        wellness_score: ws,
        alert_status: alert,
      }, { onConflict: 'user_id,fecha' });

    if (error) {
      toast.error('Error al guardar wellness');
      console.error(error);
    } else {
      setWellnessScore(ws);
      setAlertStatus(alert);
      setWellnessStep('result');
      setWellnessPending(false);

      // Also create training_sessions entry for backward compatibility
      await supabase.from('training_sessions').upsert({
        user_id: user.id,
        fecha: todayStr,
        cansancio_acumulado: 6 - answers.energy_score, // invert scale
        estres: 6 - answers.stress_score,
        calidad_sueno: answers.sleep_score,
      }, { onConflict: 'user_id,fecha' });
    }

    setSavingWellness(false);
  };

  // Pre-fill peso with AI recommendation when it arrives (only if untouched)
  useEffect(() => {
    if (!Object.keys(aiRecommendations).length) return;
    setExercises(prev => prev.map(ex => {
      const rec = aiRecommendations[ex.id];
      if (!rec) return ex;
      const allEmpty = ex.logs.every(l => !l.pesoTouched && l.peso === '');
      if (!allEmpty) return ex;
      return { ...ex, logs: ex.logs.map(l => ({ ...l, peso: String(rec.weight), aiSuggested: true })) };
    }));
  }, [aiRecommendations]);

  const updateLog = (exerciseId: string, serieIndex: number, field: 'peso' | 'reps', value: string) => {
    const touchedKey = field === 'peso' ? 'pesoTouched' : 'repsTouched';
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exerciseId) return ex;
      const newLogs = [...ex.logs];
      newLogs[serieIndex] = {
        ...newLogs[serieIndex],
        [field]: value,
        [touchedKey]: true,
        saved: false,
        ...(field === 'peso' ? { aiSuggested: false } : {}),
      };
      // Propagar el valor a todas las series siguientes que no hayan sido tocadas manualmente
      for (let i = serieIndex + 1; i < newLogs.length; i++) {
        const cur = newLogs[i];
        if (!cur[touchedKey]) {
          newLogs[i] = { ...cur, [field]: value, saved: false };
        }
      }
      return { ...ex, logs: newLogs };
    }));
  };

  const updateMode = (exerciseId: string, serieIndex: number, mode: BWMode) => {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exerciseId) return ex;
      const newLogs = [...ex.logs];
      const prevLog = newLogs[serieIndex];
      const isBand = mode === 'banda' || mode === 'banda_plus' || mode === 'bw_banda';
      newLogs[serieIndex] = {
        ...prevLog,
        bwMode: mode,
        bandColor: isBand ? (prevLog.bandColor ?? 'rojo') : undefined,
        saved: false,
      };
      // Propagar el modo a series siguientes que aún no tengan modo definido
      for (let i = serieIndex + 1; i < newLogs.length; i++) {
        const cur = newLogs[i];
        if (!cur.bwMode) {
          newLogs[i] = {
            ...cur,
            bwMode: mode,
            bandColor: isBand ? (cur.bandColor ?? 'rojo') : cur.bandColor,
            saved: false,
          };
        }
      }
      return { ...ex, logs: newLogs };
    }));
  };

  const updateBandColor = (exerciseId: string, serieIndex: number, color: BandColor) => {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exerciseId) return ex;
      const newLogs = [...ex.logs];
      newLogs[serieIndex] = { ...newLogs[serieIndex], bandColor: color, saved: false };
      // Propagar color a todas las series siguientes en modo banda
      for (let i = serieIndex + 1; i < newLogs.length; i++) {
        const cur = newLogs[i];
        const isBand = cur.bwMode === 'banda' || cur.bwMode === 'banda_plus' || cur.bwMode === 'bw_banda';
        if (isBand) {
          newLogs[i] = { ...cur, bandColor: color, saved: false };
        }
      }
      return { ...ex, logs: newLogs };
    }));
  };

  const addSerie = (exerciseId: string) => {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exerciseId) return ex;
      return { ...ex, logs: [...ex.logs, { serie: ex.logs.length + 1, peso: '', reps: '', saved: false }] };
    }));
  };

  const removeSerie = (exerciseId: string) => {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exerciseId || ex.logs.length <= 1) return ex;
      return { ...ex, logs: ex.logs.slice(0, -1) };
    }));
  };

  const saveBlock = async (bloqueNum: number) => {
    if (!user) return;
    const blockExercises = exercises.filter(e => e.bloque === bloqueNum);
    const allLogs = blockExercises.flatMap(ex => {
      const exType = getExerciseInputType(ex);
      return ex.logs.map(log => {
        let peso_real: number | null = null;
        if (exType === 'salto') {
          peso_real = null;
        } else if (exType === 'peso_corporal') {
          peso_real = bwKg;
        } else if (exType === 'bw_lastre') {
          const extra = log.peso ? parseFloat(log.peso) : 0;
          peso_real = computePesoFromMode(log.bwMode ?? 'bw', extra, bwKg);
        } else {
          peso_real = log.peso ? parseFloat(log.peso) : null;
        }
        const isBand = exType === 'bw_lastre' && (log.bwMode === 'banda' || log.bwMode === 'banda_plus' || log.bwMode === 'bw_banda');
        return {
          user_id: user.id,
          exercise_id: ex.id,
          fecha: todayStr,
          serie_numero: log.serie,
          peso_real,
          reps_reales: log.reps ? parseInt(log.reps) : null,
          band_color: isBand ? (log.bandColor ?? 'rojo') : null,
        };
      });
    });

    if (!allLogs.some(l => l.peso_real !== null || l.reps_reales !== null)) {
      toast.error('Ingresa al menos un dato en el bloque');
      return;
    }

    setSavingBlock(bloqueNum);

    // Intentar guardar en la nube. Si no hay conexión, o si la red falla
    // (señal mala en el gimnasio), guardamos en el dispositivo para no perder nada.
    let savedOffline = false;
    if (!isOnline) {
      for (const log of allLogs) await queueLog(log);
      savedOffline = true;
    } else {
      const { error } = await supabase
        .from('exercise_logs')
        .upsert(allLogs, { onConflict: 'user_id,exercise_id,fecha,serie_numero' });
      if (error) {
        console.error(error);
        for (const log of allLogs) await queueLog(log);
        savedOffline = true;
      }
    }

    // A partir de aquí el bloque quedó guardado (en la nube o en el dispositivo).
    setExercises(prev => prev.map(ex => {
      if (ex.bloque !== bloqueNum) return ex;
      return { ...ex, logs: ex.logs.map(l => ({ ...l, saved: true })) };
    }));
    setSavedBlocks(prev => new Set([...prev, bloqueNum]));

    if (savedOffline) {
      toast.success(`Bloque ${bloqueNum} guardado en tu dispositivo · se subirá solo`);
    } else {
      toast.success(`Bloque ${bloqueNum} registrado`);
    }

    // Detección de Personal Records (cálculo local, funciona también offline)
    const newMaxes: Record<string, number> = { ...exerciseMaxKg };
    for (const ex of blockExercises) {
      const exType = getExerciseInputType(ex);
      if (exType === 'salto' || exType === 'peso_corporal') continue; // sin peso comparable
      const displayName = getDisplayName(ex.id, ex.nombre);
      let bestThisBlock: number | null = null;
      for (const log of ex.logs) {
        let peso: number | null = null;
        if (exType === 'bw_lastre') {
          const extra = log.peso ? parseFloat(log.peso) : 0;
          peso = computePesoFromMode(log.bwMode ?? 'bw', extra, bwKg);
        } else {
          peso = log.peso ? parseFloat(log.peso) : null;
        }
        if (peso != null && !isNaN(peso) && (bestThisBlock == null || peso > bestThisBlock)) {
          bestThisBlock = peso;
        }
      }
      if (bestThisBlock == null) continue;
      const prevMax = exerciseMaxKg[ex.id];
      if (prevMax == null || bestThisBlock > prevMax) {
        const prevTxt = prevMax != null ? `${prevMax} kg` : 'sin récord previo';
        toast.success(`🏆 ¡Nuevo récord en ${displayName}! ${prevTxt} → ${bestThisBlock} kg`, {
          duration: 5000,
          style: { fontSize: '16px' },
        });
        newMaxes[ex.id] = bestThisBlock;
      }
    }
    setExerciseMaxKg(newMaxes);

    // El RPE necesita conexión (hace un UPDATE en la nube), así que solo lo
    // ofrecemos automáticamente cuando el guardado fue online.
    if (!savedOffline) {
      const allBlocks = new Set(exercises.map(e => e.bloque));
      const newSaved = new Set([...savedBlocks, bloqueNum]);
      if ([...allBlocks].every(b => newSaved.has(b))) {
        setTimeout(() => setRpeDialogOpen(true), 500);
      }
    }

    setSavingBlock(null);
  };

  const handleSaveRpe = async () => {
    if (!user) return;
    setSavingRpe(true);
    // upsert (no update): si el alumno no completó la encuesta de salud, no
    // existe la fila del día y un update no guardaría nada. Con upsert se crea
    // la fila con solo el RPE, o se actualiza el RPE si la fila ya existe.
    const { error } = await supabase
      .from('training_sessions')
      .upsert(
        { user_id: user.id, fecha: todayStr, rpe: rpeValue },
        { onConflict: 'user_id,fecha' }
      );

    if (error) {
      toast.error('Error al guardar RPE');
    } else {
      toast.success('¡Entrenamiento completado! 💪');
      setRpeDialogOpen(false);
    }
    setSavingRpe(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  // Group exercises by block
  const blocks = new Map<number, ExerciseWithLogs[]>();
  for (const ex of exercises) {
    if (!blocks.has(ex.bloque)) blocks.set(ex.bloque, []);
    blocks.get(ex.bloque)!.push(ex);
  }
  const sortedBlocks = Array.from(blocks.entries()).sort((a, b) => a[0] - b[0]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <Dumbbell className="w-8 h-8 text-primary" />
          Entrenar
        </h1>
      </div>

      {/* Week navigation */}
      <div className="flex items-center justify-between">
        <Button variant="outline" size="icon" onClick={() => setWeekOffset(o => o - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <div className="text-center">
          <p className="font-semibold">Semana del {currentMonday.toLocaleDateString('es-CL')}</p>
          {weekOffset !== 0 && (
            <button onClick={() => setWeekOffset(0)} className="text-xs text-primary underline">
              Volver a esta semana
            </button>
          )}
        </div>
        <Button variant="outline" size="icon" onClick={() => setWeekOffset(o => o + 1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      {/* Day tabs */}
      <div className="flex flex-wrap gap-2">
        {DAY_TABS.map((day, index) => {
          const dayNum = index + 1;
          const isToday = weekOffset === 0 && dayNum === todayDayOfWeek;
          return (
            <button
              key={day}
              onClick={() => setSelectedDay(dayNum)}
              className={cn(
                'day-tab',
                selectedDay === dayNum ? 'active' : '',
                isToday && selectedDay !== dayNum ? 'ring-2 ring-primary/50' : ''
              )}
            >
              {day}
              {isToday && <span className="ml-1 text-xs">•</span>}
            </button>
          );
        })}
      </div>

      {/* Selected day info */}
      <p className="text-muted-foreground font-medium">
        {dayName}, {selectedDate.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}
      </p>

      {exercises.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Dumbbell className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Sin ejercicios hoy</h2>
          <p className="text-muted-foreground">
            {emptyStateMessage}
          </p>
        </div>
      ) : (
        /* Training blocks */
        <div className="space-y-8">
          {/* Wellness banner (pending) o badge (completado) */}
          {wellnessPending ? (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border-2 border-primary/40 bg-primary/5">
              <div className="flex items-center gap-3 min-w-0">
                <Activity className="w-5 h-5 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm">Rellena la encuesta de salud</p>
                  <p className="text-xs text-muted-foreground">Toma 30 segundos antes de entrenar</p>
                </div>
              </div>
              <Button size="sm" variant="gym" onClick={() => { setWellnessStep('questionnaire'); setWellnessDialogOpen(true); }}>
                Completar
              </Button>
            </div>
          ) : (
            <div className={cn(
              'flex items-center justify-between p-3 rounded-xl border-2',
              alertStatus === 'green' ? 'border-green-500/40 bg-green-500/5' :
              alertStatus === 'yellow' ? 'border-yellow-500/40 bg-yellow-500/5' :
              'border-destructive/40 bg-destructive/5'
            )}>
              <div className="flex items-center gap-3">
                <span className={cn(
                  'text-2xl font-bold',
                  alertStatus === 'green' ? 'text-green-500' :
                  alertStatus === 'yellow' ? 'text-yellow-500' :
                  'text-destructive'
                )}>
                  {wellnessScore > 0 ? Math.round(wellnessScore) : '—'}
                </span>
                <span className="text-sm text-muted-foreground">Wellness Score</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
                onClick={() => { setWellnessStep('questionnaire'); setWellnessDialogOpen(true); }}
              >
                Repetir
              </Button>
            </div>
          )}

          {/* RPE de la sesión — desplegable */}
          <Collapsible>
            <div className="rounded-xl border-2 border-primary/30 bg-primary/5">
              <CollapsibleTrigger className="w-full flex items-center justify-between gap-3 p-3 group">
                <div className="flex items-center gap-3 min-w-0">
                  <Activity className="w-5 h-5 text-primary shrink-0" />
                  <div className="min-w-0 text-left">
                    <p className="font-semibold text-sm">Registrar RPE de la sesión</p>
                    <p className="text-xs text-muted-foreground">
                      RPE = qué tan duro estuvo (0 suave · 10 máximo esfuerzo)
                    </p>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 transition-transform group-data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="px-3 pb-3 space-y-3">
                  {/* Valor actual */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Tu RPE</span>
                    <span className="text-2xl font-bold gradient-text leading-none">{rpeValue}</span>
                  </div>

                  {/* Escala lineal ascendente verde → rojo */}
                  <div className="space-y-1">
                    <div className="relative h-3 rounded-full overflow-hidden bg-secondary">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
                        style={{
                          width: `${(rpeValue / 10) * 100}%`,
                          background: 'linear-gradient(90deg, hsl(var(--success)), hsl(var(--warning)) 55%, hsl(var(--destructive)))',
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-muted-foreground px-0.5">
                      <span>0 · Suave</span>
                      <span>10 · Máximo</span>
                    </div>
                  </div>

                  {/* Botones 0–10 */}
                  <div className="grid grid-cols-11 gap-1">
                    {Array.from({ length: 11 }, (_, i) => i).map((n) => {
                      const active = n === rpeValue;
                      const colorVar = n <= 3 ? '--success' : n <= 6 ? '--warning' : '--destructive';
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRpeValue(n)}
                          aria-label={`RPE ${n}`}
                          className={cn(
                            'aspect-square rounded-md text-xs font-bold transition-all flex items-center justify-center',
                            active
                              ? 'scale-110 text-primary-foreground shadow-[var(--shadow-glow)]'
                              : 'text-foreground/70 hover:text-foreground bg-secondary hover:bg-accent'
                          )}
                          style={active ? { backgroundColor: `hsl(var(${colorVar}))` } : undefined}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    variant="gym"
                    className="w-full"
                    onClick={handleSaveRpe}
                    disabled={savingRpe}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    Registrar
                  </Button>
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>


          {/* Macro phase banner */}
          {currentPhase && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border-2 border-primary/20 bg-primary/5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <span className={cn('font-semibold text-sm break-words', currentPhase.color)}>
                  Macro {macroNumber} — {currentPhase.name}
                </span>
                <span className="text-xs text-muted-foreground hidden sm:inline break-words">
                  {currentPhase.description}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-mono font-semibold text-primary">{currentPhase.repRange}</span>
                <span className="text-xs text-muted-foreground">sugerido</span>
              </div>
            </div>
          )}



          {/* Load distribution badge */}
          {loadEntry && (
            <div className="flex items-center justify-between p-3 rounded-xl border-2 border-primary/30 bg-primary/5">
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="w-5 h-5 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm">
                    Semana {loadEntry.semana_numero}
                    {loadEntry.fase && <span className="text-muted-foreground"> · {loadEntry.fase}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Trabajamos al <span className="text-primary font-semibold">{Math.round(loadEntry.porcentaje_carga * 100)}%</span>
                    {loadEntry.reps_default && <> · {loadEntry.reps_default} reps</>}
                  </p>
                </div>
              </div>
            </div>
          )}


          {Object.keys(aiRecommendations).length > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Pesos recomendados por KIFIT — tócalos para editarlos
            </div>
          )}

          {sortedBlocks.map(([bloqueNum, blockExercises]) => {
            const isBlockSaved = savedBlocks.has(bloqueNum);
            return (
              <Collapsible key={bloqueNum} defaultOpen className={cn(
                'border-2 rounded-xl transition-colors',
                isBlockSaved ? 'border-green-500/40 bg-green-500/5' : 'border-primary/20'
              )}>
                <CollapsibleTrigger className="w-full flex items-center justify-between gap-2 p-4 group">
                  <div className="flex items-center gap-2 min-w-0">
                    <Layers className="w-5 h-5 text-primary shrink-0" />
                    <span className="font-display font-semibold text-primary text-left">
                      {blockExercises[0]?.notas?.startsWith('Estación') ? `Estación ${bloqueNum}` : getBlockName(bloqueNum)}
                    </span>
                    {isBlockSaved && <Check className="w-5 h-5 text-green-500 shrink-0" />}
                  </div>
                  <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 transition-transform group-data-[state=open]:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="px-4 pb-4 space-y-4">

                {blockExercises.map((exercise) => {
                  const displayName = getDisplayName(exercise.id, exercise.nombre);
                  const overridden = isOverridden(exercise.id);
                  return (
                  <div key={exercise.id} className="glass-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center font-bold text-primary shrink-0">
                          {exercise.orden}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold break-words">{displayName}</h3>
                            {overridden && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/15 text-primary font-semibold"
                                title={`Original: ${exercise.nombre}`}
                              >
                                <Sparkles className="w-3 h-3" /> Personalizado
                              </span>
                            )}
                          </div>
                          {(() => {
                            const repsDisplay = getRepsOverride(exercise.id, exercise.reps_objetivo);
                            const repsCustom = isRepsOverridden(exercise.id);
                            const sug = suggestionFor(exercise.id);
                            return (
                              <>
                                <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => canOverride && openRepsEditor(exercise.id, exercise.reps_objetivo)}
                                    className={cn(
                                      'inline-flex items-center gap-1',
                                      canOverride && 'hover:text-primary cursor-pointer underline decoration-dotted underline-offset-2'
                                    )}
                                    title={canOverride ? 'Editar reps' : undefined}
                                  >
                                    {exercise.series_objetivo}×{repsDisplay}
                                    {repsCustom && <Sparkles className="w-3 h-3 text-primary" />}
                                  </button>
                                  {exercise.cargas_referencia && (
                                    <Popover>
                                      <PopoverTrigger asChild>
                                        <button
                                          type="button"
                                          className="underline decoration-dotted underline-offset-2 hover:text-primary cursor-pointer"
                                        >
                                          RIR {exercise.cargas_referencia}
                                        </button>
                                      </PopoverTrigger>
                                      <PopoverContent
                                        side="top"
                                        align="start"
                                        className="w-[260px] max-w-[calc(100vw-2rem)] text-xs leading-relaxed"
                                      >
                                        <p className="font-semibold text-primary mb-1">RIR — Repeticiones en Reserva</p>
                                        <p className="text-muted-foreground">
                                          Cuántas reps podrías hacer más al terminar la serie sin fallar. Ej: RIR 2 = te quedan 2 reps en el tanque.
                                        </p>
                                      </PopoverContent>
                                    </Popover>
                                  )}
                                  {!aiRecommendations[exercise.id] && sug && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/15 text-primary font-semibold text-[10px]">
                                      💡 Sugerido: {sug.peso} kg
                                      <span className="text-primary/70 font-normal">(1RM ~{sug.oneRM})</span>
                                    </span>
                                  )}
                                </p>
                                {(() => {
                                  const prev = lastWeekByExercise[exercise.id];
                                  if (!prev || (prev.peso == null && prev.reps == null)) return null;
                                  const pesoTxt = prev.peso != null ? `${prev.peso} kg` : '—';
                                  const repsTxt = prev.reps != null ? `${prev.reps} reps` : '—';
                                  return (
                                    <p className="text-[11px] text-muted-foreground/80 mt-0.5">
                                      Última vez: {pesoTxt} × {repsTxt} (hace 7 días)
                                    </p>
                                  );
                                })()}
                              </>
                            );
                          })()}

                        </div>

                      </div>
                      <div className="flex gap-1 shrink-0">
                        {canOverride && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openOverrideDialog(exercise.id, exercise.nombre)}
                            title="Sustituir ejercicio"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => removeSerie(exercise.id)} disabled={exercise.logs.length <= 1}>
                          <Minus className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => addSerie(exercise.id)}>
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {(() => {
                        const exType = getExerciseInputType(exercise);
                        if (exType === 'salto') {
                          return (
                            <>
                              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground font-medium px-1">
                                <div>Serie</div>
                                <div>Reps</div>
                              </div>
                              {exercise.logs.map((log, logIndex) => (
                                <div key={log.serie} className={cn(
                                  'grid grid-cols-2 gap-2 items-center p-2 rounded-lg transition-colors',
                                  log.saved ? 'bg-green-500/10' : 'bg-secondary/50'
                                )}>
                                  <div className="font-semibold text-sm">Serie {log.serie}</div>
                                  <Input type="number" placeholder="0" value={log.reps}
                                    onChange={(e) => updateLog(exercise.id, logIndex, 'reps', e.target.value)} className="h-9" />
                                </div>
                              ))}
                            </>
                          );
                        }
                        if (exType === 'peso_corporal') {
                          return (
                            <>
                              <div className="text-xs text-muted-foreground px-1">
                                Peso corporal · BW = <span className="text-primary font-semibold">{bwKg ? `${bwKg} kg` : 'sin InBody'}</span>
                              </div>
                              <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground font-medium px-1">
                                <div>Serie</div>
                                <div>Carga</div>
                                <div>Reps</div>
                              </div>
                              {exercise.logs.map((log, logIndex) => (
                                <div key={log.serie} className={cn(
                                  'grid grid-cols-3 gap-2 items-center p-2 rounded-lg transition-colors',
                                  log.saved ? 'bg-green-500/10' : 'bg-secondary/50'
                                )}>
                                  <div className="font-semibold text-sm">Serie {log.serie}</div>
                                  <span className="text-sm font-medium px-2 py-1 rounded bg-primary/10 text-primary text-center">
                                    BW {bwKg ? `(${bwKg})` : ''}
                                  </span>
                                  <Input type="number" placeholder="0" value={log.reps}
                                    onChange={(e) => updateLog(exercise.id, logIndex, 'reps', e.target.value)} className="h-9" />
                                </div>
                              ))}
                            </>
                          );
                        }
                        if (exType === 'bw_lastre') {
                          return (
                            <>
                              <div className="text-xs text-muted-foreground px-1">
                                BW = <span className="text-primary font-semibold">{bwKg ? `${bwKg} kg` : 'sin InBody'}</span> · elige modo por serie
                              </div>
                              <div className="hidden sm:grid grid-cols-[1fr_2fr_1fr_1fr] gap-2 text-xs text-muted-foreground font-medium px-1">
                                <div>Serie</div>
                                <div>Modo</div>
                                <div>Extra (kg)</div>
                                <div>Reps</div>
                              </div>
                              {exercise.logs.map((log, logIndex) => {
                                const mode = log.bwMode ?? 'bw';
                                const needsExtra = mode === 'bw_plus' || mode === 'bw_minus' || mode === 'banda_plus';
                                const isBand = mode === 'banda' || mode === 'banda_plus';
                                return (
                                  <div key={log.serie} className={cn(
                                    'rounded-lg transition-colors p-2',
                                    log.saved ? 'bg-green-500/10' : 'bg-secondary/50'
                                  )}>
                                    <div className="flex flex-col gap-2 sm:grid sm:grid-cols-[1fr_2fr_1fr_1fr] sm:gap-2 sm:items-center">
                                      {/* Móvil: línea 1 — Serie + Modo */}
                                      <div className="flex items-center gap-2 sm:contents">
                                        <div className="font-semibold text-sm shrink-0 sm:w-auto">Serie {log.serie}</div>
                                        <select
                                          value={mode}
                                          onChange={(e) => updateMode(exercise.id, logIndex, e.target.value as BWMode)}
                                          className="h-9 rounded-md border border-input bg-background px-2 text-sm flex-1 sm:flex-none"
                                        >
                                          {BW_MODES.map(m => (
                                            <option key={m} value={m}>{BW_MODE_LABELS[m]}</option>
                                          ))}
                                        </select>
                                      </div>
                                      {/* Móvil: línea 2 — Extra + Reps */}
                                      <div className="grid grid-cols-2 gap-2 sm:contents">
                                        <Input type="number" placeholder={needsExtra ? 'Extra kg' : '—'} disabled={!needsExtra}
                                          value={log.peso}
                                          onChange={(e) => updateLog(exercise.id, logIndex, 'peso', e.target.value)} className="h-9" />
                                        <Input type="number" placeholder="Reps" value={log.reps}
                                          onChange={(e) => updateLog(exercise.id, logIndex, 'reps', e.target.value)} className="h-9" />
                                      </div>
                                    </div>

                                    {isBand && (
                                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                                        <span className="text-xs text-muted-foreground">Banda:</span>
                                        {BAND_COLORS.map(c => {
                                          const active = (log.bandColor ?? 'rojo') === c.value;
                                          return (
                                            <button
                                              type="button"
                                              key={c.value}
                                              onClick={() => updateBandColor(exercise.id, logIndex, c.value)}
                                              className={cn(
                                                'flex items-center gap-1.5 px-2 py-1 rounded-md text-xs border transition-colors',
                                                active ? 'border-primary bg-primary/10 text-primary' : 'border-input hover:bg-accent'
                                              )}
                                              aria-label={`Banda ${c.label}`}
                                            >
                                              <span className={cn('h-3 w-3 rounded-full', c.dot)} />
                                              {c.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </>
                          );
                        }
                        // normal
                        return (
                          <>
                            <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground font-medium px-1">
                              <div>Serie</div>
                              <div>Peso (kg)</div>
                              <div>Reps</div>
                            </div>
                            {exercise.logs.map((log, logIndex) => (
                              <div key={log.serie} className={cn(
                                'grid grid-cols-3 gap-2 items-center p-2 rounded-lg transition-colors',
                                log.saved ? 'bg-green-500/10' : 'bg-secondary/50'
                              )}>
                                <div className="font-semibold text-sm">Serie {log.serie}</div>
                                {log.aiSuggested && aiRecommendations[exercise.id] ? (
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Input type="number" placeholder="0" value={log.peso}
                                        onChange={(e) => updateLog(exercise.id, logIndex, 'peso', e.target.value)}
                                        className="h-9 text-primary font-semibold border-primary/40 cursor-pointer" />
                                    </PopoverTrigger>
                                    <PopoverContent side="top" align="start" className="w-[220px] max-w-[calc(100vw-2rem)] text-xs leading-relaxed">
                                      <p className="font-semibold text-primary mb-1 flex items-center gap-1"><Sparkles className="w-3 h-3" /> KIFIT recomienda</p>
                                      <p className="text-muted-foreground">{aiRecommendations[exercise.id].explanation}</p>
                                    </PopoverContent>
                                  </Popover>
                                ) : (
                                  <Input type="number" placeholder="0" value={log.peso}
                                    onChange={(e) => updateLog(exercise.id, logIndex, 'peso', e.target.value)}
                                    className="h-9" />
                                )}
                                <Input type="number" placeholder="0" value={log.reps}
                                  onChange={(e) => updateLog(exercise.id, logIndex, 'reps', e.target.value)} className="h-9" />
                              </div>
                            ))}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                  );
                })}

                <Button
                  variant={isBlockSaved ? 'success' : 'gym'}
                  className="w-full"
                  onClick={() => saveBlock(bloqueNum)}
                  disabled={savingBlock === bloqueNum}
                >
                  {isBlockSaved ? (
                    <><Check className="w-4 h-4 mr-2" />Bloque registrado</>
                  ) : (
                    <><Save className="w-4 h-4 mr-2" />Registrar bloque {bloqueNum}</>
                  )}
                </Button>
                <RestTimer />
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>
      )}

      {/* RPE Dialog — escala visual 0-10 */}
      <Dialog open={rpeDialogOpen} onOpenChange={setRpeDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-center">
              <Dumbbell className="w-8 h-8 mx-auto mb-2 text-primary" />
              ¿Qué tan duro fue el entrenamiento?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            {/* Valor + emoji + label */}
            <div className="text-center">
              <div className="text-6xl mb-1">
                {rpeValue <= 3 ? '😌' : rpeValue <= 5 ? '🙂' : rpeValue <= 7 ? '😤' : rpeValue <= 9 ? '🥵' : '🔥'}
              </div>
              <div className="text-5xl font-bold gradient-text">{rpeValue}</div>
              <div className="text-sm text-muted-foreground font-medium mt-1">{RPE_LABELS[rpeValue]}</div>
            </div>

            {/* Termómetro */}
            <div className="space-y-1">
              <div className="relative h-3 rounded-full overflow-hidden bg-secondary">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
                  style={{
                    width: `${(rpeValue / 10) * 100}%`,
                    background: 'linear-gradient(90deg, hsl(var(--success)), hsl(var(--warning)) 55%, hsl(var(--destructive)))',
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground px-0.5">
                <span>0 · Sin esfuerzo</span>
                <span>10 · Máximo</span>
              </div>
            </div>

            {/* Botones 0–10 */}
            <div className="grid grid-cols-11 gap-1">
              {Array.from({ length: 11 }, (_, i) => i).map((n) => {
                const active = n === rpeValue;
                // color por tramo
                const colorVar = n <= 3 ? '--success' : n <= 6 ? '--warning' : '--destructive';
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRpeValue(n)}
                    aria-label={`RPE ${n}`}
                    className={cn(
                      'aspect-square rounded-md text-sm font-bold transition-all flex items-center justify-center',
                      active
                        ? 'scale-110 text-primary-foreground shadow-[var(--shadow-glow)]'
                        : 'text-foreground/70 hover:text-foreground bg-secondary hover:bg-accent'
                    )}
                    style={active ? { backgroundColor: `hsl(var(${colorVar}))` } : undefined}
                  >
                    {n}
                  </button>
                );
              })}
            </div>

            <Button variant="gym" className="w-full" size="lg" onClick={handleSaveRpe} disabled={savingRpe}>
              <Save className="w-4 h-4 mr-2" />
              Guardar sensación
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Override exercise dialog */}
      <Dialog open={!!overrideTarget} onOpenChange={(open) => !open && setOverrideTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Sustituir ejercicio</DialogTitle>
            <DialogDescription>
              Cambiá el nombre por uno equivalente. Solo lo verás vos; no afecta al grupo.
            </DialogDescription>
          </DialogHeader>
          {overrideTarget && (
            <div className="space-y-4 pt-2">
              <div className="text-xs text-muted-foreground">
                Original: <span className="font-medium text-foreground">{overrideTarget.original}</span>
              </div>
              <div>
                <label className="text-sm font-medium">Sustituir por…</label>
                <Input
                  value={overrideInput}
                  onChange={(e) => setOverrideInput(e.target.value)}
                  placeholder="Ej: Prensa 45°"
                  autoFocus
                />
              </div>
              <div className="flex justify-between gap-2">
                {isOverridden(overrideTarget.id) ? (
                  <Button variant="outline" onClick={handleOverrideClear} disabled={overrideSaving}>
                    <RotateCcw className="w-4 h-4 mr-1" /> Restaurar
                  </Button>
                ) : <span />}
                <Button variant="gym" onClick={handleOverrideSave} disabled={overrideSaving || !overrideInput.trim()}>
                  <Save className="w-4 h-4 mr-1" /> Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit reps dialog */}
      <Dialog open={!!repsEditTarget} onOpenChange={(open) => !open && setRepsEditTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar repeticiones</DialogTitle>
            <DialogDescription>
              Cambiá las reps para vos. No afecta al grupo.
            </DialogDescription>
          </DialogHeader>
          {repsEditTarget && (
            <div className="space-y-4 pt-2">
              <div className="text-xs text-muted-foreground">
                Original: <span className="font-medium text-foreground">{repsEditTarget.original}</span>
              </div>
              <div>
                <label className="text-sm font-medium">Mis reps</label>
                <Input
                  value={repsEditInput}
                  onChange={(e) => setRepsEditInput(e.target.value)}
                  placeholder="Ej: 8-10"
                  autoFocus
                />
              </div>
              <div className="flex justify-between gap-2">
                {isRepsOverridden(repsEditTarget.id) ? (
                  <Button variant="outline" onClick={handleRepsEditClear} disabled={repsEditSaving}>
                    <RotateCcw className="w-4 h-4 mr-1" /> Restaurar
                  </Button>
                ) : <span />}
                <Button variant="gym" onClick={handleRepsEditSave} disabled={repsEditSaving || !repsEditInput.trim()}>
                  <Save className="w-4 h-4 mr-1" /> Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Wellness dialog */}
      <Dialog open={wellnessDialogOpen} onOpenChange={setWellnessDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Encuesta de salud</DialogTitle>
            <DialogDescription>Cuéntanos cómo te sientes hoy</DialogDescription>
          </DialogHeader>
          {wellnessStep === 'result' ? (
            <WellnessResult
              wellnessScore={wellnessScore}
              alertStatus={alertStatus}
              onContinue={() => { setWellnessDialogOpen(false); setWellnessStep('training'); }}
            />
          ) : (
            <WellnessQuestionnaire onComplete={handleWellnessComplete} saving={savingWellness} />
          )}
        </DialogContent>
      </Dialog>
    </div>

  );
}
