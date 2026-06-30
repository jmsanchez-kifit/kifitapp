import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Loader2, Gift, CheckCircle2 } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRewardId: string;
  tierNombre: string;
  tierIcono: string;
  premioNombre: string | null;
  onDelivered?: () => void;
}

export function RedeemQRDialog({ open, onOpenChange, userRewardId, tierNombre, tierIcono, premioNombre, onDelivered }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('create_reward_redemption_token', {
      _user_reward_id: userRewardId,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      onOpenChange(false);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      setToken(row.token);
      setExpiresAt(new Date(row.expires_at));
    }
  };

  useEffect(() => {
    if (open) generate();
    else {
      setToken(null);
      setExpiresAt(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userRewardId]);

  // Tick countdown
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);

  // Regenerate when expired
  useEffect(() => {
    if (!open || !expiresAt) return;
    if (expiresAt.getTime() <= now) {
      generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // Realtime: detectar entrega del premio
  useEffect(() => {
    if (!open) return;
    const channel = supabase
      .channel(`user_reward_${userRewardId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'user_rewards', filter: `id=eq.${userRewardId}` },
        (payload: any) => {
          if (payload.new?.delivered) {
            toast.success('¡Premio entregado! 🎁');
            onDelivered?.();
            onOpenChange(false);
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [open, userRewardId, onOpenChange, onDelivered]);

  const remainingMs = expiresAt ? Math.max(0, expiresAt.getTime() - now) : 0;
  const mm = Math.floor(remainingMs / 60000).toString().padStart(2, '0');
  const ss = Math.floor((remainingMs % 60000) / 1000).toString().padStart(2, '0');

  const url = token ? `${window.location.origin}/canjear?token=${token}` : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-primary" />
            Canjear premio
          </DialogTitle>
          <DialogDescription>
            Muéstrale este código a tu coach o admin para recibir tu premio.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          <div className="text-center">
            <div className="text-5xl mb-1">{tierIcono}</div>
            <div className="font-semibold">{tierNombre}</div>
            {premioNombre && <div className="text-sm text-primary mt-1">🎁 {premioNombre}</div>}
          </div>

          <div className="bg-white p-4 rounded-xl">
            {loading || !token ? (
              <div className="w-[220px] h-[220px] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : (
              <QRCodeSVG value={url} size={220} level="M" />
            )}
          </div>

          {token && (
            <>
              <div className="text-center">
                <div className="text-xs text-muted-foreground uppercase tracking-widest">Código</div>
                <div className="font-mono text-sm break-all px-4 mt-1">{token}</div>
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Expira en {mm}:{ss} (se renueva automáticamente)
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
