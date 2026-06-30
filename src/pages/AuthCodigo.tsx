import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dumbbell, Lock, Loader2, LogOut } from 'lucide-react';
import { toast } from 'sonner';

export default function AuthCodigo() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const { user, role, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get('verified') === '1') {
      toast.success('¡Email verificado! Ahora ingresa tu código KIFIT para activar tu cuenta.');
      searchParams.delete('verified');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  // Admins y coaches no necesitan código KIFIT
  if (role === 'admin' || role === 'coach' || role === 'alumno') {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[A-Z]{6}$/.test(code)) {
      toast.error('El código KIFIT debe ser de 6 letras');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('complete_master_code_validation', { _code: code });
      if (error) {
        toast.error(error.message);
        return;
      }
      if (!data) {
        toast.error('Código KIFIT inválido. Pídeselo a tu coach.');
        return;
      }
      toast.success('¡Código validado!');
      // Forzar refresh del rol
      window.location.href = '/dashboard';
    } catch (err: any) {
      toast.error(err?.message || 'Error inesperado');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 -left-20 w-80 h-80 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md animate-fade-in">
        <div className="glass-card p-8">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center shadow-glow mb-4">
              <Dumbbell className="w-8 h-8 text-primary-foreground" />
            </div>
            <h1 className="font-display text-2xl font-bold">Ingresa tu Código KIFIT</h1>
            <p className="text-muted-foreground mt-2 text-center text-sm">
              Para completar tu registro necesitas el código de 6 letras que te entregó tu coach.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="code">Código KIFIT</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="code"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  placeholder="ABCDEF"
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6))
                  }
                  maxLength={6}
                  className="pl-10 h-12 tracking-[0.4em] font-mono uppercase"
                />
              </div>
            </div>

            <Button type="submit" variant="gym" size="lg" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Validar y continuar'}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={async () => {
                await signOut();
                navigate('/auth');
              }}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Salir
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
