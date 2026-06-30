import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Trophy, QrCode, Gift } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RedeemQRDialog } from '@/components/premios/RedeemQRDialog';

interface Tier {
  id: string;
  tipo: 'semanal' | 'mensual';
  meses_requeridos: number | null;
  semana_numero: number | null;
  nombre: string;
  icono: string;
  activo: boolean;
  premio_nombre: string | null;
}

interface UserReward {
  id: string;
  tier_id: string;
  semana: string | null;
  delivered: boolean;
  unlocked_at: string;
}

export function MyRewardsCard() {
  const { user } = useAuth();
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [rewards, setRewards] = useState<UserReward[]>([]);
  const [meses, setMeses] = useState(0);
  const [semanas, setSemanas] = useState(0);
  const [loading, setLoading] = useState(true);
  const [redeem, setRedeem] = useState<UserReward | null>(null);

  const fetchAll = async () => {
    if (!user) return;
    const [t, r, p] = await Promise.all([
      supabase.from('reward_tiers').select('*').eq('activo', true).order('orden'),
      supabase.from('user_rewards').select('*').eq('user_id', user.id),
      supabase.from('user_reward_progress').select('*').eq('user_id', user.id).maybeSingle(),
    ]);
    setTiers((t.data ?? []) as Tier[]);
    setRewards((r.data ?? []) as UserReward[]);
    setMeses(p.data?.meses_acumulados ?? 0);
    setSemanas(p.data?.semanas_cumplidas ?? 0);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (loading) return null;

  const tiersById = Object.fromEntries(tiers.map(t => [t.id, t]));
  const mensualTiers = tiers.filter(t => t.tipo === 'mensual').sort((a, b) => (a.meses_requeridos ?? 0) - (b.meses_requeridos ?? 0));
  const proximo = mensualTiers.find(t => (t.meses_requeridos ?? 0) > meses);
  const desbloqueados = rewards.length;

  let progresoSemana = 0;
  if (proximo?.meses_requeridos) {
    const base = mensualTiers.filter(t => (t.meses_requeridos ?? 0) <= meses).slice(-1)[0]?.meses_requeridos ?? 0;
    const objetivo = proximo.meses_requeridos;
    const semanasBase = base * 4;
    const semanasObj = objetivo * 4;
    progresoSemana = Math.min(100, Math.max(0, ((semanas - semanasBase) / (semanasObj - semanasBase)) * 100));
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Trophy className="w-5 h-5 text-primary" />
        <h2 className="font-display text-xl font-bold">Mis premios</h2>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-secondary/40 p-3">
          <div className="text-2xl font-bold text-primary">{semanas}</div>
          <div className="text-xs text-muted-foreground">Semanas cumplidas</div>
        </div>
        <div className="rounded-lg bg-secondary/40 p-3">
          <div className="text-2xl font-bold text-primary">{meses}</div>
          <div className="text-xs text-muted-foreground">Meses acumulados</div>
        </div>
        <div className="rounded-lg bg-secondary/40 p-3">
          <div className="text-2xl font-bold text-primary">{desbloqueados}</div>
          <div className="text-xs text-muted-foreground">Premios ganados</div>
        </div>
      </div>

      {proximo && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Próximo premio: <span className="font-semibold">{proximo.icono} {proximo.nombre}</span>
            </span>
            <span className="text-xs text-muted-foreground">
              {meses} / {proximo.meses_requeridos} meses
            </span>
          </div>
          <Progress value={progresoSemana} />
        </div>
      )}

      {/* Listos para canjear */}
      {(() => {
        const pendientes = rewards.filter(r => !r.delivered);
        if (pendientes.length === 0) return null;
        return (
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Gift className="w-4 h-4" /> Listos para canjear
              <Badge className="bg-primary text-primary-foreground ml-1">{pendientes.length}</Badge>
            </div>
            <div className="space-y-2">
              {pendientes.map(r => {
                const t = tiersById[r.tier_id];
                if (!t) return null;
                return (
                  <div key={r.id} className="flex items-center gap-2 rounded-lg bg-background/40 p-2">
                    <span className="text-2xl">{t.icono}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{t.nombre}</div>
                      {t.premio_nombre && (
                        <div className="text-[11px] text-primary truncate">🎁 {t.premio_nombre}</div>
                      )}
                    </div>
                    <Button size="sm" onClick={() => setRedeem(r)}>
                      <QrCode className="w-4 h-4 mr-1" /> Canjear
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {rewards.length > 0 && (
        <div>
          <div className="text-sm text-muted-foreground mb-2">Premios desbloqueados</div>
          <div className="flex flex-wrap gap-2">
            {rewards.map(r => {
              const t = tiersById[r.tier_id];
              if (!t) return null;
              return (
                <div
                  key={r.id}
                  title={`${t.nombre}${r.semana ? ` (semana ${r.semana})` : ''}${r.delivered ? ' — entregado' : ''}`}
                  className="rounded-lg border border-border bg-secondary/30 px-3 py-2 flex items-center gap-2"
                >
                  <span className="text-2xl">{t.icono}</span>
                  <span className="text-xs">{t.nombre}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {rewards.length === 0 && (
        <p className="text-sm text-muted-foreground">
          ¡Completa todos los entrenamientos planificados de la semana para ganar tu primer premio!
        </p>
      )}

      {/* Premios posibles por desbloquear */}
      {(() => {
        const ganadosIds = new Set(rewards.map(r => r.tier_id));
        const porGanar = tiers
          .filter(t => !ganadosIds.has(t.id))
          .sort((a, b) => {
            if (a.tipo !== b.tipo) return a.tipo === 'mensual' ? -1 : 1;
            return (a.meses_requeridos ?? a.semana_numero ?? 0) - (b.meses_requeridos ?? b.semana_numero ?? 0);
          })
          .slice(0, 6);
        if (porGanar.length === 0) return null;
        return (
          <div>
            <div className="text-sm text-muted-foreground mb-2">Premios por desbloquear</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {porGanar.map(t => (
                <div
                  key={t.id}
                  className="rounded-lg border border-dashed border-border bg-secondary/10 px-3 py-2 flex items-center gap-2"
                >
                  <span className="text-2xl opacity-70">{t.icono}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.nombre}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {t.tipo === 'mensual'
                        ? `${t.meses_requeridos} meses`
                        : t.semana_numero != null ? `Semana ${t.semana_numero}` : 'Semanal'}
                      {t.premio_nombre ? ` · 🎁 ${t.premio_nombre}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {redeem && tiersById[redeem.tier_id] && (
        <RedeemQRDialog
          open={!!redeem}
          onOpenChange={(o) => { if (!o) setRedeem(null); }}
          userRewardId={redeem.id}
          tierNombre={tiersById[redeem.tier_id].nombre}
          tierIcono={tiersById[redeem.tier_id].icono}
          premioNombre={tiersById[redeem.tier_id].premio_nombre}
          onDelivered={fetchAll}
        />
      )}
    </div>
  );
}
