import { Timer, X, Play, Pause } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useRestTimer } from '@/hooks/useRestTimer';

interface RestTimerProps {
  className?: string;
}

const PRESET_TIMES = [
  { label: '60s', secs: 60 },
  { label: '90s', secs: 90 },
  { label: '2m', secs: 120 },
  { label: '3m', secs: 180 },
];

export function RestTimer({ className }: RestTimerProps) {
  const { secondsLeft, isRunning, start, stop, format, progress } = useRestTimer(90);

  if (!isRunning && secondsLeft === 0) {
    return (
      <div className={cn('flex items-center gap-2 flex-wrap', className)}>
        <Timer className="w-4 h-4 text-muted-foreground shrink-0" />
        <span className="text-xs text-muted-foreground">Descanso:</span>
        {PRESET_TIMES.map(({ label, secs }) => (
          <button
            key={secs}
            onClick={() => start(secs)}
            className="text-xs px-2 py-1 rounded-md bg-secondary hover:bg-accent transition-colors font-mono"
          >
            {label}
          </button>
        ))}
      </div>
    );
  }

  const color = secondsLeft > 30 ? 'text-green-500' : secondsLeft > 10 ? 'text-yellow-500' : 'text-destructive';

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="relative w-10 h-10 shrink-0">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15.9" fill="none" stroke="hsl(var(--secondary))" strokeWidth="3" />
          <circle
            cx="18" cy="18" r="15.9" fill="none"
            stroke="hsl(var(--primary))" strokeWidth="3"
            strokeDasharray={`${progress} 100`}
            strokeLinecap="round"
            className="transition-all duration-1000"
          />
        </svg>
        <Timer className="absolute inset-0 m-auto w-4 h-4 text-primary" />
      </div>

      <span className={cn('text-2xl font-mono font-bold tabular-nums', color)}>
        {format(secondsLeft)}
      </span>

      <div className="flex gap-1">
        {PRESET_TIMES.map(({ label, secs }) => (
          <button
            key={secs}
            onClick={() => start(secs)}
            className="text-[10px] px-1.5 py-0.5 rounded bg-secondary hover:bg-accent transition-colors font-mono"
          >
            {label}
          </button>
        ))}
        <button
          onClick={stop}
          className="p-1 rounded bg-secondary hover:bg-destructive/20 transition-colors"
          aria-label="Detener timer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
