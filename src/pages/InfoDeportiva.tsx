import { useState, useEffect } from 'react';
import { BookOpen, TrendingUp, Apple, Moon, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import ReactMarkdown from 'react-markdown';
import { MACRO_PHASES } from '@/lib/macrocycleUtils';
import { WallFeed } from '@/components/wall/WallFeed';

interface InfoCard {
  id: string;
  section: string;
  title: string;
  content: string;
  emoji: string;
  orden: number;
}

const SECTION_CONFIG: Record<string, { icon: typeof TrendingUp; label: string; subtitle: string; colorClass: string; bgClass: string; borderClass: string }> = {
  sobrecarga: { icon: TrendingUp, label: 'Sobrecarga Progresiva', subtitle: 'La clave para mejorar', colorClass: 'text-primary', bgClass: 'bg-primary/10', borderClass: 'border-primary/10' },
  nutricion: { icon: Apple, label: 'Guía Nutricional', subtitle: 'Tips básicos', colorClass: 'text-green-500', bgClass: 'bg-green-500/10', borderClass: 'border-green-500/10' },
  sueno: { icon: Moon, label: 'Sueño y Descanso', subtitle: 'Recuperación óptima', colorClass: 'text-indigo-500', bgClass: 'bg-indigo-500/10', borderClass: 'border-indigo-500/10' },
};

export default function InfoDeportiva() {
  const [openSection, setOpenSection] = useState<string | null>('sobrecarga');
  const [cards, setCards] = useState<InfoCard[]>([]);

  useEffect(() => {
    const fetchCards = async () => {
      const { data } = await supabase
        .from('info_cards')
        .select('id, section, title, content, emoji, orden')
        .eq('is_published', true)
        .order('orden', { ascending: true });
      if (data) setCards(data as InfoCard[]);
    };
    fetchCards();
  }, []);

  const toggleSection = (id: string) => {
    setOpenSection(prev => prev === id ? null : id);
  };

  const cardsBySection = (section: string) => cards.filter(c => c.section === section);

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <BookOpen className="w-8 h-8 text-primary" />
          Info KIFIT
        </h1>
        <p className="text-muted-foreground mt-1">
          Guías y consejos para optimizar tu entrenamiento
        </p>
      </div>

      <WallFeed />

      {(['sobrecarga', 'nutricion', 'sueno'] as const).map(sectionKey => {
        const config = SECTION_CONFIG[sectionKey];
        const Icon = config.icon;
        const sectionCards = cardsBySection(sectionKey);

        if (sectionCards.length === 0 && sectionKey !== 'sobrecarga') return null;

        return (
          <section key={sectionKey} className="glass-card overflow-hidden">
            <button
              onClick={() => toggleSection(sectionKey)}
              className="w-full flex items-center justify-between p-6 text-left"
            >
              <div className="flex items-center gap-3">
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', config.bgClass)}>
                  <Icon className={cn('w-5 h-5', config.colorClass)} />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold">{config.label}</h2>
                  <p className="text-sm text-muted-foreground">{config.subtitle}</p>
                </div>
              </div>
              {openSection === sectionKey ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
            </button>
            {openSection === sectionKey && (
              <div className="px-6 pb-6 space-y-4">
                {sectionKey === 'sobrecarga' && (
                  <div className={cn('p-4 rounded-xl', config.bgClass.replace('/10', '/5'), `border ${config.borderClass}`)}>
                    <h3 className="font-semibold mb-3">Fases del macrociclo</h3>
                    <p className="text-sm text-muted-foreground mb-3">
                      Tu planificación sigue un ciclo de 5 semanas con estas fases:
                    </p>
                    <div className="space-y-2">
                      {MACRO_PHASES.map((phase, i) => (
                        <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-background border border-border">
                          <span className={cn('font-semibold text-sm', phase.color)}>{phase.name}</span>
                          <span className="text-sm font-mono text-muted-foreground">{phase.repRange}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-3 italic">
                      💡 Los rangos de repeticiones son una sugerencia. Ajusta según tu nivel y las indicaciones de tu coach.
                    </p>
                  </div>
                )}

                <div className={cn(
                  (sectionKey === 'nutricion' || sectionKey === 'sueno') ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-3'
                )}>
                  {sectionCards.map(card => (
                    <div key={card.id} className={cn('p-4 rounded-xl', config.bgClass.replace('/10', '/5'), `border ${config.borderClass}`)}>
                      <div className="text-2xl mb-2">{card.emoji}</div>
                      <h3 className="font-semibold text-sm mb-1">{card.title}</h3>
                      <div className="text-xs text-muted-foreground prose prose-sm dark:prose-invert max-w-none">
                        <ReactMarkdown>{card.content}</ReactMarkdown>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
