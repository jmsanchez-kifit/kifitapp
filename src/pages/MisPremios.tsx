import { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Trophy, Gift, Calendar, Sparkles, QrCode } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RedeemQRDialog } from '@/components/premios/RedeemQRDialog';

interface Tier {
  id: string;
  tipo: 'semanal' | 'mensual';
  meses_requeridos: number | null;
  semana_numero: number | null;
  categoria: string | null;
  nombre: string;
  descripcion: string | null;
  icono: string;
  activo: boolean;
  premio_nombre: string | null;
  premio_tipo: string | null;
  premio_detalle: string | null;
  orden: number;
}

interface UserReward {
  id: string;
  tier_id: string;
  semana: string | null;
  delivered: boolean;
  unlocked_at: string;
}

export default function MisPremios() {
  const { user } = useAuth();
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [rewards, setRewards] = useState<UserReward[]>([]);
  const [meses, setMeses] = useState(0);
  const [semanas, setSemanas] = useState(0);
  const [loading, setLoading] = useState(true);
  const [redeemReward, setRedeemReward] = useState<UserReward | null>(null);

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

  const tiersById = useMemo(() => Object.fromEntries(tiers.map(t => [t.id, t])), [tiers]);
  const ganados = new Set(rewards.map(r => r.tier_id));
  const pendientesCanje = rewards.filter(r => !r.delivered);
  const pendientePorTier = useMemo(() => {
    const map = new Map<string, UserReward>();
    for (const reward of rewards) {
      if (!reward.delivered && !map.has(reward.tier_id)) {
        map.set(reward.tier_id, reward);
      }
    }
    return map;
  }, [rewards]);

  const mensualTiers = tiers.filter(t => t.tipo === 'mensual')
    .sort((a, b) => (a.meses_requeridos ?? 0) - (b.meses_requeridos ?? 0));
  const proximo = mensualTiers.find(t => (t.meses_requeridos ?? 0) > meses);

  let progresoMensual = 0;
  if (proximo?.meses_requeridos) {
    const base = mensualTiers.filter(t => (t.meses_requeridos ?? 0) <= meses).slice(-1)[0]?.meses_requeridos ?? 0;
    const objetivo = proximo.meses_requeridos;
    const semanasBase = base * 4;
    const semanasObj = objetivo * 4;
    progresoMensual = Math.min(100, Math.max(0, ((semanas - semanasBase) / (semanasObj - semanasBase)) * 100));
  }

  // Agrupar semanales por categoría
  const semanales = tiers.filter(t => t.tipo === 'semanal');
  const categorias = useMemo(() => {
    const map = new Map<string, Tier[]>();
    for (const t of semanales) {
      const cat = t.categoria?.trim() || 'General';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(t);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [tiers]);

  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <Trophy className="w-8 h-8 text-primary" />
          Mis premios
        </h1>
        <p className="text-muted-foreground mt-1">Avanza con tu constancia y desbloquea recompensas.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-2xl border border-border bg-secondary/30 p-4">
          <div className="text-3xl font-bold text-primary">{semanas}</div>
          <div className="text-xs text-muted-foreground mt-1">Semanas cumplidas</div>
        </div>
        <div className="rounded-2xl border border-border bg-secondary/30 p-4">
          <div className="text-3xl font-bold text-primary">{meses}</div>
          <div className="text-xs text-muted-foreground mt-1">Meses acumulados</div>
        </div>
        <div className="rounded-2xl border border-border bg-secondary/30 p-4">
          <div className="text-3xl font-bold text-primary">{rewards.length}</div>
          <div className="text-xs text-muted-foreground mt-1">Premios ganados</div>
        </div>
      </div>

      {/* Listos para canjear */}
      {pendientesCanje.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold flex items-center gap-2">
            <Gift className="w-5 h-5 text-primary" /> Listos para canjear
            <Badge className="bg-primary text-primary-foreground ml-1">{pendientesCanje.length}</Badge>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {pendientesCanje.map(r => {
              const t = tiersById[r.tier_id];
              if (!t) return null;
              return (
                <div key={r.id} className="rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-4 flex items-center gap-3">
                  <span className="text-4xl">{t.icono}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{t.nombre}</div>
                    {t.premio_nombre && (
                      <div className="text-xs text-primary truncate">🎁 {t.premio_nombre}</div>
                    )}
                  </div>
                  <Button size="sm" onClick={() => setRedeemReward(r)}>
                    <QrCode className="w-4 h-4 mr-1" /> Canjear
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      )}



      {/* Próximo mensual */}
      {proximo && (
        <div className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-xs uppercase tracking-widest text-primary font-semibold">Próximo premio mensual</span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-2xl font-bold">{proximo.icono} {proximo.nombre}</p>
              {proximo.premio_nombre && (
                <p className="text-sm text-muted-foreground mt-1">Recompensa: {proximo.premio_nombre}</p>
              )}
            </div>
            <span className="text-sm text-muted-foreground">{meses} / {proximo.meses_requeridos} meses</span>
          </div>
          <Progress value={progresoMensual} className="h-3" />
        </div>
      )}

      {/* Premios mensuales */}
      {mensualTiers.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold flex items-center gap-2">
            <Calendar className="w-5 h-5 text-primary" /> Premios mensuales
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mensualTiers.map(t => {
              const won = ganados.has(t.id);
              const rewardPendiente = pendientePorTier.get(t.id);
              return (
                <div key={t.id} className={`rounded-xl border p-4 ${won ? 'border-primary/50 bg-primary/5' : 'border-border bg-card opacity-80'}`}>
                  <div className="flex items-start justify-between">
                    <span className="text-4xl">{t.icono}</span>
                    <div className="flex flex-col items-end gap-2">
                      {won && <Badge className="bg-primary text-primary-foreground">Ganado</Badge>}
                      {rewardPendiente && (
                        <Button size="sm" onClick={() => setRedeemReward(rewardPendiente)}>
                          <QrCode className="w-4 h-4 mr-1" /> Canjear
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="font-semibold mt-2">{t.nombre}</div>
                  <div className="text-xs text-muted-foreground">{t.meses_requeridos} meses</div>
                  {t.premio_nombre && (
                    <div className="mt-2 flex items-center gap-1 text-sm text-primary">
                      <Gift className="w-3 h-3" /> {t.premio_nombre}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Premios semanales por categoría */}
      {categorias.map(([cat, items]) => (
        <section key={cat} className="space-y-3">
          <h2 className="font-display text-xl font-semibold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" /> {cat}
            <Badge variant="outline" className="ml-2">Semanal</Badge>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.sort((a, b) => (a.semana_numero ?? 999) - (b.semana_numero ?? 999) || a.orden - b.orden).map(t => {
              const won = ganados.has(t.id);
              const rewardPendiente = pendientePorTier.get(t.id);
              return (
                <div key={t.id} className={`rounded-xl border p-4 ${won ? 'border-primary/50 bg-primary/5' : 'border-border bg-card opacity-80'}`}>
                  <div className="flex items-start justify-between">
                    <span className="text-4xl">{t.icono}</span>
                    <div className="flex flex-col items-end gap-1">
                      {t.semana_numero != null && (
                        <Badge variant="outline">Semana {t.semana_numero}</Badge>
                      )}
                      {won && <Badge className="bg-primary text-primary-foreground">Ganado</Badge>}
                      {rewardPendiente && (
                        <Button size="sm" onClick={() => setRedeemReward(rewardPendiente)}>
                          <QrCode className="w-4 h-4 mr-1" /> Canjear
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="font-semibold mt-2">{t.nombre}</div>
                  {t.descripcion && <div className="text-xs text-muted-foreground mt-1">{t.descripcion}</div>}
                  {t.premio_nombre && (
                    <div className="mt-2 flex items-center gap-1 text-sm text-primary">
                      <Gift className="w-3 h-3" /> {t.premio_nombre}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {rewards.length === 0 && tiers.length === 0 && (
        <p className="text-sm text-muted-foreground">Aún no hay premios definidos.</p>
      )}

      {redeemReward && tiersById[redeemReward.tier_id] && (
        <RedeemQRDialog
          open={!!redeemReward}
          onOpenChange={(o) => { if (!o) setRedeemReward(null); }}
          userRewardId={redeemReward.id}
          tierNombre={tiersById[redeemReward.tier_id].nombre}
          tierIcono={tiersById[redeemReward.tier_id].icono}
          premioNombre={tiersById[redeemReward.tier_id].premio_nombre}
          onDelivered={fetchAll}
        />
      )}
    </div>
  );
}
