import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const WEEKS_PER_CYCLE = 5;
const PHASE_NAMES = ['Hipertrofia', 'Fuerza Submáxima', 'Fuerza', 'Fuerza Máx + Contraste', 'Descarga'];
const PHASE_REP_RANGES = ['10-12', '8-10', '6-8', '3-6', 'Descarga'];

function getCurrentPhaseName(programStartDate: string): string {
  const start = new Date(programStartDate);
  const now = new Date();
  const diffWeeks = Math.floor((now.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000));
  if (diffWeeks < 0) return PHASE_NAMES[0];
  const weekInCycle = diffWeeks % WEEKS_PER_CYCLE;
  return PHASE_NAMES[Math.min(weekInCycle, PHASE_NAMES.length - 1)];
}

function getCurrentPhaseRepRange(programStartDate: string): string {
  const start = new Date(programStartDate);
  const now = new Date();
  const diffWeeks = Math.floor((now.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000));
  if (diffWeeks < 0) return PHASE_REP_RANGES[0];
  const weekInCycle = diffWeeks % WEEKS_PER_CYCLE;
  return PHASE_REP_RANGES[Math.min(weekInCycle, PHASE_REP_RANGES.length - 1)];
}

function getWeekNumber(programStartDate: string): number {
  const start = new Date(programStartDate);
  const now = new Date();
  const diffWeeks = Math.floor((now.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000));
  if (diffWeeks < 0) return 1;
  return (diffWeeks % WEEKS_PER_CYCLE) + 1;
}

function roundToHalf(n: number): number {
  return Math.round(n / 2.5) * 2.5;
}

interface ExerciseInput {
  exercise_name: string;
  exercise_id: string;
  series_objetivo: number;
  reps_objetivo: string;
}

interface Recommendation {
  exercise_id: string;
  weight: number;
  explanation: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { exercises, group_id }: { exercises: ExerciseInput[]; group_id: string } = await req.json();
    if (!exercises?.length || !group_id) {
      return new Response(JSON.stringify({ error: 'exercises y group_id son requeridos' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Verificar que el usuario pertenece al grupo solicitado
    const { data: membership } = await admin
      .from('group_members')
      .select('user_id')
      .eq('group_id', group_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!membership) {
      return new Response(JSON.stringify({ error: 'No perteneces a este grupo' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch phase config for the group
    const { data: phaseConfig } = await admin
      .from('group_training_config')
      .select('program_start_date, current_phase_override')
      .eq('group_id', group_id)
      .maybeSingle();

    let phaseName = 'Desconocida';
    let phaseRepRange = '';
    let weekNumber = 1;
    if (phaseConfig?.program_start_date) {
      phaseName = phaseConfig.current_phase_override ?? getCurrentPhaseName(phaseConfig.program_start_date);
      phaseRepRange = getCurrentPhaseRepRange(phaseConfig.program_start_date);
      weekNumber = getWeekNumber(phaseConfig.program_start_date);
    }

    // Fetch current week's load percentage
    const { data: loadData } = await admin
      .from('group_load_distribution')
      .select('porcentaje_carga, fase')
      .eq('group_id', group_id)
      .eq('semana_numero', weekNumber)
      .maybeSingle();
    const porcentajeCarga = loadData?.porcentaje_carga ? Number(loadData.porcentaje_carga) * 100 : null;

    // Fetch today's wellness for the user
    const todayStr = new Date().toISOString().split('T')[0];
    const { data: wellness } = await admin
      .from('wellness_logs')
      .select('alert_status, wellness_score')
      .eq('user_id', user.id)
      .eq('fecha', todayStr)
      .maybeSingle();

    const wellnessAlert = wellness?.alert_status ?? 'green';
    const wellnessScore = wellness?.wellness_score ? Number(wellness.wellness_score) : null;

    // Process each exercise in parallel
    const recommendations = await Promise.all(
      exercises.map(async (ex): Promise<Recommendation | null> => {
        // Fetch exercise history by name match
        const { data: history } = await admin
          .from('exercise_logs')
          .select('fecha, peso_real, reps_reales, serie_numero, exercise_id, exercises!inner(nombre)')
          .eq('user_id', user.id)
          .ilike('exercises.nombre', ex.exercise_name)
          .not('peso_real', 'is', null)
          .order('fecha', { ascending: false })
          .order('serie_numero', { ascending: true })
          .limit(30);

        if (!history?.length || history.length < 2) return null;

        // Group by date and compute best set per session
        const byDate = new Map<string, { maxPeso: number; totalReps: number; sets: number }>();
        for (const log of history) {
          const fecha = log.fecha as string;
          const peso = Number(log.peso_real);
          const reps = Number(log.reps_reales ?? 0);
          const cur = byDate.get(fecha);
          if (!cur) {
            byDate.set(fecha, { maxPeso: peso, totalReps: reps, sets: 1 });
          } else {
            byDate.set(fecha, {
              maxPeso: Math.max(cur.maxPeso, peso),
              totalReps: cur.totalReps + reps,
              sets: cur.sets + 1,
            });
          }
        }

        const sessions = Array.from(byDate.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .slice(0, 6);

        if (sessions.length < 2) return null;

        // Build history text for prompt
        const targetRepsMin = parseInt(ex.reps_objetivo?.split(/[-x×]/)[0] ?? '0') || 0;
        const historyText = sessions
          .map(([fecha, s]) => {
            const completedReps = s.sets > 0 ? Math.round(s.totalReps / s.sets) : 0;
            const completedTarget = targetRepsMin > 0 ? (completedReps >= targetRepsMin ? 'completó reps' : 'no completó reps') : '';
            return `${fecha}: ${s.maxPeso}kg × ${completedReps} reps promedio (${s.sets} series) ${completedTarget}`;
          })
          .join('\n');

        const wellnessLine = wellnessScore !== null
          ? `${wellnessAlert} (${wellnessScore.toFixed(1)}/10)`
          : wellnessAlert;

        const loadLine = porcentajeCarga !== null ? `${porcentajeCarga.toFixed(0)}%` : 'no especificado';

        const prompt = `Eres asistente de un coach de CrossFit/HYROX. Recomienda el peso de entrenamiento aplicando sobrecarga progresiva.

Ejercicio: ${ex.exercise_name}
Fase actual: ${phaseName} — rango de reps objetivo: ${phaseRepRange || ex.reps_objetivo}
Intensidad de la semana: ${loadLine} del máximo
Wellness hoy: ${wellnessLine}
Objetivo hoy: ${ex.series_objetivo} series × ${ex.reps_objetivo} reps

Historial reciente (más reciente primero):
${historyText}

Reglas de sobrecarga progresiva:
- Si completó todas las reps en las últimas 2 sesiones → subir 2.5 a 5 kg
- Si no completó reps en la última sesión → mantener o bajar 2.5 kg
- Fase Descarga → recomendar aproximadamente 50% del peso habitual
- Wellness rojo → reducir 5-10% el peso
- Wellness amarillo → mantener peso actual
- Siempre redondear al múltiplo de 2.5 más cercano

Responde SOLO con JSON válido sin markdown, sin explicación extra:
{"weight": 72.5, "explanation": "frase corta en español de máximo 12 palabras"}`;

        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { maxOutputTokens: 120, temperature: 0.2 },
              }),
            }
          );

          if (!response.ok) return null;

          const aiData = await response.json();
          const text = aiData.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (!jsonMatch) return null;

          const parsed = JSON.parse(jsonMatch[0]);
          const weight = roundToHalf(Number(parsed.weight));
          if (!weight || isNaN(weight) || weight <= 0) return null;

          return {
            exercise_id: ex.exercise_id,
            weight,
            explanation: String(parsed.explanation ?? ''),
          };
        } catch {
          return null;
        }
      })
    );

    const result: Record<string, { weight: number; explanation: string }> = {};
    for (const rec of recommendations) {
      if (rec) result[rec.exercise_id] = { weight: rec.weight, explanation: rec.explanation };
    }

    return new Response(JSON.stringify({ recommendations: result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('recommend-weight error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
