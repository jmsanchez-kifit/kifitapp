import { useState, useEffect } from 'react';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Mail, Loader2, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

const emailSchema = z.string().trim().email('Ingresa un email válido').max(255);

interface ForgotPasswordDialogProps {
  defaultEmail?: string;
}

export function ForgotPasswordDialog({ defaultEmail = '' }: ForgotPasswordDialogProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (open) setEmail(defaultEmail);
  }, [open, defaultEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const sendEmail = async () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        toast.error(error.message);
      } else {
        setSent(true);
        setCooldown(30);
      }
    } catch {
      toast.error('Error inesperado');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendEmail();
  };

  const handleOpenChange = (value: boolean) => {
    setOpen(value);
    if (!value) {
      setSent(false);
      setEmail('');
      setCooldown(0);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button type="button" className="text-sm text-muted-foreground hover:text-primary transition-colors">
          ¿Olvidaste tu contraseña?
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {sent ? 'Email enviado' : 'Recuperar contraseña'}
          </DialogTitle>
        </DialogHeader>

        {sent ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <CheckCircle className="w-12 h-12 text-primary" />
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">
                Enviamos un enlace a <span className="font-medium text-foreground">{email}</span>
              </p>
              <p className="text-xs text-muted-foreground">El enlace vence en 1 hora.</p>
            </div>
            <ol className="text-sm text-left space-y-2 w-full bg-muted/40 rounded-lg p-4">
              <li className="flex gap-2"><span className="font-bold text-primary">1.</span> Abre tu correo y busca el mensaje de KIFIT</li>
              <li className="flex gap-2"><span className="font-bold text-primary">2.</span> Haz clic en "Restablecer contraseña"</li>
              <li className="flex gap-2"><span className="font-bold text-primary">3.</span> Crea tu nueva contraseña</li>
              <li className="flex gap-2 text-muted-foreground"><span className="font-bold">!</span> Si no lo ves, revisa la carpeta de spam</li>
            </ol>
            <div className="flex flex-col gap-2 w-full">
              <Button
                variant="outline"
                onClick={sendEmail}
                disabled={cooldown > 0 || loading}
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : cooldown > 0 ? (
                  `Reenviar en ${cooldown}s`
                ) : (
                  'Reenviar enlace'
                )}
              </Button>
              <Button variant="gym" onClick={() => handleOpenChange(false)}>
                Entendido
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Ingresa el email asociado a tu cuenta KIFIT y te enviaremos un enlace para crear una nueva contraseña.
            </p>
            <div className="space-y-2">
              <Label htmlFor="reset-email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="tu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-12"
                  autoComplete="email"
                />
              </div>
            </div>
            <Button type="submit" variant="gym" size="lg" className="w-full" disabled={loading}>
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                'Enviar enlace de recuperación'
              )}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
