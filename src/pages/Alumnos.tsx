import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Users, TrendingUp, Calendar, User } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface Group {
  id: string;
  nombre: string;
}

interface Alumno {
  id: string;
  nombre: string;
  email: string;
}

interface ExerciseLog {
  fecha: string;
  peso_real: number | null;
  reps_reales: number | null;
  exercise_name: string;
}

interface ChartData {
  fecha: string;
  peso: number;
}

export default function Alumnos() {
  const { user, role } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [alumnos, setAlumnos] = useState<Alumno[]>([]);
  const [selectedAlumno, setSelectedAlumno] = useState<string>('');
  const [logs, setLogs] = useState<ExerciseLog[]>([]);
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchGroups = async () => {
      const query = supabase.from('groups').select('id, nombre');

      const { data } = await query;
      if (data && data.length > 0) {
        setGroups(data);
        setSelectedGroup(data[0].id);
      }
      setLoading(false);
    };

    fetchGroups();
  }, [user, role]);

  useEffect(() => {
    if (!selectedGroup) return;

    const fetchAlumnos = async () => {
      const { data } = await supabase
        .from('group_members')
        .select(`
          user_id,
          profiles!group_members_user_id_profiles_fkey(id, nombre, email)
        `)
        .eq('group_id', selectedGroup);

      if (data) {
        const alumnosList: Alumno[] = data
          .filter((m) => m.profiles)
          .map((m) => {
            const profile = m.profiles as unknown as { id: string; nombre: string; email: string };
            return {
              id: profile.id,
              nombre: profile.nombre,
              email: profile.email,
            };
          });
        setAlumnos(alumnosList);
        if (alumnosList.length > 0) {
          setSelectedAlumno(alumnosList[0].id);
        }
      }
    };

    fetchAlumnos();
  }, [selectedGroup]);

  useEffect(() => {
    if (!selectedAlumno) return;

    const fetchLogs = async () => {
      const { data } = await supabase
        .from('exercise_logs')
        .select(`
          fecha,
          peso_real,
          reps_reales,
          exercises(nombre)
        `)
        .eq('user_id', selectedAlumno)
        .order('fecha', { ascending: false })
        .limit(50);

      if (data) {
        const formattedLogs: ExerciseLog[] = data.map((log) => ({
          fecha: log.fecha,
          peso_real: log.peso_real,
          reps_reales: log.reps_reales,
          exercise_name: (log.exercises as { nombre: string })?.nombre || 'Desconocido',
        }));
        setLogs(formattedLogs);

        // Generate chart data
        const byDate = formattedLogs.reduce((acc, log) => {
          if (!log.peso_real) return acc;
          const date = log.fecha;
          if (!acc[date] || log.peso_real > acc[date]) {
            acc[date] = log.peso_real;
          }
          return acc;
        }, {} as Record<string, number>);

        const chartPoints = Object.entries(byDate)
          .map(([fecha, peso]) => ({
            fecha: new Date(fecha).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }),
            peso,
          }))
          .reverse()
          .slice(-14);

        setChartData(chartPoints);
      }
    };

    fetchLogs();
  }, [selectedAlumno]);

  const selectedAlumnoData = alumnos.find((a) => a.id === selectedAlumno);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-3">
            <Users className="w-8 h-8 text-primary" />
            Progreso Alumnos
          </h1>
          <p className="text-muted-foreground mt-1">
            Visualiza el progreso de tus alumnos
          </p>
        </div>

        <div className="flex gap-2">
          <Select value={selectedGroup} onValueChange={setSelectedGroup}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Grupo" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((group) => (
                <SelectItem key={group.id} value={group.id}>
                  {group.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedAlumno} onValueChange={setSelectedAlumno}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Alumno" />
            </SelectTrigger>
            <SelectContent>
              {alumnos.map((alumno) => (
                <SelectItem key={alumno.id} value={alumno.id}>
                  {alumno.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Users className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Sin grupos asignados</h2>
          <p className="text-muted-foreground">
            No tienes grupos para ver aún
          </p>
        </div>
      ) : alumnos.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Users className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Sin alumnos</h2>
          <p className="text-muted-foreground">
            Este grupo no tiene alumnos asignados
          </p>
        </div>
      ) : (
        <>
          {/* Selected alumno info */}
          {selectedAlumnoData && (
            <div className="stat-card">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center">
                  <User className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold">{selectedAlumnoData.nombre}</h2>
                  <p className="text-muted-foreground">{selectedAlumnoData.email}</p>
                </div>
                <div className="ml-auto text-right">
                  <p className="text-sm text-muted-foreground">Registros totales</p>
                  <p className="text-2xl font-bold">{logs.length}</p>
                </div>
              </div>
            </div>
          )}

          {/* Chart */}
          {chartData.length > 0 && (
            <div className="glass-card p-6">
              <h2 className="font-display text-xl font-semibold mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-primary" />
                Evolución del peso máximo
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                    <XAxis dataKey="fecha" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="peso"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ fill: 'hsl(var(--primary))', strokeWidth: 0 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Logs table */}
          <div className="glass-card p-6">
            <h2 className="font-display text-xl font-semibold mb-4">Historial de registros</h2>
            {logs.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">
                Este alumno no tiene registros aún
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Fecha</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Ejercicio</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Peso (kg)</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Reps</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.slice(0, 20).map((log, index) => (
                      <tr key={index} className="border-b border-border/50 hover:bg-accent/50 transition-colors">
                        <td className="py-3 px-4 text-sm">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-muted-foreground" />
                            {new Date(log.fecha).toLocaleDateString('es-CL')}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-medium">{log.exercise_name}</td>
                        <td className="py-3 px-4 font-semibold text-primary">{log.peso_real || '-'}</td>
                        <td className="py-3 px-4">{log.reps_reales || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
