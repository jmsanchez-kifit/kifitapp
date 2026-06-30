import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Bell, BellRing, Check, CheckCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface Item {
  id: string;
  read_at: string | null;
  acknowledged_at: string | null;
  notifications: {
    id: string;
    titulo: string;
    mensaje: string;
    url: string | null;
    created_at: string;
  } | null;
}

export function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const { status, subscribe } = usePushNotifications();

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('notification_recipients')
      .select('id, read_at, acknowledged_at, notifications(id, titulo, mensaje, url, created_at)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);
    if (data) setItems(data as any);
  }, [user]);

  useEffect(() => {
    load();
    if (!user) return;
    const ch = supabase
      .channel('notif-' + user.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notification_recipients', filter: `user_id=eq.${user.id}` },
        () => load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, load]);

  const unread = items.filter((i) => !i.read_at).length;

  const handleOpen = async (next: boolean) => {
    setOpen(next);
    if (next && unread > 0 && user) {
      const ids = items.filter((i) => !i.read_at).map((i) => i.id);
      await supabase
        .from('notification_recipients')
        .update({ read_at: new Date().toISOString() })
        .in('id', ids);
      load();
    }
  };

  const handleClick = (it: Item) => {
    setOpen(false);
    const url = it.notifications?.url;
    if (url) {
      if (url.startsWith('http')) window.open(url, '_blank');
      else navigate(url);
    }
  };

  const acknowledge = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const now = new Date().toISOString();
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, acknowledged_at: now } : i)));
    const { error } = await supabase
      .from('notification_recipients')
      .update({ acknowledged_at: now })
      .eq('id', id);
    if (error) {
      toast.error('No se pudo acusar recibo');
      load();
    }
  };

  const remove = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((i) => i.id !== id));
    const { error } = await supabase.from('notification_recipients').delete().eq('id', id);
    if (error) {
      toast.error('No se pudo eliminar');
      load();
    }
  };

  const acknowledgeAll = async () => {
    if (!user) return;
    const pending = items.filter((i) => !i.acknowledged_at).map((i) => i.id);
    if (pending.length === 0) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((i) => (i.acknowledged_at ? i : { ...i, acknowledged_at: now })));
    const { error } = await supabase
      .from('notification_recipients')
      .update({ acknowledged_at: now })
      .in('id', pending);
    if (error) {
      toast.error('No se pudieron acusar todas');
      load();
    }
  };

  const deleteRead = async () => {
    if (!user) return;
    const ids = items.filter((i) => i.read_at).map((i) => i.id);
    if (ids.length === 0) return;
    setItems((prev) => prev.filter((i) => !i.read_at));
    const { error } = await supabase.from('notification_recipients').delete().in('id', ids);
    if (error) {
      toast.error('No se pudieron eliminar');
      load();
    } else {
      toast.success(`${ids.length} eliminada(s)`);
    }
  };

  if (!user) return null;

  return (
    <Popover open={open} onOpenChange={handleOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          {unread > 0 ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-primary text-primary-foreground text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="p-3 border-b flex items-center justify-between gap-2">
          <p className="font-semibold">Notificaciones</p>
          {status !== 'granted' && status !== 'unsupported' && (
            <Button size="sm" variant="outline" onClick={subscribe}>
              Activar push
            </Button>
          )}
        </div>
        {items.length > 0 && (
          <div className="px-2 py-1.5 border-b flex items-center justify-between gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs gap-1"
              onClick={acknowledgeAll}
              disabled={items.every((i) => i.acknowledged_at)}
            >
              <CheckCheck className="w-3.5 h-3.5" /> Acusar todas
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs gap-1 text-destructive hover:text-destructive"
              onClick={deleteRead}
              disabled={!items.some((i) => i.read_at)}
            >
              <Trash2 className="w-3.5 h-3.5" /> Borrar leídas
            </Button>
          </div>
        )}
        <div className="max-h-96 overflow-auto">
          {items.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground text-center">Sin notificaciones aún.</p>
          )}
          {items.map((it) => {
            const n = it.notifications;
            if (!n) return null;
            const ack = !!it.acknowledged_at;
            return (
              <div
                key={it.id}
                onClick={() => handleClick(it)}
                className={cn(
                  'w-full text-left p-3 border-b hover:bg-accent transition-colors cursor-pointer',
                  !it.read_at && 'bg-accent/40',
                  ack && 'opacity-60'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm">{n.titulo}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{n.mensaje}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {new Date(n.created_at).toLocaleString('es-CL')}
                      {ack && ' · ✓ Recibido'}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    {!ack && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={(e) => acknowledge(e, it.id)}
                        title="Acusar recibo"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={(e) => remove(e, it.id)}
                      title="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
