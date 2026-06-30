import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, BarChart, Bar } from 'recharts';
import { Download, Users, TrendingUp, Activity, AlertTriangle } from 'lucide-react';
import { format, startOfWeek, subDays, subWeeks, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { toast } from 'sonner';

interface Group {
  id: string;
  nombre: string;
}

interface MemberAdherence {
  user_id: string;
  nombre: string;
  days_trained: number;
  days_planned: number;
  adherence: number;
}

interface VolumeData {
  semana: string;
  volumen: number;
}

interface WellnessDay {
  fecha: string;
  avg_score: number;
  red_count: number;
  yellow_count: number;
}

export default function Metricas() {
  const { user, role } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [adherenceData, setAdherenceData] = useState<MemberAdherence[]>([]);
  const [volumeData, setVolumeData] = useState<VolumeData[]>([]);
  const [wellnessData, setWellnessData] = useState<WellnessDay[]>([]);
  const [memberCount, setMemberCount] = useState(0);
  const [exporting, setExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  // Fetch groups
  useEffect(() => {
    if (!user) return;
    const fetchGroups = async () => {
      let query = supabase.from('groups').select('id, nombre');
      if (role === 'coach') query = query.eq('coach_id', user.id);
      const { data } = await query;
      if (data && data.length > 0) {
        setGroups(data);
        setSelectedGroup(data[0].id);
      }
      setLoading(false);
    };
    fetchGroups();
  }, [user, role]);

  // Fetch metrics when group changes
  useEffect(() => {
    if (!selectedGroup) return;
    fetchAllMetrics();
  }, [selectedGroup]);

  const fetchAllMetrics = async () => {
    setLoading(true);
    await Promise.all([
      fetchAdherence(),
      fetchVolumeProgression(),
      fetchWellnessSummary(),
    ]);
    setLoading(false);
  };

  const fetchAdherence = async () => {
    // Get members
    const { data: members } = await supabase
      .from('group_members')
      .select('user_id, profiles(nombre)')
      .eq('group_id', selectedGroup);

    if (!members || members.length === 0) {
      setAdherenceData([]);
      setMemberCount(0);
      return;
    }
    setMemberCount(members.length);

    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const weekStr = format(weekStart, 'yyyy-MM-dd');

    // Get planned days for this group/week
    const { data: plans } = await supabase
      .from('weekly_plans')
      .select('dia')
      .eq('group_id', selectedGroup)
      .eq('semana', weekStr);

    const plannedDays = plans ? new Set(plans.map(p => p.dia)).size : 0;

    // Una sola query con .in() para todos los miembros
    const memberIds = members.map(m => m.user_id);
    const { data: allLogs } = await supabase
      .from('exercise_logs')
      .select('user_id, fecha')
      .in('user_id', memberIds)
      .gte('fecha', weekStr)
      .lte('fecha', format(new Date(), 'yyyy-MM-dd'));

    // Agrupar fechas únicas por user_id
    const daysByUser = new Map<string, Set<string>>();
    for (const log of allLogs ?? []) {
      const set = daysByUser.get(log.user_id) ?? new Set<string>();
      set.add(log.fecha);
      daysByUser.set(log.user_id, set);
    }

    const adherenceResults: MemberAdherence[] = members.map((member) => {
      const profileData = member.profiles as any;
      const nombre = profileData?.nombre || 'Sin nombre';
      const uniqueDays = daysByUser.get(member.user_id)?.size ?? 0;
      const adherence = plannedDays > 0 ? Math.round((uniqueDays / plannedDays) * 100) : 0;
      return {
        user_id: member.user_id,
        nombre,
        days_trained: uniqueDays,
        days_planned: plannedDays,
        adherence: Math.min(adherence, 100),
      };
    });

    adherenceResults.sort((a, b) => b.adherence - a.adherence);
    setAdherenceData(adherenceResults);
  };


  const fetchVolumeProgression = async () => {
    const { data: members } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', selectedGroup);

    if (!members || members.length === 0) {
      setVolumeData([]);
      return;
    }

    const memberIds = members.map(m => m.user_id);
    const weeksAgo = subWeeks(new Date(), 8);

    const [{ data: logs }, { data: sessions }] = await Promise.all([
      supabase
        .from('exercise_logs')
        .select('user_id, fecha, peso_real, reps_reales, serie_numero')
        .in('user_id', memberIds)
        .gte('fecha', format(weeksAgo, 'yyyy-MM-dd')),
      supabase
        .from('training_sessions')
        .select('user_id, fecha, rpe')
        .in('user_id', memberIds)
        .gte('fecha', format(weeksAgo, 'yyyy-MM-dd')),
    ]);

    if (!logs || logs.length === 0) {
      setVolumeData([]);
      return;
    }

    // Index RPE by user+fecha
    const rpeIdx = new Map<string, number>();
    for (const s of sessions ?? []) {
      if (s.fecha && s.rpe != null) rpeIdx.set(`${s.user_id}|${s.fecha}`, Number(s.rpe));
    }

    // Daily kg-volume per user+fecha
    const dailyVol = new Map<string, number>();
    for (const log of logs) {
      const key = `${log.user_id}|${log.fecha}`;
      const vol = (log.peso_real || 0) * (log.reps_reales || 0);
      dailyVol.set(key, (dailyVol.get(key) || 0) + vol);
    }

    // Apply RPE (default 5) and group by week
    const weekMap = new Map<string, number>();
    for (const [key, vol] of dailyVol.entries()) {
      const [, fecha] = key.split('|');
      const rpe = rpeIdx.get(key) ?? 5;
      const wStart = startOfWeek(parseISO(fecha), { weekStartsOn: 1 });
      const wKey = format(wStart, 'dd/MM');
      weekMap.set(wKey, (weekMap.get(wKey) || 0) + vol * rpe);
    }

    const sorted = Array.from(weekMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([semana, volumen]) => ({ semana, volumen: Math.round(volumen) }));

    setVolumeData(sorted);
  };

  const fetchWellnessSummary = async () => {
    const { data: members } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', selectedGroup);

    if (!members || members.length === 0) {
      setWellnessData([]);
      return;
    }

    const memberIds = members.map(m => m.user_id);
    const twoWeeksAgo = format(subDays(new Date(), 14), 'yyyy-MM-dd');

    const { data: logs } = await supabase
      .from('wellness_logs')
      .select('fecha, wellness_score, alert_status')
      .in('user_id', memberIds)
      .gte('fecha', twoWeeksAgo)
      .order('fecha');

    if (!logs || logs.length === 0) {
      setWellnessData([]);
      return;
    }

    const dayMap = new Map<string, { scores: number[]; red: number; yellow: number }>();
    for (const log of logs) {
      const entry = dayMap.get(log.fecha) || { scores: [], red: 0, yellow: 0 };
      entry.scores.push(Number(log.wellness_score));
      if (log.alert_status === 'red') entry.red++;
      if (log.alert_status === 'yellow') entry.yellow++;
      dayMap.set(log.fecha, entry);
    }

    const result: WellnessDay[] = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([fecha, data]) => ({
        fecha: format(parseISO(fecha), 'dd/MM'),
        avg_score: Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length),
        red_count: data.red,
        yellow_count: data.yellow,
      }));

    setWellnessData(result);
  };

  const handleExportPDF = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');

      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        backgroundColor: '#141b2d',
        useCORS: true,
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

      const groupName = groups.find(g => g.id === selectedGroup)?.nombre || 'grupo';
      pdf.save(`metricas_${groupName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
      toast.success('Reporte PDF descargado');
    } catch (error) {
      toast.error('Error al generar el PDF');
      console.error(error);
    }
    setExporting(false);
  };

  const groupAvgAdherence = adherenceData.length > 0
    ? Math.round(adherenceData.reduce((sum, a) => sum + a.adherence, 0) / adherenceData.length)
    : 0;

  const totalAlerts = wellnessData.reduce((sum, d) => sum + d.red_count + d.yellow_count, 0);

  if (loading && groups.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Métricas del Equipo</h1>
          <p className="text-muted-foreground">Adherencia, progresión y bienestar de tus alumnos</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedGroup} onValueChange={setSelectedGroup}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Seleccionar grupo" />
            </SelectTrigger>
            <SelectContent>
              {groups.map(g => (
                <SelectItem key={g.id} value={g.id}>{g.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={handleExportPDF} disabled={exporting} variant="outline" size="sm">
            <Download className="w-4 h-4 mr-2" />
            {exporting ? 'Exportando...' : 'Exportar PDF'}
          </Button>
        </div>
      </div>

      {/* Report content */}
      <div ref={reportRef} className="space-y-6">
        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{memberCount}</p>
                <p className="text-xs text-muted-foreground">Alumnos</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-accent">
                <Activity className="w-5 h-5 text-accent-foreground" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{groupAvgAdherence}%</p>
                <p className="text-xs text-muted-foreground">Adherencia</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <TrendingUp className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">
                  {volumeData.length > 0 ? (volumeData[volumeData.length - 1].volumen / 1000).toFixed(1) + 'k' : '—'}
                </p>
                <p className="text-xs text-muted-foreground">Vol. × RPE últ. sem.</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-destructive/10">
                <AlertTriangle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{totalAlerts}</p>
                <p className="text-xs text-muted-foreground">Alertas (14d)</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Panel A: Adherencia */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Adherencia Semanal</CardTitle>
          </CardHeader>
          <CardContent>
            {adherenceData.length === 0 ? (
              <p className="text-muted-foreground text-sm">Sin datos de adherencia esta semana</p>
            ) : (
              <div className="space-y-3">
                {adherenceData.map((a) => (
                  <div key={a.user_id} className="flex items-center gap-4">
                    <span className="text-sm font-medium text-foreground w-32 truncate">{a.nombre}</span>
                    <div className="flex-1">
                      <Progress value={a.adherence} className="h-2" />
                    </div>
                    <span className="text-sm font-mono text-muted-foreground w-20 text-right">
                      {a.days_trained}/{a.days_planned} ({a.adherence}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Panel B: Progresión de cargas */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Progresión de Volumen × RPE (8 semanas)</CardTitle>
          </CardHeader>
          <CardContent>
            {volumeData.length === 0 ? (
              <p className="text-muted-foreground text-sm">Sin datos de volumen</p>
            ) : (
              <ChartContainer config={{ volumen: { label: 'Volumen × RPE', color: 'hsl(var(--primary))' } }} className="h-[250px] w-full">
                <LineChart data={volumeData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="semana" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line type="monotone" dataKey="volumen" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: 'hsl(var(--primary))' }} />
                </LineChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        {/* Panel C: Bienestar */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Bienestar del Grupo (14 días)</CardTitle>
          </CardHeader>
          <CardContent>
            {wellnessData.length === 0 ? (
              <p className="text-muted-foreground text-sm">Sin datos de bienestar</p>
            ) : (
              <div className="space-y-4">
                <ChartContainer config={{
                  avg_score: { label: 'Promedio', color: 'hsl(var(--primary))' },
                  red_count: { label: 'Alertas rojas', color: 'hsl(var(--destructive))' },
                  yellow_count: { label: 'Alertas amarillas', color: 'hsl(var(--warning))' },
                }} className="h-[250px] w-full">
                  <BarChart data={wellnessData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="fecha" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="avg_score" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="red_count" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="yellow_count" fill="hsl(38, 92%, 50%)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>

                {/* Alert summary table */}
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Promedio</TableHead>
                      <TableHead>🔴 Rojas</TableHead>
                      <TableHead>🟡 Amarillas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {wellnessData.slice(-7).map((d) => (
                      <TableRow key={d.fecha}>
                        <TableCell className="font-medium">{d.fecha}</TableCell>
                        <TableCell>{d.avg_score}</TableCell>
                        <TableCell className="text-destructive">{d.red_count}</TableCell>
                        <TableCell className="text-yellow-500">{d.yellow_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
