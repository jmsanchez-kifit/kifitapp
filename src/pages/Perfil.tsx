import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Activity, Target, Plus, Trash2, Save, User, CalendarCheck } from 'lucide-react';
import { toLocalDateString, getMonday } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PushActivationCard } from '@/components/notifications/PushActivationCard';
import {
  computeGoalProgressDetailed,
  diasRestantes,
  epley1RM,
  STATUS_LABEL,
  type StudentGoal,
  type GoalEstado,
  type GoalTipo,
} from '@/lib/goalProgress';

import { fetchUserExerciseMaxes } from '@/lib/exerciseStats';


interface InBody {
  id: string;
  fecha: string;
  peso_corporal: number;
  masa_muscular: number | null;
  grasa_corporal: number | null;
  porcentaje_grasa: number | null;
  archivo_url: string | null;
}

interface ExerciseOption {
  id: string;
  nombre: string;
}

const ESTADO_LABEL: Record<GoalEstado, string> = {
  en_progreso: 'En progreso',
  cumplido: 'Cumplido',
  pausado: 'Pausado',
};

export default function Perfil() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);

  // InBody
  const [inbodyList, setInbodyList] = useState<InBody[]>([]);
  const [inbForm, setInbForm] = useState({
    fecha: new Date().toISOString().slice(0, 10),
    peso_corporal: '',
    masa_muscular: '',
    grasa_corporal: '',
    porcentaje_grasa: '',
  });
  const [savingInb, setSavingInb] = useState(false);

  // Goals
  const [goals, setGoals] = useState<StudentGoal[]>([]);
  const [exercises, setExercises] = useState<ExerciseOption[]>([]);
  const [exerciseMax, setExerciseMax] = useState<Record<string, number | null>>({});
  const [exerciseMax1RM, setExerciseMax1RM] = useState<Record<string, number | null>>({});
  const [trainingDates, setTrainingDates] = useState<string[]>([]);
  const [streak, setStreak] = useState<number>(0);
  const [goalForm, setGoalForm] = useState({
    tipo: 'principal' as GoalTipo,
    titulo: '',
    metric: 'libre',
    exercise_id: '',
    valor_inicial: '',
    valor_objetivo: '',
    fecha_objetivo: '',
  });
  const [savingGoal, setSavingGoal] = useState(false);

  // Plan contratado
  const [planForm, setPlanForm] = useState({
    plan_nombre: 'Personalizado',
    frecuencia_semanal: '3',
    fecha_inicio: new Date().toISOString().slice(0, 10),
  });
  const [planExists, setPlanExists] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [weekTrainings, setWeekTrainings] = useState(0);

  useEffect(() => {
    if (!user) return;
    loadAll();
  }, [user]);

  async function loadAll() {
    if (!user) return;
    setLoading(true);

    const monday = getMonday(new Date());
    const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
    const weekStart = toLocalDateString(monday);
    const weekEnd = toLocalDateString(sunday);

    const [{ data: inb }, { data: gs }, maxes, { data: allEx }, { data: plan }, { data: weekLogs }] = await Promise.all([
      supabase
        .from('inbody_measurements')
        .select('*')
        .eq('user_id', user.id)
        .order('fecha', { ascending: false }),
      supabase
        .from('student_goals')
        .select('*')
        .eq('user_id', user.id)
        .order('tipo', { ascending: true })
        .order('created_at', { ascending: false }),
      fetchUserExerciseMaxes(user.id),
      supabase
        .from('exercises')
        .select('id, nombre')
        .order('nombre', { ascending: true }),
      supabase
        .from('student_plans')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('exercise_logs')
        .select('fecha')
        .eq('user_id', user.id)
        .gte('fecha', weekStart)
        .lte('fecha', weekEnd),
    ]);

    if (plan) {
      setPlanExists(true);
      setPlanForm({
        plan_nombre: plan.plan_nombre,
        frecuencia_semanal: String(plan.frecuencia_semanal),
        fecha_inicio: plan.fecha_inicio,
      });
    } else {
      setPlanExists(false);
    }
    setWeekTrainings(new Set((weekLogs ?? []).map((l) => l.fecha)).size);

    setInbodyList((inb ?? []) as InBody[]);
    setGoals((gs ?? []) as StudentGoal[]);

    const maxMap = maxes.maxKg;
    const max1RM = maxes.max1RM;
    const fechasSet = new Set(maxes.fechas);
    setTrainingDates(maxes.fechas);
    setExerciseMax1RM(max1RM);


    // Racha semanal según frecuencia del plan
    const objetivoSemanal = plan?.frecuencia_semanal ?? 3;
    const mondayOf = (d: Date) => getMonday(d);
    const countWeek = (mon: Date) => {
      let c = 0;
      for (let i = 0; i < 6; i++) {
        const cur = new Date(mon); cur.setDate(mon.getDate() + i);
        if (fechasSet.has(toLocalDateString(cur))) c++;
      }
      return c;
    };
    let s = 0;
    const currentMon = mondayOf(new Date());
    if (countWeek(currentMon) >= objetivoSemanal) s++;
    const back = new Date(currentMon);
    for (let i = 0; i < 52; i++) {
      back.setDate(back.getDate() - 7);
      if (countWeek(back) >= objetivoSemanal) s++;
      else break;
    }
    setStreak(s);


    // Filtrar a patrones principales y deduplicar por nombre normalizado
    const PATRONES = [
      /sentadilla/i,
      /peso muerto|deadlift/i,
      /press banca|bench/i,
      /press (militar|hombro|de hombro|push)/i,
      /push press/i,
      /domin/i, // dominada
      /\bremo\b|row\b/i,
      /hip thrust|empuje de cadera/i,
      /arranque|snatch/i,
      /cargada|clean/i,
      /zancada|lunge|split squat/i,
      /fondo|dip/i,
    ];
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const seen = new Set<string>();
    const filtered: ExerciseOption[] = [];
    for (const e of allEx ?? []) {
      if (!PATRONES.some((re) => re.test(e.nombre))) continue;
      const key = norm(e.nombre);
      if (seen.has(key)) continue;
      seen.add(key);
      filtered.push({ id: e.id, nombre: e.nombre });
    }
    filtered.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    setExercises(filtered);
    setExerciseMax(maxMap);
    setLoading(false);
  }

  async function saveInBody(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!inbForm.peso_corporal) {
      toast.error('El peso corporal es obligatorio');
      return;
    }
    setSavingInb(true);

    const archivo_url: string | null = null;

    const { error } = await supabase.from('inbody_measurements').insert({
      user_id: user.id,
      fecha: inbForm.fecha,
      peso_corporal: parseFloat(inbForm.peso_corporal),
      masa_muscular: inbForm.masa_muscular ? parseFloat(inbForm.masa_muscular) : null,
      grasa_corporal: inbForm.grasa_corporal ? parseFloat(inbForm.grasa_corporal) : null,
      porcentaje_grasa: inbForm.porcentaje_grasa ? parseFloat(inbForm.porcentaje_grasa) : null,
      archivo_url,
    });
    setSavingInb(false);
    if (error) {
      toast.error('No se pudo guardar la medición');
      return;
    }
    toast.success('Medición InBody guardada');
    setInbForm({
      fecha: new Date().toISOString().slice(0, 10),
      peso_corporal: '',
      masa_muscular: '',
      grasa_corporal: '',
      porcentaje_grasa: '',
    });
    loadAll();
  }

  async function openInbodyFile(path: string) {
    const { data, error } = await supabase.storage.from('inbody-files').createSignedUrl(path, 60);
    if (error || !data) { toast.error('No se pudo abrir el archivo'); return; }
    window.open(data.signedUrl, '_blank');
  }

  async function deleteInBody(id: string) {
    const { error } = await supabase.from('inbody_measurements').delete().eq('id', id);
    if (error) toast.error('No se pudo eliminar');
    else loadAll();
  }

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!goalForm.titulo) {
      toast.error('Ingresa un título');
      return;
    }
    setSavingGoal(true);
    const metric = goalForm.metric === 'libre' ? null : goalForm.metric;
    const { error } = await supabase.from('student_goals').insert({
      user_id: user.id,
      tipo: goalForm.tipo,
      titulo: goalForm.titulo,
      metric,
      exercise_id: (metric === 'peso_ejercicio' || metric === 'rm_ejercicio') && goalForm.exercise_id ? goalForm.exercise_id : null,
      valor_inicial: goalForm.valor_inicial ? parseFloat(goalForm.valor_inicial) : null,
      valor_objetivo: goalForm.valor_objetivo ? parseFloat(goalForm.valor_objetivo) : null,
      fecha_objetivo: goalForm.fecha_objetivo || null,
      estado: 'en_progreso',
    });
    setSavingGoal(false);
    if (error) {
      toast.error('No se pudo guardar el objetivo');
      return;
    }
    toast.success('Objetivo agregado');
    setGoalForm({
      tipo: 'secundario',
      titulo: '',
      metric: 'libre',
      exercise_id: '',
      valor_inicial: '',
      valor_objetivo: '',
      fecha_objetivo: '',
    });
    loadAll();
  }

  async function updateGoalEstado(id: string, estado: GoalEstado) {
    const { error } = await supabase.from('student_goals').update({ estado }).eq('id', id);
    if (error) toast.error('No se pudo actualizar');
    else loadAll();
  }

  async function deleteGoal(id: string) {
    const { error } = await supabase.from('student_goals').delete().eq('id', id);
    if (error) toast.error('No se pudo eliminar');
    else loadAll();
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSavingPlan(true);
    const payload = {
      user_id: user.id,
      plan_nombre: planForm.plan_nombre,
      frecuencia_semanal: parseInt(planForm.frecuencia_semanal, 10),
      fecha_inicio: planForm.fecha_inicio,
    };
    const { error } = await supabase
      .from('student_plans')
      .upsert(payload, { onConflict: 'user_id' });
    setSavingPlan(false);
    if (error) {
      toast.error('No se pudo guardar el plan');
      return;
    }
    toast.success('Plan guardado');
    loadAll();
  }

  const ultima = inbodyList[0];
  const diasEntrenadosDesde = (fechaIso: string) =>
    trainingDates.filter((d) => d >= fechaIso).length;
  const ctx = {
    pesoCorporalActual: ultima?.peso_corporal ?? null,
    porcentajeGrasaActual: ultima?.porcentaje_grasa ?? null,
    masaMuscularActual: ultima?.masa_muscular ?? null,
    exerciseMaxKg: exerciseMax,
    exerciseMax1RM,
    diasEntrenadosDesde,
    rachaSemanasActual: streak,
    frecuenciaSemanal: parseInt(planForm.frecuencia_semanal, 10) || 3,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in max-w-4xl">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <User className="w-8 h-8 text-primary" />
          Mi perfil
        </h1>
        <p className="text-muted-foreground mt-1">
          Tus datos InBody y objetivos personales
        </p>
      </div>

      <Tabs defaultValue="plan" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4 max-w-2xl">
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="inbody">InBody</TabsTrigger>
          <TabsTrigger value="objetivos">Objetivos</TabsTrigger>
          <TabsTrigger value="notificaciones">Avisos</TabsTrigger>
        </TabsList>

      <TabsContent value="plan" className="space-y-4">
      {/* Plan contratado */}
      <section className="glass-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarCheck className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-semibold">Mi plan contratado</h2>
        </div>

        {planExists && (() => {
          const freq = parseInt(planForm.frecuencia_semanal, 10) || 1;
          const pct = Math.round((Math.min(weekTrainings, freq) / freq) * 100);
          return (
            <div className="rounded-xl bg-primary/10 p-4 space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Plan actual</p>
                  <p className="text-xl font-bold">{planForm.plan_nombre} · {freq}× por semana</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Adherencia esta semana</p>
                  <p className="text-3xl font-bold text-primary">{weekTrainings}<span className="text-base text-muted-foreground">/{freq}</span></p>
                </div>
              </div>
              <Progress value={pct} className="h-3" />
              <p className="text-xs text-muted-foreground">{pct}% del plan cumplido esta semana</p>
            </div>
          );
        })()}

        <form onSubmit={savePlan} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="md:col-span-2">
            <Label className="text-xs">Plan</Label>
            <Select
              value={planForm.plan_nombre}
              onValueChange={(v) => {
                const freq = v === '2x + sábados' ? '3' : v === '3x + sábados' ? '4' : v === '5x + sábados' ? '6' : planForm.frecuencia_semanal;
                setPlanForm({ ...planForm, plan_nombre: v, frecuencia_semanal: freq });
              }}
            >
              <SelectTrigger><SelectValue placeholder="Selecciona un plan" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="2x + sábados">2× por semana + sábados (3 días)</SelectItem>
                <SelectItem value="3x + sábados">3× por semana + sábados (4 días)</SelectItem>
                <SelectItem value="5x + sábados">5× por semana + sábados (6 días)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Fecha inicio</Label>
            <Input type="date" value={planForm.fecha_inicio}
              onChange={(e) => setPlanForm({ ...planForm, fecha_inicio: e.target.value })} />
          </div>
          <Button type="submit" variant="gym" className="md:col-span-3" disabled={savingPlan}>
            <Save className="w-4 h-4 mr-2" />
            {savingPlan ? 'Guardando…' : planExists ? 'Actualizar plan' : 'Guardar plan'}
          </Button>
        </form>
      </section>
      </TabsContent>

      <TabsContent value="inbody" className="space-y-4">
      {/* InBody */}
      <section className="glass-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-semibold">Datos InBody</h2>
        </div>

        {ultima && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl bg-primary/10 p-4">
              <p className="text-xs text-muted-foreground">Peso corporal (BW)</p>
              <p className="text-2xl font-bold text-primary">{ultima.peso_corporal} kg</p>
            </div>
            <div className="rounded-xl bg-secondary/40 p-4">
              <p className="text-xs text-muted-foreground">Masa muscular</p>
              <p className="text-2xl font-bold">{ultima.masa_muscular ?? '—'} {ultima.masa_muscular ? 'kg' : ''}</p>
            </div>
            <div className="rounded-xl bg-secondary/40 p-4">
              <p className="text-xs text-muted-foreground">Grasa corporal</p>
              <p className="text-2xl font-bold">{ultima.grasa_corporal ?? '—'} {ultima.grasa_corporal ? 'kg' : ''}</p>
            </div>
            <div className="rounded-xl bg-secondary/40 p-4">
              <p className="text-xs text-muted-foreground">% Grasa</p>
              <p className="text-2xl font-bold">{ultima.porcentaje_grasa ?? '—'}{ultima.porcentaje_grasa ? '%' : ''}</p>
            </div>
          </div>
        )}

        <form onSubmit={saveInBody} className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <div>
            <Label className="text-xs">Fecha</Label>
            <Input type="date" value={inbForm.fecha}
              onChange={(e) => setInbForm({ ...inbForm, fecha: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Peso (kg)</Label>
            <Input type="number" step="0.1" placeholder="70.5"
              value={inbForm.peso_corporal}
              onChange={(e) => setInbForm({ ...inbForm, peso_corporal: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Masa muscular</Label>
            <Input type="number" step="0.1" placeholder="kg"
              value={inbForm.masa_muscular}
              onChange={(e) => setInbForm({ ...inbForm, masa_muscular: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Grasa (kg)</Label>
            <Input type="number" step="0.1" placeholder="kg"
              value={inbForm.grasa_corporal}
              onChange={(e) => setInbForm({ ...inbForm, grasa_corporal: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">% Grasa</Label>
            <Input type="number" step="0.1" placeholder="%"
              value={inbForm.porcentaje_grasa}
              onChange={(e) => setInbForm({ ...inbForm, porcentaje_grasa: e.target.value })} />
          </div>
          <Button type="submit" variant="gym" className="col-span-2 md:col-span-5" disabled={savingInb}>
            <Save className="w-4 h-4 mr-2" />
            {savingInb ? 'Guardando…' : 'Guardar medición'}
          </Button>
        </form>

        {inbodyList.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground">Historial</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left py-2 px-2">Fecha</th>
                    <th className="text-left py-2 px-2">Peso</th>
                    <th className="text-left py-2 px-2">Músculo</th>
                    <th className="text-left py-2 px-2">Grasa</th>
                    <th className="text-left py-2 px-2">% Grasa</th>
                    <th className="text-left py-2 px-2">Archivo</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {inbodyList.map((m) => (
                    <tr key={m.id} className="border-b border-border/40">
                      <td className="py-2 px-2">{new Date(m.fecha + 'T12:00:00').toLocaleDateString('es-CL')}</td>
                      <td className="py-2 px-2 font-semibold">{m.peso_corporal}</td>
                      <td className="py-2 px-2">{m.masa_muscular ?? '—'}</td>
                      <td className="py-2 px-2">{m.grasa_corporal ?? '—'}</td>
                      <td className="py-2 px-2">{m.porcentaje_grasa ?? '—'}</td>
                      <td className="py-2 px-2">
                        {m.archivo_url ? (
                          <Button variant="link" size="sm" className="h-auto p-0 text-primary"
                            onClick={() => openInbodyFile(m.archivo_url!)}>
                            Ver
                          </Button>
                        ) : '—'}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <Button variant="ghost" size="icon" onClick={() => deleteInBody(m.id)}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      </TabsContent>

      <TabsContent value="objetivos" className="space-y-4">
      {/* Goals */}
      <section className="glass-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-semibold">Mis objetivos</h2>
        </div>

        {goals.length > 0 && (
          <div className="space-y-3">
            {goals.map((g) => {
              const detail = computeGoalProgressDetailed(g, ctx);
              const pct = detail.progress;
              const dias = diasRestantes(g.fecha_objetivo);
              const statusColor =
                detail.status === 'adelantado' ? 'bg-primary/20 text-primary border-primary/40' :
                detail.status === 'atrasado' ? 'bg-destructive/15 text-destructive border-destructive/40' :
                detail.status === 'cumplido' ? 'bg-primary/30 text-primary border-primary/50' :
                'bg-secondary/60 text-muted-foreground border-border';
              return (
                <div key={g.id} className="rounded-xl border border-border bg-secondary/30 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs uppercase tracking-wider text-muted-foreground">{g.tipo}</span>
                        <h3 className="font-semibold">{g.titulo}</h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border ${statusColor}`}>
                          {STATUS_LABEL[detail.status]}
                        </span>
                        {detail.source === 'actividad' && (
                          <span className="text-[10px] text-muted-foreground">· estimado por actividad</span>
                        )}
                      </div>
                      {g.fecha_objetivo && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Meta: {new Date(g.fecha_objetivo + 'T12:00:00').toLocaleDateString('es-CL')}
                          {dias !== null && dias >= 0 && ` · ${dias} día${dias === 1 ? '' : 's'} restantes`}
                          {dias !== null && dias < 0 && ' · vencida'}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1 items-center">
                      <Select value={g.estado} onValueChange={(v) => updateGoalEstado(g.id, v as GoalEstado)}>
                        <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {(['en_progreso', 'cumplido', 'pausado'] as GoalEstado[]).map((e) => (
                            <SelectItem key={e} value={e}>{ESTADO_LABEL[e]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button variant="ghost" size="icon" onClick={() => deleteGoal(g.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1 relative">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">
                        Avance{detail.expected !== null && ` · esperado ${detail.expected}%`}
                      </span>
                      <span className="font-bold text-primary">{pct}%</span>
                    </div>
                    <div className="relative">
                      <Progress value={pct} className="h-2" />
                      {detail.expected !== null && (
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-foreground/60"
                          style={{ left: `${detail.expected}%` }}
                          title={`Esperado: ${detail.expected}%`}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={saveGoal} className="space-y-3 border-t border-border pt-4">
          <h3 className="font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4" /> Nuevo objetivo
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Tipo</Label>
              <Select value={goalForm.tipo} onValueChange={(v) => setGoalForm({ ...goalForm, tipo: v as GoalTipo })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="principal">Principal</SelectItem>
                  <SelectItem value="secundario">Secundario</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Título</Label>
              <Input placeholder="Ej: Subir 10 kg en sentadilla"
                value={goalForm.titulo}
                onChange={(e) => setGoalForm({ ...goalForm, titulo: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Métrica</Label>
              <Select value={goalForm.metric} onValueChange={(v) => setGoalForm({ ...goalForm, metric: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="libre">Libre / cualitativa</SelectItem>
                  <SelectItem value="peso_corporal">Peso corporal (InBody)</SelectItem>
                  <SelectItem value="grasa_corporal">% Grasa corporal (InBody)</SelectItem>
                  <SelectItem value="masa_muscular">Masa muscular (InBody)</SelectItem>
                  <SelectItem value="peso_ejercicio">Peso máximo en ejercicio</SelectItem>
                  <SelectItem value="rm_ejercicio">1RM estimado en ejercicio</SelectItem>
                  <SelectItem value="asistencia">Nº de entrenos en el período</SelectItem>
                  <SelectItem value="racha_semanal">Racha semanal cumpliendo plan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(goalForm.metric === 'peso_ejercicio' || goalForm.metric === 'rm_ejercicio') && (
              <div>
                <Label className="text-xs">Ejercicio</Label>
                <Select value={goalForm.exercise_id} onValueChange={(v) => setGoalForm({ ...goalForm, exercise_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                  <SelectContent>
                    {exercises.map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label className="text-xs">Valor inicial</Label>
              <Input type="number" step="0.1"
                value={goalForm.valor_inicial}
                onChange={(e) => setGoalForm({ ...goalForm, valor_inicial: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Valor objetivo</Label>
              <Input type="number" step="0.1"
                value={goalForm.valor_objetivo}
                onChange={(e) => setGoalForm({ ...goalForm, valor_objetivo: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Fecha objetivo</Label>
              <Input type="date"
                value={goalForm.fecha_objetivo}
                onChange={(e) => setGoalForm({ ...goalForm, fecha_objetivo: e.target.value })} />
            </div>
          </div>
          <Button type="submit" variant="gym" disabled={savingGoal}>
            <Save className="w-4 h-4 mr-2" />
            {savingGoal ? 'Guardando…' : 'Agregar objetivo'}
          </Button>
        </form>
      </section>
      </TabsContent>

      <TabsContent value="notificaciones" className="space-y-4">
        <PushActivationCard />
      </TabsContent>
      </Tabs>
    </div>
  );
}
