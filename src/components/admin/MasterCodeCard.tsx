import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { KeyRound, Copy, RefreshCw, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

export function MasterCodeCard() {
  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('get_master_code');
    if (error) {
      toast.error('No se pudo cargar el código maestro');
      setCode(null);
    } else {
      setCode(data as string);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCopy = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    toast.success('Código copiado');
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    const { data, error } = await supabase.rpc('regenerate_master_code');
    if (error) {
      toast.error('No se pudo regenerar el código');
    } else {
      setCode(data as string);
      toast.success('Código maestro regenerado');
    }
    setRegenerating(false);
  };

  return (
    <div className="glass-card p-6">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold">Código maestro KIFIT</h2>
            <p className="text-sm text-muted-foreground">
              Necesario para crear cuentas nuevas
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 bg-secondary/50 border border-border rounded-lg px-4 py-3 font-mono text-2xl tracking-[0.5em] text-center">
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
          ) : (
            code ?? '------'
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleCopy} disabled={!code || loading}>
            <Copy className="w-4 h-4 mr-2" />
            Copiar
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="default" disabled={loading || regenerating}>
                {regenerating ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Regenerar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Regenerar código maestro?</AlertDialogTitle>
                <AlertDialogDescription>
                  El código actual dejará de funcionar inmediatamente. Quienes intenten
                  registrarse con el código antiguo verán un error. Asegúrate de
                  comunicar el nuevo código a tus alumnos.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleRegenerate}>
                  Sí, regenerar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
}
