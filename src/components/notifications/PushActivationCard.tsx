import { Bell, BellOff, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePushNotifications } from '@/hooks/usePushNotifications';

export function PushActivationCard() {
  const { status, subscribing, subscribe } = usePushNotifications();

  if (status === 'loading') return null;

  if (status === 'unsupported') {
    return (
      <Card className="p-4 border-dashed">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <BellOff className="w-5 h-5" />
          <p>
            Tu navegador no soporta notificaciones push. En iPhone, instala KIFIT a la pantalla
            de inicio para recibirlas.
          </p>
        </div>
      </Card>
    );
  }

  if (status === 'granted') {
    return (
      <Card className="p-4 bg-primary/10 border-primary/30">
        <div className="flex items-center gap-3 text-sm">
          <Check className="w-5 h-5 text-primary" />
          <p className="text-foreground">Notificaciones activadas en este dispositivo.</p>
        </div>
      </Card>
    );
  }

  if (status === 'denied') {
    return (
      <Card className="p-4 border-dashed">
        <div className="flex items-start gap-3">
          <BellOff className="w-5 h-5 text-muted-foreground mt-0.5" />
          <div className="text-sm">
            <p className="font-medium">Notificaciones bloqueadas</p>
            <p className="text-muted-foreground mt-1">
              Tu navegador bloqueó las notificaciones. Habilítalas desde la configuración del
              sitio (candado junto a la URL) y vuelve aquí.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4 bg-gradient-to-br from-primary/15 to-primary/5 border-primary/30">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
          <Bell className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold">Recibe avisos de tu entrenamiento</p>
          <p className="text-sm text-muted-foreground mt-0.5">
            Tu coach podrá enviarte recordatorios y novedades aunque tengas KIFIT cerrado.
          </p>
          <Button
            size="sm"
            onClick={subscribe}
            disabled={subscribing}
            className="mt-3"
          >
            <Bell className="w-4 h-4 mr-2" />
            {subscribing ? 'Activando...' : 'Activar notificaciones'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
