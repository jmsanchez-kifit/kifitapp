import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

export function PlanVencido() {
  const { signOut } = useAuth();

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
      <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-6">
        <Lock className="w-8 h-8 text-muted-foreground" />
      </div>
      <h2 className="font-display text-2xl font-bold mb-2">Plan vencido</h2>
      <p className="text-muted-foreground max-w-sm mb-8">
        Tu membresía no está activa. Habla con tu coach para renovar tu plan y volver a entrenar.
      </p>
      <Button variant="outline" size="sm" onClick={signOut}>
        Cerrar sesión
      </Button>
    </div>
  );
}
