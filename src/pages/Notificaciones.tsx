import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Bell, Send, Users as UsersIcon, User as UserIcon, Globe } from 'lucide-react';

type Audience = 'all' | 'group' | 'user';

interface Group { id: string; nombre: string }
interface Alumno { id: string; nombre: string; email: string }
interface NotifRow {
  id: string;
  titulo: string;
  mensaje: string;
  url: string | null;
  audience_type: string;
  total_recipients: number;
  push_sent: number;
  created_at: string;
}

export default function Notificaciones() {
  const [titulo, setTitulo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [url, setUrl] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [groups, setGroups] = useState<Group[]>([]);
  const [alumnos, setAlumnos] = useState<Alumno[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedAlumnos, setSelectedAlumnos] = useState<string[]>([]);
  const [alumnoSearch, setAlumnoSearch] = useState('');
  const [history, setHistory] = useState<NotifRow[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      const [g, roles, h] = await Promise.all([
        supabase.from('groups').select('id, nombre').order('nombre'),
        supabase.from('user_roles').select('user_id').eq('role', 'alumno'),
        supabase
          .from('notifications')
          .select('id, titulo, mensaje, url, audience_type, total_recipients, push_sent, created_at')
          .order('created_at', { ascending: false })
          .limit(20),
      ]);
      if (g.data) setGroups(g.data as Group[]);
      if (roles.data && roles.data.length) {
        const ids = roles.data.map((r: any) => r.user_id);
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, nombre, email')
          .in('id', ids);
        if (profs) {
          setAlumnos(
            profs.map((p: any) => ({ id: p.id, nombre: p.nombre || p.email, email: p.email }))
          );
        }
      }
      if (h.data) setHistory(h.data as NotifRow[]);
    })();
  }, []);

  const filteredAlumnos = useMemo(() => {
    const q = alumnoSearch.trim().toLowerCase();
    if (!q) return alumnos;
    return alumnos.filter((a) => a.nombre.toLowerCase().includes(q) || a.email.toLowerCase().includes(q));
  }, [alumnos, alumnoSearch]);

  const toggleGroup = (id: string) =>
    setSelectedGroups((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleAlumno = (id: string) =>
    setSelectedAlumnos((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const handleSend = async () => {
    if (!titulo.trim() || !mensaje.trim()) {
      toast.error('Completa título y mensaje');
      return;
    }
    if (audience === 'group' && selectedGroups.length === 0) {
      toast.error('Selecciona al menos un grupo');
      return;
    }
    if (audience === 'user' && selectedAlumnos.length === 0) {
      toast.error('Selecciona al menos un alumno');
      return;
    }
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-notification', {
        body: {
          titulo: titulo.trim(),
          mensaje: mensaje.trim(),
          url: url.trim() || undefined,
          audience_type: audience,
          audience_ids: audience === 'group' ? selectedGroups : audience === 'user' ? selectedAlumnos : [],
        },
      });
      if (error) throw error;
      toast.success(
        `Enviado a ${data.total_recipients} alumno(s). Push entregados: ${data.push_sent}/${data.subscriptions_found}.`
      );
      setTitulo('');
      setMensaje('');
      setUrl('');
      setSelectedGroups([]);
      setSelectedAlumnos([]);
      // refresh history
      const h = await supabase
        .from('notifications')
        .select('id, titulo, mensaje, url, audience_type, total_recipients, push_sent, created_at')
        .order('created_at', { ascending: false })
        .limit(20);
      if (h.data) setHistory(h.data as NotifRow[]);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Error al enviar');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Bell className="w-7 h-7 text-primary" />
        <h1 className="text-3xl font-bold">Notificaciones push</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Nueva notificación</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="titulo">Título</Label>
            <Input
              id="titulo"
              maxLength={80}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej: ¡Mañana entrenamos a las 7!"
            />
          </div>
          <div>
            <Label htmlFor="mensaje">Mensaje</Label>
            <Textarea
              id="mensaje"
              maxLength={300}
              rows={3}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              placeholder="Detalle de la notificación..."
            />
          </div>
          <div>
            <Label htmlFor="url">Enlace al tocar (opcional)</Label>
            <Input
              id="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="/entrenar o https://..."
            />
          </div>

          <div>
            <Label>Destinatarios</Label>
            <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  <span className="flex items-center gap-2"><Globe className="w-4 h-4" /> Todos los alumnos</span>
                </SelectItem>
                <SelectItem value="group">
                  <span className="flex items-center gap-2"><UsersIcon className="w-4 h-4" /> Por grupo</span>
                </SelectItem>
                <SelectItem value="user">
                  <span className="flex items-center gap-2"><UserIcon className="w-4 h-4" /> Alumno específico</span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {audience === 'group' && (
            <div className="space-y-2 max-h-60 overflow-auto rounded-md border p-3">
              {groups.length === 0 && <p className="text-sm text-muted-foreground">No hay grupos.</p>}
              {groups.map((g) => (
                <label key={g.id} className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={selectedGroups.includes(g.id)}
                    onCheckedChange={() => toggleGroup(g.id)}
                  />
                  <span>{g.nombre}</span>
                </label>
              ))}
            </div>
          )}

          {audience === 'user' && (
            <div className="space-y-2">
              <Input
                placeholder="Buscar alumno por nombre o email..."
                value={alumnoSearch}
                onChange={(e) => setAlumnoSearch(e.target.value)}
              />
              <div className="max-h-60 overflow-auto rounded-md border p-3 space-y-1">
                {filteredAlumnos.length === 0 && (
                  <p className="text-sm text-muted-foreground">Sin coincidencias.</p>
                )}
                {filteredAlumnos.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={selectedAlumnos.includes(a.id)}
                      onCheckedChange={() => toggleAlumno(a.id)}
                    />
                    <span className="text-sm">
                      {a.nombre} <span className="text-muted-foreground">· {a.email}</span>
                    </span>
                  </label>
                ))}
              </div>
              {selectedAlumnos.length > 0 && (
                <p className="text-xs text-muted-foreground">{selectedAlumnos.length} seleccionado(s)</p>
              )}
            </div>
          )}

          <Button onClick={handleSend} disabled={sending} className="w-full">
            <Send className="w-4 h-4 mr-2" />
            {sending ? 'Enviando...' : 'Enviar notificación'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Historial reciente</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 && (
            <p className="text-sm text-muted-foreground">Aún no has enviado notificaciones.</p>
          )}
          <ul className="space-y-3">
            {history.map((n) => (
              <li key={n.id} className="border rounded-md p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{n.titulo}</p>
                    <p className="text-sm text-muted-foreground line-clamp-2">{n.mensaje}</p>
                  </div>
                  <Badge variant="outline">{n.audience_type}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {new Date(n.created_at).toLocaleString('es-CL')} ·{' '}
                  Push: {n.push_sent}/{n.total_recipients}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
