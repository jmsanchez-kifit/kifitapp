import { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, Wifi } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useOfflineQueue } from '@/hooks/useOfflineQueue';

export function OfflineBanner() {
  const { isOnline, pendingCount, syncQueue, syncing } = useOfflineQueue();
  const [showOnlineBrief, setShowOnlineBrief] = useState(false);

  useEffect(() => {
    if (isOnline && pendingCount === 0) {
      setShowOnlineBrief(true);
      const t = setTimeout(() => setShowOnlineBrief(false), 3000);
      return () => clearTimeout(t);
    }
  }, [isOnline, pendingCount]);

  if (isOnline && !showOnlineBrief && pendingCount === 0) return null;

  if (!isOnline) {
    return (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full bg-destructive text-destructive-foreground text-sm font-medium shadow-lg">
        <WifiOff className="w-4 h-4" />
        Sin conexión
        {pendingCount > 0 && <span className="ml-1 bg-destructive-foreground/20 rounded-full px-2 text-xs">{pendingCount} pendiente{pendingCount > 1 ? 's' : ''}</span>}
      </div>
    );
  }

  if (pendingCount > 0) {
    return (
      <button
        onClick={syncQueue}
        disabled={syncing}
        className={cn(
          'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium shadow-lg transition-opacity',
          'bg-primary text-primary-foreground hover:bg-primary/90',
          syncing && 'opacity-70 cursor-not-allowed'
        )}
      >
        <RefreshCw className={cn('w-4 h-4', syncing && 'animate-spin')} />
        {syncing ? 'Sincronizando…' : `Sincronizar ${pendingCount} registro${pendingCount > 1 ? 's' : ''}`}
      </button>
    );
  }

  if (showOnlineBrief) {
    return (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full bg-green-600 text-white text-sm font-medium shadow-lg animate-fade-in">
        <Wifi className="w-4 h-4" />
        Conexión restaurada
      </div>
    );
  }

  return null;
}
