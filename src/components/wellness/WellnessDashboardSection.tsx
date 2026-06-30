import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Activity, TrendingUp, TrendingDown, Minus, AlertTriangle, ShieldAlert, CheckCircle } from 'lucide-react';
import { cn, toLocalDateString } from '@/lib/utils';

interface WellnessLog {
  fecha: string;
  wellness_score: number;
  alert_status: string;
}

interface WellnessDashboardSectionProps {
  userId: string;
}

const STATUS_ICONS = {
  green: CheckCircle,
  yellow: AlertTriangle,
  red: ShieldAlert,
};

const STATUS_COLORS = {
  green: 'text-green-500',
  yellow: 'text-yellow-500',
  red: 'text-destructive',
};

const STATUS_BG = {
  green: 'bg-green-500/10',
  yellow: 'bg-yellow-500/10',
  red: 'bg-destructive/10',
};

export function WellnessDashboardSection({ userId }: WellnessDashboardSectionProps) {
  const [logs, setLogs] = useState<WellnessLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchWellness = async () => {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data } = await supabase
        .from('wellness_logs')
        .select('fecha, wellness_score, alert_status')
        .eq('user_id', userId)
        .gte('fecha', toLocalDateString(sevenDaysAgo))
        .order('fecha', { ascending: false })
        .limit(7);

      setLogs(data || []);
      setLoading(false);
    };

    fetchWellness();
  }, [userId]);

  if (loading) return null;

  const todayStr = toLocalDateString(new Date());
  const todayLog = logs.find(l => l.fecha === todayStr);
  const weekAvg = logs.length > 0
    ? Math.round(logs.reduce((sum, l) => sum + Number(l.wellness_score), 0) / logs.length)
    : null;

  // Trend: compare last 3 days avg vs previous 4
  const recent = logs.slice(0, 3);
  const older = logs.slice(3);
  const recentAvg = recent.length > 0 ? recent.reduce((s, l) => s + Number(l.wellness_score), 0) / recent.length : 0;
  const olderAvg = older.length > 0 ? older.reduce((s, l) => s + Number(l.wellness_score), 0) / older.length : 0;
  const trend = older.length > 0 ? recentAvg - olderAvg : 0;

  const alertCount = logs.filter(l => l.alert_status === 'red' || l.alert_status === 'yellow').length;

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Activity className="w-5 h-5 text-primary" />
        <h3 className="font-display font-semibold text-lg">Wellness</h3>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Today */}
        <div className="stat-card !p-3">
          <p className="text-xs text-muted-foreground">Hoy</p>
          {todayLog ? (
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xl font-bold">{Math.round(Number(todayLog.wellness_score))}</span>
              {(() => {
                const status = todayLog.alert_status as 'green' | 'yellow' | 'red';
                const Icon = STATUS_ICONS[status] || CheckCircle;
                return <Icon className={cn('w-4 h-4', STATUS_COLORS[status] || '')} />;
              })()}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground mt-1">Sin datos</p>
          )}
        </div>

        {/* Week avg */}
        <div className="stat-card !p-3">
          <p className="text-xs text-muted-foreground">Prom. semanal</p>
          <p className="text-xl font-bold mt-1">{weekAvg ?? '-'}</p>
        </div>

        {/* Trend */}
        <div className="stat-card !p-3">
          <p className="text-xs text-muted-foreground">Tendencia</p>
          <div className="flex items-center gap-1 mt-1">
            {trend > 2 ? (
              <TrendingUp className="w-4 h-4 text-green-500" />
            ) : trend < -2 ? (
              <TrendingDown className="w-4 h-4 text-destructive" />
            ) : (
              <Minus className="w-4 h-4 text-muted-foreground" />
            )}
            <span className="text-xl font-bold">{trend > 0 ? '+' : ''}{Math.round(trend)}</span>
          </div>
        </div>

        {/* Alerts */}
        <div className="stat-card !p-3">
          <p className="text-xs text-muted-foreground">Alertas (7d)</p>
          <p className={cn('text-xl font-bold mt-1', alertCount > 0 ? 'text-yellow-500' : 'text-green-500')}>
            {alertCount}
          </p>
        </div>
      </div>

      {/* Mini bar chart */}
      {logs.length > 0 && (
        <div className="flex items-end gap-1 h-16 pt-2">
          {[...logs].reverse().map((log) => {
            const height = (Number(log.wellness_score) / 100) * 100;
            const status = log.alert_status as 'green' | 'yellow' | 'red';
            return (
              <div key={log.fecha} className="flex-1 flex flex-col items-center gap-1">
                <div
                  className={cn('w-full rounded-t-sm', STATUS_BG[status] || 'bg-primary/20')}
                  style={{ height: `${Math.max(height, 5)}%` }}
                  title={`${log.fecha}: ${Math.round(Number(log.wellness_score))}`}
                />
                <span className="text-[9px] text-muted-foreground">
                  {new Date(log.fecha + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'narrow' })}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
