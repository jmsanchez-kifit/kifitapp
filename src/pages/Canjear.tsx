import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Scanner } from '@yudiel/react-qr-scanner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Camera, Keyboard, Gift, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';

type RedeemResult = {
  user_reward_id: string;
  alumno_id: string;
  alumno_nombre: string;
  tier_nombre: string;
  tier_icono: string;
  premio_nombre: string | null;
};

function extractToken(raw: string): string {
  try {
    const u = new URL(raw);
    const t = u.searchParams.get('token');
    if (t) return t;
  } catch { /* not a URL */ }
  return raw.trim();
}

export default function Canjear() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'scan' | 'manual'>('scan');
  const [manualToken, setManualToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RedeemResult | null>(null);
  const [notas, setNotas] = useState('');
  const [savingNotas, setSavingNotas] = useState(false);
  const processedRef = useRef<Set<string>>(new Set());

  const redeem = async (rawToken: string) => {
    const token = extractToken(rawToken);
    if (!token || processedRef.current.has(token)) return;
    processedRef.current.add(token);
    setLoading(true);
    const { data, error } = await supabase.rpc('redeem_reward_token', { _token: token, _notas: null });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      // permitir reintentos
      processedRef.current.delete(token);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      setResult(row as RedeemResult);
      toast.success('¡Premio entregado!');
    }
  };

  // Auto-canjear si llega ?token=
  useEffect(() => {
    const t = params.get('token');
    if (t) redeem(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveNotas = async () => {
    if (!result || !notas.trim()) return;
    setSavingNotas(true);
    const { error } = await supabase
      .from('user_rewards')
      .update({ notas })
      .eq('id', result.user_reward_id);
    setSavingNotas(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Notas guardadas');
  };

  const reset = () => {
    setResult(null);
    setNotas('');
    setManualToken('');
  };

  return (
    <div className="max-w-md mx-auto space-y-4 animate-fade-in">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <Gift className="w-8 h-8 text-primary" />
          Canjear premio
        </h1>
        <p className="text-muted-foreground mt-1">Escanea el QR del alumno o ingresa el código manualmente.</p>
      </div>

      {result ? (
        <Card className="p-6 border-primary/40 bg-primary/5 space-y-4">
          <div className="flex items-center gap-2 text-primary">
            <CheckCircle2 className="w-6 h-6" />
            <span className="font-semibold">Premio entregado</span>
          </div>
          <div className="text-center py-2">
            <div className="text-5xl mb-2">{result.tier_icono}</div>
            <div className="font-bold text-xl">{result.tier_nombre}</div>
            {result.premio_nombre && <div className="text-sm text-primary mt-1">🎁 {result.premio_nombre}</div>}
          </div>
          <div className="rounded-lg bg-secondary/30 p-3">
            <div className="text-xs text-muted-foreground uppercase tracking-widest">Alumno</div>
            <div className="font-semibold">{result.alumno_nombre}</div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Notas (opcional)</label>
            <Textarea
              value={notas}
              onChange={e => setNotas(e.target.value)}
              placeholder="Ej: entregado en sede centro"
              rows={2}
            />
            <Button onClick={saveNotas} disabled={savingNotas || !notas.trim()} className="w-full" variant="secondary">
              {savingNotas ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Guardar notas
            </Button>
          </div>
          <Button onClick={reset} className="w-full" variant="outline">
            <RotateCcw className="w-4 h-4 mr-2" />
            Canjear otro premio
          </Button>
        </Card>
      ) : (
        <>
          <div className="flex gap-2">
            <Button
              variant={mode === 'scan' ? 'default' : 'outline'}
              onClick={() => setMode('scan')}
              className="flex-1"
            >
              <Camera className="w-4 h-4 mr-2" /> Escanear
            </Button>
            <Button
              variant={mode === 'manual' ? 'default' : 'outline'}
              onClick={() => setMode('manual')}
              className="flex-1"
            >
              <Keyboard className="w-4 h-4 mr-2" /> Código
            </Button>
          </div>

          {mode === 'scan' ? (
            <Card className="p-0 overflow-hidden">
              <div className="aspect-square bg-black">
                <Scanner
                  onScan={(codes) => {
                    if (codes && codes.length > 0) redeem(codes[0].rawValue);
                  }}
                  onError={() => { /* silencioso */ }}
                  constraints={{ facingMode: 'environment' }}
                  styles={{ container: { width: '100%', height: '100%' } }}
                />
              </div>
              <div className="p-3 text-xs text-center text-muted-foreground">
                Apunta la cámara al QR del alumno
              </div>
            </Card>
          ) : (
            <Card className="p-4 space-y-3">
              <label className="text-sm font-medium">Código del alumno</label>
              <Input
                value={manualToken}
                onChange={e => setManualToken(e.target.value)}
                placeholder="Pega o escribe el código"
                autoFocus
              />
              <Button
                onClick={() => redeem(manualToken)}
                disabled={loading || !manualToken.trim()}
                className="w-full"
              >
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Gift className="w-4 h-4 mr-2" />}
                Canjear
              </Button>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
