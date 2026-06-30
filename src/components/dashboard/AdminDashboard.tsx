import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Users, Settings, ClipboardList, Upload, Newspaper, Shield, QrCode, Trophy, Bell, BarChart3 } from 'lucide-react';
import { CoachWellnessPanel } from '@/components/wellness/CoachWellnessPanel';
import { toLocalDateString, getMonday } from '@/lib/utils';

interface Stats {
  totalUsers: number;
  totalGroups: number;
  totalCoaches: number;
  totalAlumnos: number;
}

interface UsageStats {
  hoy: number;
  semana: number;
  pctActivos: number;
  ultimos: { user_id: string; nombre: string; email: string; ultima_fecha: string | null }[];
}

const C = {
  bg: '#0e0d0c',
  card: '#121110',
  border: '#1e1c19',
  borderDim: '#1a1816',
  text: '#f0ede8',
  textBody: '#d4d2ce',
  textMid: '#b0ada8',
  textDim: '#4a4743',
  textDimmer: '#3e3b37',
  green: '#22c55e',
  red: '#f87171',
  yellow: '#fbbf24',
  purple: '#818cf8',
};

export function AdminDashboard() {
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalGroups: 0, totalCoaches: 0, totalAlumnos: 0 });
  const [usage, setUsage] = useState<UsageStats>({ hoy: 0, semana: 0, pctActivos: 0, ultimos: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      const { count: usersCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true });
      const { count: groupsCount } = await supabase.from('groups').select('*', { count: 'exact', head: true });
      const { count: coachesCount } = await supabase.from('user_roles').select('*', { count: 'exact', head: true }).eq('role', 'coach');
      const { count: alumnosCount } = await supabase.from('user_roles').select('*', { count: 'exact', head: true }).eq('role', 'alumno');

      setStats({
        totalUsers: usersCount || 0,
        totalGroups: groupsCount || 0,
        totalCoaches: coachesCount || 0,
        totalAlumnos: alumnosCount || 0,
      });

      const today = toLocalDateString(new Date());
      const monday = toLocalDateString(getMonday(new Date(), 0));

      const [{ data: alumnoRoles }, { data: recentLogs }] = await Promise.all([
        supabase.from('user_roles').select('user_id').eq('role', 'alumno'),
        supabase.from('exercise_logs').select('user_id, fecha').gte('fecha', monday).order('fecha', { ascending: false }).limit(5000),
      ]);

      const alumnoIds = new Set((alumnoRoles ?? []).map((r) => r.user_id));
      const totalAlumnos = alumnoIds.size;
      const hoySet = new Set<string>();
      const semanaSet = new Set<string>();

      for (const l of recentLogs ?? []) {
        if (!alumnoIds.has(l.user_id)) continue;
        semanaSet.add(l.user_id);
        if (l.fecha === today) hoySet.add(l.user_id);
      }

      const { data: allRecent } = await supabase
        .from('exercise_logs')
        .select('user_id, fecha')
        .in('user_id', Array.from(alumnoIds).slice(0, 1000))
        .order('fecha', { ascending: false })
        .limit(5000);

      const lastByUser = new Map<string, string>();
      for (const l of allRecent ?? []) {
        if (!lastByUser.has(l.user_id)) lastByUser.set(l.user_id, l.fecha);
      }

      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, nombre, email')
        .in('id', Array.from(alumnoIds).slice(0, 1000));

      const ultimos = (profiles ?? [])
        .map((p) => ({ user_id: p.id, nombre: p.nombre, email: p.email, ultima_fecha: lastByUser.get(p.id) ?? null }))
        .sort((a, b) => {
          if (!a.ultima_fecha) return 1;
          if (!b.ultima_fecha) return -1;
          return b.ultima_fecha.localeCompare(a.ultima_fecha);
        });

      setUsage({ hoy: hoySet.size, semana: semanaSet.size, pctActivos: totalAlumnos ? Math.round((semanaSet.size / totalAlumnos) * 100) : 0, ultimos });
      setLoading(false);
    };
    fetchAll();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 240 }}>
        <div style={{ width: 32, height: 32, borderRadius: '50%', border: `2px solid ${C.green}`, borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
      </div>
    );
  }

  const kpiCards = [
    { label: 'Usuarios totales', value: stats.totalUsers, change: 'registrados en total', changeColor: C.textDim },
    { label: 'Alumnos activos', value: stats.totalAlumnos, change: `${usage.hoy} entrenaron hoy`, changeColor: C.green },
    { label: 'Coaches', value: stats.totalCoaches, change: 'entrenadores activos', changeColor: C.textDim },
    { label: '% activos semana', value: `${usage.pctActivos}%`, change: `${usage.semana} de ${stats.totalAlumnos} alumnos`, changeColor: usage.pctActivos >= 50 ? C.green : C.yellow },
  ];

  const quickActions = [
    { to: '/usuarios', icon: Settings, label: 'Usuarios' },
    { to: '/grupos', icon: Users, label: 'Grupos' },
    { to: '/planificaciones', icon: ClipboardList, label: 'Planificaciones' },
    { to: '/cargar-planificacion', icon: Upload, label: 'Cargar Excel' },
    { to: '/muro', icon: Newspaper, label: 'Muro' },
    { to: '/alumnos', icon: Shield, label: 'Alumnos' },
    { to: '/premios', icon: Trophy, label: 'Premios' },
    { to: '/canjear', icon: QrCode, label: 'Canjear' },
    { to: '/notificaciones', icon: Bell, label: 'Notificaciones' },
    { to: '/metricas', icon: BarChart3, label: 'Métricas' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Header */}
      <div style={{ marginBottom: 4 }}>
        <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 28, letterSpacing: '0.04em', color: C.text }}>
          PANEL ADMIN
        </div>
        <div style={{ fontSize: 12, color: C.textDimmer, marginTop: 2 }}>
          Gestión completa del sistema · KIFIT {new Date().getFullYear()}
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
        {kpiCards.map((card) => (
          <div
            key={card.label}
            style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: '16px 18px', transition: 'background 0.15s', cursor: 'default' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#161412')}
            onMouseLeave={(e) => (e.currentTarget.style.background = C.card)}
          >
            <div style={{ fontSize: 10, fontWeight: 500, color: C.textDim, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
              {card.label}
            </div>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 40, color: C.text, lineHeight: 1, letterSpacing: '-0.01em' }}>
              {card.value}
            </div>
            <div style={{ marginTop: 8, fontSize: 11.5, color: card.changeColor }}>
              {card.change}
            </div>
          </div>
        ))}
      </div>

      {/* Activity + Quick Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 260px', gap: 10 }}>

        {/* Actividad de alumnos */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 18 }}>
          <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 14, letterSpacing: '0.04em', color: C.text, textTransform: 'uppercase', marginBottom: 14 }}>
            Actividad de alumnos
          </div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
            {[
              { label: 'Hoy', value: usage.hoy, color: C.green },
              { label: 'Esta semana', value: usage.semana, color: C.textMid },
              { label: '% activos', value: `${usage.pctActivos}%`, color: usage.pctActivos >= 50 ? C.green : C.yellow },
            ].map((m) => (
              <div key={m.label} style={{ flex: 1, background: '#0e0d0c', border: `1px solid ${C.border}`, borderRadius: 6, padding: '10px 12px' }}>
                <div style={{ fontSize: 10, color: C.textDim, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{m.label}</div>
                <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 32, color: m.color, lineHeight: 1 }}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* Tabla alumnos */}
          <div style={{ overflowX: 'auto', maxHeight: 320, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                  {['Alumno', 'Email', 'Último registro', ''].map((h) => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 500, color: C.textDimmer, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {usage.ultimos.map((u) => {
                  const dias = u.ultima_fecha
                    ? Math.floor((Date.now() - new Date(u.ultima_fecha + 'T12:00:00').getTime()) / 86400000)
                    : null;
                  const inactivo = dias === null || dias > 7;
                  const initials = (u.nombre || u.email || '?').slice(0, 2).toUpperCase();
                  const bgColors = ['#4f46e5', '#0284c7', '#b45309', '#be185d', '#047857', '#7c3aed'];
                  const avatarBg = bgColors[u.user_id.charCodeAt(0) % bgColors.length];
                  return (
                    <tr
                      key={u.user_id}
                      style={{ borderBottom: `1px solid ${C.borderDim}`, cursor: 'pointer', transition: 'background 0.12s' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#161412')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '9px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 26, height: 26, borderRadius: '50%', background: avatarBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Bebas Neue', sans-serif", fontSize: 11, color: '#fff', flexShrink: 0 }}>
                            {initials}
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 500, color: C.textBody }}>{u.nombre || '—'}</span>
                        </div>
                      </td>
                      <td style={{ padding: '9px 10px', fontSize: 12, color: C.textDim }}>{u.email}</td>
                      <td style={{ padding: '9px 10px', fontFamily: "'DM Mono', monospace", fontSize: 12, color: C.textMid }}>
                        {u.ultima_fecha ? new Date(u.ultima_fecha + 'T12:00:00').toLocaleDateString('es-CL') : '—'}
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: 'right' }}>
                        {inactivo && (
                          <span style={{ fontSize: 10, fontWeight: 500, color: dias === null ? C.textDim : C.red, background: dias === null ? '#1a1816' : 'rgba(248,113,113,0.1)', padding: '2px 7px', borderRadius: 3, fontFamily: "'DM Mono', monospace" }}>
                            {dias === null ? 'Sin registros' : `${dias}d`}
                          </span>
                        )}
                        {!inactivo && (
                          <span style={{ fontSize: 10, fontWeight: 500, color: C.green, background: 'rgba(34,197,94,0.1)', padding: '2px 7px', borderRadius: 3, fontFamily: "'DM Mono', monospace" }}>
                            Activo
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Acciones rápidas */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 18 }}>
          <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 14, letterSpacing: '0.04em', color: C.text, textTransform: 'uppercase', marginBottom: 14 }}>
            Administración
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {quickActions.map(({ to, icon: Icon, label }) => (
              <Link
                key={to}
                to={to}
                style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 10px', borderRadius: 6, textDecoration: 'none', color: C.textMid, fontSize: 13, fontWeight: 500, transition: 'background 0.12s, color 0.12s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#1c1a18'; e.currentTarget.style.color = C.text; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = C.textMid; }}
              >
                <Icon style={{ width: 14, height: 14, flexShrink: 0 }} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Wellness */}
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 18 }}>
        <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 14, letterSpacing: '0.04em', color: C.text, textTransform: 'uppercase', marginBottom: 14 }}>
          Bienestar del equipo
        </div>
        <CoachWellnessPanel />
      </div>

    </div>
  );
}
