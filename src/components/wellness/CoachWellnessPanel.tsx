import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Activity, AlertTriangle, ShieldAlert, CheckCircle, Users } from 'lucide-react';
import { cn, toLocalDateString } from '@/lib/utils';

interface AthleteWellness {
  user_id: string;
  nombre: string;
  wellness_score: number;
  alert_status: string;
  fecha: string;
}

export function CoachWellnessPanel() {
  const { user, role } = useAuth();
  const [athletes, setAthletes] = useState<AthleteWellness[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      const todayStr = toLocalDateString(new Date());

      // Get group members
      let memberIds: string[] = [];

      if (role === 'admin') {
        const { data: allMembers } = await supabase
          .from('group_members')
          .select('user_id');
        memberIds = [...new Set(allMembers?.map(m => m.user_id) || [])];
      } else {
        const { data: groups } = await supabase
          .from('groups')
          .select('id')
          .eq('coach_id', user.id);

        if (groups && groups.length > 0) {
          const { data: members } = await supabase
            .from('group_members')
            .select('user_id')
            .in('group_id', groups.map(g => g.id));
          memberIds = [...new Set(members?.map(m => m.user_id) || [])];
        }
      }

      if (memberIds.length === 0) {
        setLoading(false);
        return;
      }

      // Get today's wellness for these members
      const { data: wellnessData } = await supabase
        .from('wellness_logs')
        .select('user_id, wellness_score, alert_status, fecha')
        .in('user_id', memberIds)
        .eq('fecha', todayStr);

      // Get profiles
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, nombre')
        .in('id', memberIds);

      const profileMap = new Map(profiles?.map(p => [p.id, p.nombre]) || []);

      const athleteList: AthleteWellness[] = memberIds.map(uid => {
        const wl = wellnessData?.find(w => w.user_id === uid);
        return {
          user_id: uid,
          nombre: profileMap.get(uid) || 'Sin nombre',
          wellness_score: wl ? Number(wl.wellness_score) : -1,
          alert_status: wl?.alert_status || 'none',
          fecha: todayStr,
        };
      });

      // Sort: red first, then yellow, then no data, then green
      const order: Record<string, number> = { red: 0, yellow: 1, none: 2, green: 3 };
      athleteList.sort((a, b) => (order[a.alert_status] ?? 2) - (order[b.alert_status] ?? 2));

      setAthletes(athleteList);
      setLoading(false);
    };

    fetchData();
  }, [user, role]);

  if (loading) return null;
  if (athletes.length === 0) return null;

  const redCount = athletes.filter(a => a.alert_status === 'red').length;
  const yellowCount = athletes.filter(a => a.alert_status === 'yellow').length;
  const noDataCount = athletes.filter(a => a.alert_status === 'none').length;

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Activity className="w-5 h-5 text-primary" />
        <h3 className="font-display font-semibold text-lg">Wellness del equipo</h3>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="stat-card !p-3">
          <div className="flex items-center gap-1">
            <ShieldAlert className="w-4 h-4 text-destructive" />
            <span className="text-xs text-muted-foreground">Alerta roja</span>
          </div>
          <p className="text-xl font-bold text-destructive mt-1">{redCount}</p>
        </div>
        <div className="stat-card !p-3">
          <div className="flex items-center gap-1">
            <AlertTriangle className="w-4 h-4 text-yellow-500" />
            <span className="text-xs text-muted-foreground">Precaución</span>
          </div>
          <p className="text-xl font-bold text-yellow-500 mt-1">{yellowCount}</p>
        </div>
        <div className="stat-card !p-3">
          <div className="flex items-center gap-1">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Sin datos</span>
          </div>
          <p className="text-xl font-bold mt-1">{noDataCount}</p>
        </div>
      </div>

      {/* Athlete list */}
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {athletes.map((a) => {
          const statusIcon = a.alert_status === 'red' ? ShieldAlert
            : a.alert_status === 'yellow' ? AlertTriangle
            : a.alert_status === 'green' ? CheckCircle
            : Users;
          const statusColor = a.alert_status === 'red' ? 'text-destructive'
            : a.alert_status === 'yellow' ? 'text-yellow-500'
            : a.alert_status === 'green' ? 'text-green-500'
            : 'text-muted-foreground';
          const StatusIcon = statusIcon;

          return (
            <div key={a.user_id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/30">
              <div className="flex items-center gap-2">
                <StatusIcon className={cn('w-4 h-4', statusColor)} />
                <span className="text-sm font-medium">{a.nombre}</span>
              </div>
              <span className={cn('text-sm font-bold', statusColor)}>
                {a.wellness_score >= 0 ? Math.round(a.wellness_score) : '—'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
