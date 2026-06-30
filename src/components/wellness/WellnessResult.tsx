import { AlertTriangle, CheckCircle, ShieldAlert, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface WellnessResultProps {
  wellnessScore: number;
  alertStatus: 'green' | 'yellow' | 'red';
  onContinue: () => void;
}

const STATUS_CONFIG = {
  green: {
    icon: CheckCircle,
    title: 'Estado óptimo',
    message: 'Tu estado de recuperación es bueno. Puedes realizar el entrenamiento planificado.',
    bgClass: 'bg-green-500/10 border-green-500/40',
    textClass: 'text-green-500',
    scoreClass: 'text-green-500',
    label: '¡Todo bien!',
  },
  yellow: {
    icon: AlertTriangle,
    title: 'Fatiga moderada',
    message: 'Tu nivel de recuperación hoy es moderado. Se recomienda reducir intensidad o volumen del entrenamiento.',
    bgClass: 'bg-yellow-500/10 border-yellow-500/40',
    textClass: 'text-yellow-500',
    scoreClass: 'text-yellow-500',
    label: 'Precaución',
  },
  red: {
    icon: ShieldAlert,
    title: 'Alto riesgo de sobrecarga',
    message: 'Tu estado de recuperación es bajo y existe riesgo de sobrecarga. Se recomienda reducir la carga del entrenamiento o realizar una sesión regenerativa.',
    bgClass: 'bg-destructive/10 border-destructive/40',
    textClass: 'text-destructive',
    scoreClass: 'text-destructive',
    label: 'Alerta',
  },
};

export function WellnessResult({ wellnessScore, alertStatus, onContinue }: WellnessResultProps) {
  const config = STATUS_CONFIG[alertStatus];
  const Icon = config.icon;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold">Tu Wellness Score</h2>
      </div>

      {/* Score circle */}
      <div className="flex justify-center">
        <div className={cn(
          'w-36 h-36 rounded-full border-4 flex flex-col items-center justify-center',
          config.bgClass
        )}>
          <span className={cn('text-4xl font-bold', config.scoreClass)}>
            {Math.round(wellnessScore)}
          </span>
          <span className={cn('text-sm font-medium', config.textClass)}>/100</span>
        </div>
      </div>

      {/* Status card */}
      <div className={cn('rounded-xl border-2 p-5 space-y-3', config.bgClass)}>
        <div className="flex items-center gap-2">
          <Icon className={cn('w-6 h-6', config.textClass)} />
          <span className={cn('font-display font-bold text-lg', config.textClass)}>
            {config.title}
          </span>
        </div>
        <p className="text-sm text-foreground/80 leading-relaxed">
          {config.message}
        </p>
      </div>

      <Button variant="gym" className="w-full" size="lg" onClick={onContinue}>
        Ir al entrenamiento
        <ArrowRight className="w-5 h-5 ml-2" />
      </Button>
    </div>
  );
}
