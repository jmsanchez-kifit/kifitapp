import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dumbbell, Mail, Lock, User, Loader2, MailCheck, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ForgotPasswordDialog } from '@/components/auth/ForgotPasswordDialog';

function cleanRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase();
}

function formatRut(rut: string): string {
  const cleaned = cleanRut(rut);
  if (cleaned.length < 2) return cleaned;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  const bodyFormatted = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${bodyFormatted}-${dv}`;
}

function normalizeRut(rut: string): string {
  // Guarda sin puntos, con guion: "12345678-9"
  const cleaned = cleanRut(rut);
  if (cleaned.length < 2) return cleaned;
  return `${cleaned.slice(0, -1)}-${cleaned.slice(-1)}`;
}

function validateRut(rut: string): boolean {
  const cleaned = cleanRut(rut);
  if (!/^\d{7,8}[0-9K]$/.test(cleaned)) return false;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  let sum = 0, mult = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const rem = 11 - (sum % 11);
  const expected = rem === 11 ? '0' : rem === 10 ? 'K' : String(rem);
  return dv === expected;
}

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

const signupSchema = loginSchema.extend({
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres').max(100),
  rut: z.string().refine(v => validateRut(v), 'RUT inválido (ej: 12.345.678-9)'),
});

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [rut, setRut] = useState('');
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get('verified') === '1') {
      toast.success('¡Email verificado! Ya puedes iniciar sesión.');
      searchParams.delete('verified');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const resendVerification = async (target: string) => {
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: target,
        options: { emailRedirectTo: `${window.location.origin}/auth?verified=1` },
      });
      if (error) {
        toast.error(error.message || 'No se pudo reenviar el correo');
      } else {
        toast.success('Correo de verificación reenviado');
        setResendCooldown(30);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isLogin) {
        const result = loginSchema.safeParse({ email, password });
        if (!result.success) {
          toast.error(result.error.errors[0].message);
          setLoading(false);
          return;
        }

        const { error } = await signIn(email, password);
        if (error) {
          const msg = error.message || '';
          if (msg.toLowerCase().includes('email not confirmed')) {
            toast.error('Debes verificar tu email antes de iniciar sesión.', {
              action: {
                label: 'Reenviar correo',
                onClick: () => resendVerification(email),
              },
              duration: 8000,
            });
          } else if (msg.includes('Invalid login credentials')) {
            toast.error('Credenciales inválidas');
          } else {
            toast.error(msg);
          }
        } else {
          toast.success('¡Bienvenido!');
          navigate('/dashboard');
        }
      } else {
        const result = signupSchema.safeParse({ email, password, nombre, rut });
        if (!result.success) {
          toast.error(result.error.errors[0].message);
          setLoading(false);
          return;
        }

        const { error } = await signUp(email, password, nombre, normalizeRut(rut));
        if (error) {
          if (
            error.message.includes('already registered') ||
            error.message.includes('ya está registrado') ||
            error.message.includes('User already registered')
          ) {
            toast.error('Este email ya está registrado');
          } else {
            toast.error(error.message);
          }
        } else {
          setPendingEmail(email);
          setResendCooldown(30);
          toast.success('¡Cuenta creada! Revisa tu correo para verificar.');
        }
      }
    } catch (err) {
      toast.error('Error inesperado. Intenta de nuevo.');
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
          {pendingEmail ? (
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center shadow-glow">
                <MailCheck className="w-8 h-8 text-primary-foreground" />
              </div>
              <h1 className="font-display text-2xl font-bold">Revisa tu correo</h1>
              <p className="text-muted-foreground">
                Te enviamos un enlace de verificación a{' '}
                <span className="font-medium text-foreground">{pendingEmail}</span>.
                Confírmalo y luego vuelve a iniciar sesión para ingresar tu código KIFIT.
              </p>
              <Button
                variant="outline"
                className="w-full"
                disabled={resending || resendCooldown > 0}
                onClick={() => resendVerification(pendingEmail)}
              >
                {resending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : resendCooldown > 0 ? (
                  `Reenviar en ${resendCooldown}s`
                ) : (
                  'Reenviar correo'
                )}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setPendingEmail(null);
                  setIsLogin(true);
                }}
                className="text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                Volver al inicio de sesión
              </button>
            </div>
          ) : (
            <>
              {/* Logo */}
              <div className="flex flex-col items-center mb-8">
                <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center shadow-glow mb-4">
                  <Dumbbell className="w-8 h-8 text-primary-foreground" />
                </div>
                <h1 className="font-display text-3xl font-bold">Registro KIFIT</h1>
                <p className="text-muted-foreground mt-2">
                  {isLogin ? 'Inicia sesión para continuar' : 'Crea tu cuenta'}
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="nombre">Nombre</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                        <Input
                          id="nombre"
                          type="text"
                          placeholder="Tu nombre"
                          value={nombre}
                          onChange={(e) => setNombre(e.target.value)}
                          className="pl-10 h-12"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rut">RUT</Label>
                      <div className="relative">
                        <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                        <Input
                          id="rut"
                          type="text"
                          placeholder="12.345.678-9"
                          value={formatRut(rut)}
                          onChange={(e) => setRut(cleanRut(e.target.value))}
                          className="pl-10 h-12"
                          maxLength={12}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Lo usamos para asociar tu plan de entrenamiento.
                      </p>
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="tu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10 h-12"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Contraseña</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10 h-12"
                    />
                  </div>
                </div>

                {isLogin && (
                  <div className="flex justify-end">
                    <ForgotPasswordDialog defaultEmail={email} />
                  </div>
                )}

                <Button
                  type="submit"
                  variant="gym"
                  size="lg"
                  className="w-full"
                  disabled={loading}
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : isLogin ? (
                    'Iniciar sesión'
                  ) : (
                    'Crear cuenta'
                  )}
                </Button>
              </form>

              {/* Toggle */}
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => setIsLogin(!isLogin)}
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  {isLogin ? (
                    <>
                      ¿No tienes cuenta?{' '}
                      <span className="font-medium text-primary">Regístrate</span>
                    </>
                  ) : (
                    <>
                      ¿Ya tienes cuenta?{' '}
                      <span className="font-medium text-primary">Inicia sesión</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
