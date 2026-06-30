import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Eye, EyeOff, GripVertical } from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@/lib/utils';

interface InfoCard {
  id: string;
  section: string;
  title: string;
  content: string;
  emoji: string;
  orden: number;
  is_published: boolean;
}

const SECTIONS = [
  { value: 'sobrecarga', label: 'Sobrecarga Progresiva', icon: '📈' },
  { value: 'nutricion', label: 'Guía Nutricional', icon: '🍎' },
  { value: 'sueno', label: 'Sueño y Descanso', icon: '🌙' },
];

const SECTION_COLORS: Record<string, string> = {
  sobrecarga: 'bg-primary/10 text-primary border-primary/20',
  nutricion: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  sueno: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20',
};

function SortableCardItem({ card, onTogglePublish, onEdit, onDelete }: {
  card: InfoCard;
  onTogglePublish: (card: InfoCard) => void;
  onEdit: (card: InfoCard) => void;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className={cn('glass-card p-4 flex items-start gap-4', isDragging && 'opacity-50 z-50')}>
      <button className="mt-1 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none" {...attributes} {...listeners}>
        <GripVertical className="w-5 h-5" />
      </button>
      <span className="text-2xl">{card.emoji}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold text-sm">{card.title}</h3>
          <Badge variant="outline" className={SECTION_COLORS[card.section] || 'bg-muted text-muted-foreground border-border'}>
            {SECTIONS.find(s => s.value === card.section)?.label || card.section}
          </Badge>
          {!card.is_published && (
            <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">Oculta</Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1 line-clamp-2 whitespace-pre-line">{card.content}</p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onTogglePublish(card)} title={card.is_published ? 'Ocultar' : 'Mostrar'}>
          {card.is_published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEdit(card)}>
          <Pencil className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onDelete(card.id)}>
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

export function InfoCardEditor() {
  const [cards, setCards] = useState<InfoCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<InfoCard | null>(null);
  const [form, setForm] = useState({ section: 'sobrecarga', title: '', content: '', emoji: '📌' });
  const [saving, setSaving] = useState(false);
  const [filterSection, setFilterSection] = useState<string>('all');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const fetchCards = async () => {
    const { data, error } = await supabase
      .from('info_cards')
      .select('*')
      .order('section')
      .order('orden', { ascending: true });

    if (!error && data) setCards(data as InfoCard[]);
    setLoading(false);
  };

  useEffect(() => { fetchCards(); }, []);

  const openNew = () => {
    setEditingCard(null);
    setForm({ section: filterSection !== 'all' ? filterSection : 'sobrecarga', title: '', content: '', emoji: '📌' });
    setDialogOpen(true);
  };

  const openEdit = (card: InfoCard) => {
    setEditingCard(card);
    setForm({ section: card.section, title: card.title, content: card.content, emoji: card.emoji });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      toast.error('Título y contenido son requeridos');
      return;
    }
    setSaving(true);

    if (editingCard) {
      const { error } = await supabase
        .from('info_cards')
        .update({ section: form.section, title: form.title, content: form.content, emoji: form.emoji })
        .eq('id', editingCard.id);
      if (error) toast.error('Error al actualizar');
      else toast.success('Tarjeta actualizada');
    } else {
      const maxOrden = cards.filter(c => c.section === form.section).reduce((max, c) => Math.max(max, c.orden), -1);
      const { error } = await supabase
        .from('info_cards')
        .insert({ section: form.section, title: form.title, content: form.content, emoji: form.emoji, orden: maxOrden + 1 });
      if (error) toast.error('Error al crear');
      else toast.success('Tarjeta creada');
    }

    setSaving(false);
    setDialogOpen(false);
    fetchCards();
  };

  const togglePublish = async (card: InfoCard) => {
    await supabase.from('info_cards').update({ is_published: !card.is_published }).eq('id', card.id);
    fetchCards();
  };

  const deleteCard = async (id: string) => {
    if (!confirm('¿Eliminar esta tarjeta?')) return;
    await supabase.from('info_cards').delete().eq('id', id);
    toast.success('Tarjeta eliminada');
    fetchCards();
  };

  const filteredCards = filterSection === 'all' ? cards : cards.filter(c => c.section === filterSection);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = filteredCards.findIndex(c => c.id === active.id);
    const newIndex = filteredCards.findIndex(c => c.id === over.id);
    const reordered = arrayMove(filteredCards, oldIndex, newIndex);

    // Update local state
    const newCards = cards.map(c => {
      const idx = reordered.findIndex(r => r.id === c.id);
      return idx >= 0 ? { ...c, orden: idx } : c;
    });
    setCards(newCards);

    // Persist
    const updates = reordered.map((c, i) =>
      supabase.from('info_cards').update({ orden: i }).eq('id', c.id)
    );
    await Promise.all(updates);
  };

  if (loading) {
    return <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold">Contenido Info KIFIT</h2>
          <p className="text-sm text-muted-foreground">Edita las tarjetas informativas · Arrastra para reordenar</p>
        </div>
        <Button variant="gym" onClick={openNew}>
          <Plus className="w-4 h-4 mr-2" />
          Nueva tarjeta
        </Button>
      </div>

      {/* Section filter */}
      <div className="flex gap-2 flex-wrap">
        <Button variant={filterSection === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilterSection('all')}>
          Todas ({cards.length})
        </Button>
        {SECTIONS.map(s => {
          const count = cards.filter(c => c.section === s.value).length;
          return (
            <Button key={s.value} variant={filterSection === s.value ? 'default' : 'outline'} size="sm" onClick={() => setFilterSection(s.value)}>
              {s.icon} {s.label} ({count})
            </Button>
          );
        })}
      </div>

      {filteredCards.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p>No hay tarjetas en esta sección. ¡Crea la primera!</p>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={filteredCards.map(c => c.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-3">
              {filteredCards.map(card => (
                <SortableCardItem
                  key={card.id}
                  card={card}
                  onTogglePublish={togglePublish}
                  onEdit={openEdit}
                  onDelete={deleteCard}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCard ? 'Editar tarjeta' : 'Nueva tarjeta'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-1 block">Sección</label>
              <Select value={form.section} onValueChange={(v) => setForm(f => ({ ...f, section: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SECTIONS.map(s => (
                    <SelectItem key={s.value} value={s.value}>{s.icon} {s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Emoji</label>
              <Input value={form.emoji} onChange={(e) => setForm(f => ({ ...f, emoji: e.target.value }))} placeholder="📌" maxLength={4} className="w-20" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Título</label>
              <Input value={form.title} onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ej: Proteína" maxLength={100} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Contenido</label>
              <Textarea value={form.content} onChange={(e) => setForm(f => ({ ...f, content: e.target.value }))} placeholder="Escribe el contenido..." rows={5} maxLength={2000} />
              <p className="text-xs text-muted-foreground mt-1">Soporta **negrita** con Markdown</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button variant="gym" onClick={handleSave} disabled={saving}>
              {saving ? 'Guardando...' : editingCard ? 'Actualizar' : 'Crear'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
