import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Trophy, Plus, Edit, Trash2, QrCode, Gift, Users as UsersIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useNavigate } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

type Tipo = 'semanal' | 'mensual';

interface Tier {
  id: string;
  tipo: Tipo;
  meses_requeridos: number | null;
  semana_numero: number | null;
  categoria: string | null;
  nombre: string;
  descripcion: string | null;
  icono: string;
  orden: number;
  activo: boolean;
  premio_nombre: string | null;
  premio_tipo: string | null;
  premio_detalle: string | null;
}

interface Progress {
  user_id: string;
  semanas_cumplidas: number;
  meses_acumulados: number;
  ultima_semana_cumplida: string | null;
}

interface UserReward {
  id: string;
  user_id: string;
  tier_id: string;
  semana: string | null;
  unlocked_at: string;
  delivered: boolean;
  delivered_at: string | null;
  notas: string | null;
  manual: boolean;
}

interface Profile {
  id: string;
  nombre: string;
  email: string;
}

export default function Premios() {
  const navigate = useNavigate();
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [rewards, setRewards] = useState<UserReward[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);

  // tier dialog
  const [tierDialog, setTierDialog] = useState(false);
  const [editingTier, setEditingTier] = useState<Partial<Tier> | null>(null);

  // entrega dialog
  const [entregaDialog, setEntregaDialog] = useState(false);
  const [entregaReward, setEntregaReward] = useState<UserReward | null>(null);
  const [entregaNotas, setEntregaNotas] = useState('');

  // manual award dialog
  const [manualDialog, setManualDialog] = useState(false);
  const [manualUserId, setManualUserId] = useState('');
  const [manualTierId, setManualTierId] = useState('');
  const [manualNotas, setManualNotas] = useState('');

  // entregas filter
  const [filterEstado, setFilterEstado] = useState<'todos' | 'pendiente' | 'entregado'>('pendiente');

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    const [t, p, r, pf] = await Promise.all([
      supabase.from('reward_tiers').select('*').order('orden'),
      supabase.from('user_reward_progress').select('*'),
      supabase.from('user_rewards').select('*').order('unlocked_at', { ascending: false }),
      supabase.from('profiles').select('id, nombre, email'),
    ]);
    setTiers((t.data ?? []) as Tier[]);
    setProgress((p.data ?? []) as Progress[]);
    setRewards((r.data ?? []) as UserReward[]);
    const map: Record<string, Profile> = {};
    (pf.data ?? []).forEach((x: any) => { map[x.id] = x; });
    setProfiles(map);
    setLoading(false);
  };

  const tiersById = Object.fromEntries(tiers.map(t => [t.id, t]));

  const saveTier = async () => {
    if (!editingTier?.nombre || !editingTier.tipo) {
      toast.error('Completa nombre y tipo');
      return;
    }
    const payload: any = {
      tipo: editingTier.tipo,
      nombre: editingTier.nombre,
      descripcion: editingTier.descripcion ?? null,
      icono: editingTier.icono || '🏆',
      orden: editingTier.orden ?? 0,
      activo: editingTier.activo ?? true,
      meses_requeridos: editingTier.tipo === 'mensual' ? (editingTier.meses_requeridos ?? null) : null,
      semana_numero: editingTier.tipo === 'semanal' ? (editingTier.semana_numero ?? null) : null,
      categoria: editingTier.tipo === 'semanal' ? (editingTier.categoria?.trim() || null) : null,
      premio_nombre: editingTier.premio_nombre ?? null,
      premio_tipo: editingTier.premio_tipo ?? null,
      premio_detalle: editingTier.premio_detalle ?? null,
    };
    if (editingTier.tipo === 'mensual' && (!payload.meses_requeridos || payload.meses_requeridos <= 0)) {
      toast.error('Indica meses requeridos');
      return;
    }
    let err;
    if (editingTier.id) {
      ({ error: err } = await supabase.from('reward_tiers').update(payload).eq('id', editingTier.id));
    } else {
      ({ error: err } = await supabase.from('reward_tiers').insert(payload));
    }
    if (err) { toast.error(err.message); return; }
    toast.success('Premio guardado');
    setTierDialog(false);
    setEditingTier(null);
    fetchAll();
  };

  const deleteTier = async (id: string) => {
    if (!confirm('¿Borrar este premio del catálogo?')) return;
    const { error } = await supabase.from('reward_tiers').delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    toast.success('Premio borrado');
    fetchAll();
  };

  const marcarEntregado = async () => {
    if (!entregaReward) return;
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from('user_rewards')
      .update({
        delivered: true,
        delivered_at: new Date().toISOString(),
        delivered_by: user?.id,
        notas: entregaNotas || null,
      })
      .eq('id', entregaReward.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Premio entregado');
    setEntregaDialog(false);
    setEntregaReward(null);
    setEntregaNotas('');
    fetchAll();
  };

  const otorgarManual = async () => {
    if (!manualUserId || !manualTierId) {
      toast.error('Selecciona alumno y premio');
      return;
    }
    const tier = tiersById[manualTierId];
    const { error } = await supabase.from('user_rewards').insert({
      user_id: manualUserId,
      tier_id: manualTierId,
      semana: tier?.tipo === 'semanal' ? new Date().toISOString().slice(0, 10) : null,
      manual: true,
      notas: manualNotas || null,
    });
    if (error) { toast.error(error.message); return; }
    toast.success('Premio otorgado');
    setManualDialog(false);
    setManualUserId('');
    setManualTierId('');
    setManualNotas('');
    fetchAll();
  };

  // Ranking
  const ranking = Object.values(profiles)
    .map(p => {
      const prog = progress.find(x => x.user_id === p.id);
      const userRewards = rewards.filter(r => r.user_id === p.id);
      return {
        ...p,
        semanas: prog?.semanas_cumplidas ?? 0,
        meses: prog?.meses_acumulados ?? 0,
        ultima: prog?.ultima_semana_cumplida ?? null,
        premios: userRewards.length,
        userRewards,
      };
    })
    .filter(x => x.semanas > 0 || x.premios > 0)
    .sort((a, b) => b.meses - a.meses || b.semanas - a.semanas);

  const filteredRewards = rewards.filter(r => {
    if (filterEstado === 'pendiente') return !r.delivered;
    if (filterEstado === 'entregado') return r.delivered;
    return true;
  });

  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <Trophy className="w-8 h-8 text-primary" />
          Premios
        </h1>
        <p className="text-muted-foreground mt-1">
          Gestiona los premios y el reconocimiento de los alumnos
        </p>
      </div>

      <Tabs defaultValue="ranking">
        <TabsList>
          <TabsTrigger value="ranking"><UsersIcon className="w-4 h-4 mr-2" />Ranking</TabsTrigger>
          <TabsTrigger value="catalogo"><Trophy className="w-4 h-4 mr-2" />Catálogo</TabsTrigger>
          <TabsTrigger value="entregas"><Gift className="w-4 h-4 mr-2" />Entregas</TabsTrigger>
        </TabsList>

        {/* RANKING */}
        <TabsContent value="ranking" className="mt-4">
          <div className="glass-card overflow-x-auto">
            <table className="w-full">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Alumno</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Meses</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Semanas</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Premios</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Última semana</th>
                </tr>
              </thead>
              <tbody>
                {ranking.length === 0 && (
                  <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Aún no hay alumnos con semanas cumplidas</td></tr>
                )}
                {ranking.map(r => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="py-3 px-4">
                      <div className="font-medium">{r.nombre}</div>
                      <div className="text-xs text-muted-foreground">{r.email}</div>
                    </td>
                    <td className="py-3 px-4 font-bold text-primary">{r.meses}</td>
                    <td className="py-3 px-4">{r.semanas}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {r.userRewards.slice(0, 8).map(ur => {
                          const t = tiersById[ur.tier_id];
                          if (!t) return null;
                          return (
                            <span key={ur.id} title={t.nombre} className="text-lg">{t.icono}</span>
                          );
                        })}
                        {r.userRewards.length > 8 && <span className="text-xs text-muted-foreground">+{r.userRewards.length - 8}</span>}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground">{r.ultima ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* CATÁLOGO */}
        <TabsContent value="catalogo" className="mt-4 space-y-4">
          <Button onClick={() => { setEditingTier({ tipo: 'mensual', icono: '🏆', activo: true, orden: 0 }); setTierDialog(true); }}>
            <Plus className="w-4 h-4 mr-2" />Nuevo premio
          </Button>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tiers.map(t => (
              <div key={t.id} className="glass-card p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between">
                  <div className="text-4xl">{t.icono}</div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => { setEditingTier(t); setTierDialog(true); }}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => deleteTier(t.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <div className="font-semibold">{t.nombre}</div>
                <div className="text-sm text-muted-foreground">{t.descripcion}</div>
                {(t.premio_nombre || t.premio_tipo) && (
                  <div className="mt-2 rounded-md border border-primary/30 bg-primary/5 p-2 text-sm">
                    <div className="flex items-center gap-2 font-medium text-primary">
                      <Gift className="w-4 h-4" />
                      {t.premio_nombre || 'Premio'}
                    </div>
                    {t.premio_tipo && (
                      <div className="text-xs text-muted-foreground mt-0.5">Tipo: {t.premio_tipo}</div>
                    )}
                    {t.premio_detalle && (
                      <div className="text-xs text-muted-foreground mt-0.5">{t.premio_detalle}</div>
                    )}
                  </div>
                )}
                <div className="flex gap-2 flex-wrap mt-1">
                  <Badge variant={t.tipo === 'semanal' ? 'default' : 'secondary'}>
                    {t.tipo === 'semanal'
                      ? (t.semana_numero != null ? `Semana ${t.semana_numero}` : 'Semanal')
                      : `${t.meses_requeridos} meses`}
                  </Badge>
                  {t.tipo === 'semanal' && t.categoria && (
                    <Badge variant="outline">{t.categoria}</Badge>
                  )}
                  {!t.activo && <Badge variant="outline">Inactivo</Badge>}
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        {/* ENTREGAS */}
        <TabsContent value="entregas" className="mt-4 space-y-4">
          <div className="flex gap-2 flex-wrap">
            <Select value={filterEstado} onValueChange={(v: any) => setFilterEstado(v)}>
              <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pendiente">Pendientes</SelectItem>
                <SelectItem value="entregado">Entregados</SelectItem>
                <SelectItem value="todos">Todos</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => setManualDialog(true)} variant="outline">
              <Plus className="w-4 h-4 mr-2" />Otorgar manual
            </Button>
          </div>
          <div className="glass-card overflow-x-auto">
            <table className="w-full">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Alumno</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Premio</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Tipo</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Desbloqueado</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Estado</th>
                  <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredRewards.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Sin premios en esta vista</td></tr>
                )}
                {filteredRewards.map(r => {
                  const t = tiersById[r.tier_id];
                  const p = profiles[r.user_id];
                  return (
                    <tr key={r.id} className="border-t border-border">
                      <td className="py-3 px-4">
                        <div className="font-medium">{p?.nombre ?? '—'}</div>
                        <div className="text-xs text-muted-foreground">{p?.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-2xl mr-2">{t?.icono}</span>
                        <span className="font-medium">{t?.nombre}</span>
                        {r.manual && <Badge className="ml-2" variant="outline">Manual</Badge>}
                      </td>
                      <td className="py-3 px-4 text-sm">
                        {t?.tipo === 'semanal' ? `Semanal (${r.semana})` : `Mensual`}
                      </td>
                      <td className="py-3 px-4 text-sm text-muted-foreground">
                        {new Date(r.unlocked_at).toLocaleDateString('es-CL')}
                      </td>
                      <td className="py-3 px-4">
                        {r.delivered ? (
                          <Badge className="bg-success text-success-foreground">Entregado</Badge>
                        ) : (
                          <Badge variant="outline">Pendiente</Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!r.delivered && (
                          <Button size="sm" onClick={() => navigate('/canjear')}>
                            <QrCode className="w-4 h-4 mr-1" />Escanear QR
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Tier dialog */}
      <Dialog open={tierDialog} onOpenChange={setTierDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editingTier?.id ? 'Editar premio' : 'Nuevo premio'}</DialogTitle></DialogHeader>
          {editingTier && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Tipo</Label>
                  <Select value={editingTier.tipo} onValueChange={(v: Tipo) => setEditingTier({ ...editingTier, tipo: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="semanal">Semanal</SelectItem>
                      <SelectItem value="mensual">Mensual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Ícono (emoji)</Label>
                  <Input value={editingTier.icono ?? ''} onChange={e => setEditingTier({ ...editingTier, icono: e.target.value })} maxLength={4} />
                </div>
              </div>
              <div>
                <Label>Nombre</Label>
                <Input value={editingTier.nombre ?? ''} onChange={e => setEditingTier({ ...editingTier, nombre: e.target.value })} />
              </div>
              <div>
                <Label>Descripción</Label>
                <Textarea value={editingTier.descripcion ?? ''} onChange={e => setEditingTier({ ...editingTier, descripcion: e.target.value })} />
              </div>
              {editingTier.tipo === 'mensual' && (
                <div>
                  <Label>Meses requeridos</Label>
                  <Input type="number" min={1} value={editingTier.meses_requeridos ?? ''} onChange={e => setEditingTier({ ...editingTier, meses_requeridos: parseInt(e.target.value) || null })} />
                </div>
              )}
              {editingTier.tipo === 'semanal' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Categoría</Label>
                    <Input
                      placeholder="Ej: Asistencia, Rendimiento, Constancia"
                      value={editingTier.categoria ?? ''}
                      onChange={e => setEditingTier({ ...editingTier, categoria: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Semana específica (opcional)</Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="Ej: 3"
                      value={editingTier.semana_numero ?? ''}
                      onChange={e => setEditingTier({ ...editingTier, semana_numero: parseInt(e.target.value) || null })}
                    />
                  </div>
                </div>
              )}

              <div className="rounded-md border border-border p-3 space-y-3 bg-secondary/20">
                <div className="flex items-center gap-2 font-medium">
                  <Gift className="w-4 h-4 text-primary" />
                  Premio asociado a esta medalla
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Nombre del premio</Label>
                    <Input
                      placeholder="Ej: Polera KIFIT"
                      value={editingTier.premio_nombre ?? ''}
                      onChange={e => setEditingTier({ ...editingTier, premio_nombre: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Tipo de premio</Label>
                    <Select
                      value={editingTier.premio_tipo ?? ''}
                      onValueChange={v => setEditingTier({ ...editingTier, premio_tipo: v })}
                    >
                      <SelectTrigger><SelectValue placeholder="Selecciona tipo" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="producto">Producto</SelectItem>
                        <SelectItem value="indumentaria">Indumentaria</SelectItem>
                        <SelectItem value="suplemento">Suplemento</SelectItem>
                        <SelectItem value="descuento">Descuento</SelectItem>
                        <SelectItem value="servicio">Servicio</SelectItem>
                        <SelectItem value="experiencia">Experiencia</SelectItem>
                        <SelectItem value="reconocimiento">Reconocimiento</SelectItem>
                        <SelectItem value="otro">Otro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Detalle del premio</Label>
                  <Textarea
                    placeholder="Talla, color, condiciones, vigencia, etc."
                    value={editingTier.premio_detalle ?? ''}
                    onChange={e => setEditingTier({ ...editingTier, premio_detalle: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Orden</Label>
                  <Input type="number" value={editingTier.orden ?? 0} onChange={e => setEditingTier({ ...editingTier, orden: parseInt(e.target.value) || 0 })} />
                </div>
                <div className="flex items-end gap-2">
                  <Switch checked={editingTier.activo ?? true} onCheckedChange={v => setEditingTier({ ...editingTier, activo: v })} />
                  <Label>Activo</Label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTierDialog(false)}>Cancelar</Button>
            <Button onClick={saveTier}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Entrega dialog */}
      <Dialog open={entregaDialog} onOpenChange={setEntregaDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar como entregado</DialogTitle>
            <DialogDescription>
              Usa esta opción solo si necesitas registrar una entrega manual sin QR.
            </DialogDescription>
          </DialogHeader>
          {entregaReward && (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">{profiles[entregaReward.user_id]?.nombre}</span> —{' '}
                {tiersById[entregaReward.tier_id]?.icono} {tiersById[entregaReward.tier_id]?.nombre}
              </p>
              <div>
                <Label>Notas (opcional)</Label>
                <Textarea value={entregaNotas} onChange={e => setEntregaNotas(e.target.value)} placeholder="Ej: entregado en el box, talla M..." />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEntregaDialog(false)}>Cancelar</Button>
            <Button onClick={marcarEntregado}>Confirmar entrega</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual award dialog */}
      <Dialog open={manualDialog} onOpenChange={setManualDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Otorgar premio manualmente</DialogTitle>
            <DialogDescription>
              Asigna un premio a un alumno para que después pueda canjearlo con su QR.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Alumno</Label>
              <Select value={manualUserId} onValueChange={setManualUserId}>
                <SelectTrigger><SelectValue placeholder="Selecciona alumno" /></SelectTrigger>
                <SelectContent>
                  {Object.values(profiles).map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Premio</Label>
              <Select value={manualTierId} onValueChange={setManualTierId}>
                <SelectTrigger><SelectValue placeholder="Selecciona premio" /></SelectTrigger>
                <SelectContent>
                  {tiers.filter(t => t.activo).map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.icono} {t.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Notas</Label>
              <Textarea value={manualNotas} onChange={e => setManualNotas(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualDialog(false)}>Cancelar</Button>
            <Button onClick={otorgarManual}>Otorgar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
