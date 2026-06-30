import { useState } from 'react';
import { Moon, Battery, Activity, Brain, Smile, Clock, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface WellnessAnswers {
  sleep_score: number;
  energy_score: number;
  soreness_score: number;
  stress_score: number;
  mood_score: number;
  sleep_hours: string;
  notes: string;
}

interface WellnessQuestionnaireProps {
  onComplete: (answers: WellnessAnswers) => void;
  saving?: boolean;
}

const QUESTIONS = [
  {
    key: 'sleep_score' as const,
    icon: Moon,
    question: '¿Cómo fue tu sueño anoche?',
    labels: { 1: 'Muy malo', 2: 'Malo', 3: 'Normal', 4: 'Bueno', 5: 'Excelente' },
  },
  {
    key: 'energy_score' as const,
    icon: Battery,
    question: '¿Cómo te sientes físicamente hoy?',
    labels: { 1: 'Muy cansado', 2: 'Cansado', 3: 'Normal', 4: 'Bien', 5: 'Muy fresco' },
  },
  {
    key: 'soreness_score' as const,
    icon: Activity,
    question: '¿Qué tan doloridos están tus músculos?',
    labels: { 1: 'Mucho dolor', 2: 'Dolor', 3: 'Algo', 4: 'Poco', 5: 'Sin dolor' },
  },
  {
    key: 'stress_score' as const,
    icon: Brain,
    question: '¿Qué tan estresado te sientes hoy?',
    labels: { 1: 'Muy estresado', 2: 'Estresado', 3: 'Normal', 4: 'Relajado', 5: 'Muy relajado' },
  },
  {
    key: 'mood_score' as const,
    icon: Smile,
    question: '¿Cómo está tu ánimo hoy?',
    labels: { 1: 'Muy bajo', 2: 'Bajo', 3: 'Normal', 4: 'Bien', 5: 'Excelente' },
  },
];

const SCORE_EMOJIS: Record<number, string> = {
  1: '😫',
  2: '😕',
  3: '😐',
  4: '🙂',
  5: '😁',
};

const SCORE_COLORS: Record<number, string> = {
  1: 'border-destructive bg-destructive/10 text-destructive',
  2: 'border-orange-500 bg-orange-500/10 text-orange-500',
  3: 'border-yellow-500 bg-yellow-500/10 text-yellow-500',
  4: 'border-primary bg-primary/10 text-primary',
  5: 'border-green-500 bg-green-500/10 text-green-500',
};

export function WellnessQuestionnaire({ onComplete, saving }: WellnessQuestionnaireProps) {
  const [answers, setAnswers] = useState<WellnessAnswers>({
    sleep_score: 0,
    energy_score: 0,
    soreness_score: 0,
    stress_score: 0,
    mood_score: 0,
    sleep_hours: '',
    notes: '',
  });

  const allAnswered = QUESTIONS.every(q => answers[q.key] > 0);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="text-center">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
          <Activity className="w-8 h-8 text-primary" />
        </div>
        <h2 className="font-display text-2xl font-bold">¿Cómo te sientes hoy?</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Completa tu wellness check antes de entrenar
        </p>
      </div>

      {QUESTIONS.map((q) => {
        const Icon = q.icon;
        return (
          <div key={q.key} className="glass-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Icon className="w-5 h-5 text-primary" />
              <span className="font-semibold text-sm">{q.question}</span>
            </div>
            <div className="flex gap-2">
              {([1, 2, 3, 4, 5] as const).map(val => (
                <button
                  key={val}
                  onClick={() => setAnswers(prev => ({ ...prev, [q.key]: val }))}
                  className={cn(
                    'flex-1 py-3 px-1 rounded-xl text-center transition-all border-2 flex flex-col items-center gap-1',
                    answers[q.key] === val
                      ? SCORE_COLORS[val]
                      : 'border-border bg-secondary/30 text-muted-foreground hover:border-primary/50'
                  )}
                >
                  <span className="text-lg">{SCORE_EMOJIS[val]}</span>
                  <span className="text-[10px] leading-tight font-medium">{q.labels[val]}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {/* Optional fields */}
      <div className="glass-card p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-primary" />
          <span className="font-semibold text-sm">Horas de sueño (opcional)</span>
        </div>
        <Input
          type="number"
          step="0.5"
          min="0"
          max="24"
          placeholder="Ej: 7.5"
          value={answers.sleep_hours}
          onChange={(e) => setAnswers(prev => ({ ...prev, sleep_hours: e.target.value }))}
          className="h-10"
        />

        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-primary" />
          <span className="font-semibold text-sm">Comentario (opcional)</span>
        </div>
        <Textarea
          placeholder="¿Algo más que quieras mencionar?"
          value={answers.notes}
          onChange={(e) => setAnswers(prev => ({ ...prev, notes: e.target.value }))}
          rows={2}
        />
      </div>

      <Button
        variant="gym"
        className="w-full"
        size="lg"
        onClick={() => onComplete(answers)}
        disabled={!allAnswered || saving}
      >
        {saving ? 'Guardando...' : 'Continuar al entrenamiento →'}
      </Button>
    </div>
  );
}
