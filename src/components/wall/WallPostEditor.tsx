import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Eye, EyeOff, MousePointerClick, TrendingUp, GripVertical } from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@/lib/utils';

interface WallPost {
  id: string;
  title: string;
  content: string;
  category: string;
  emoji: string;
  is_published: boolean;
  click_count: number;
  created_at: string;
  orden: number;
}

const CATEGORIES = [
  { value: 'wellness', label: 'Wellness', emoji: '🧘' },
  { value: 'dolores', label: 'Dolores / Lesiones', emoji: '🩹' },
  { value: 'actualizaciones', label: 'Actualizaciones', emoji: '📢' },
  { value: 'eventos', label: 'Eventos KIFIT', emoji: '🎯' },
  { value: 'general', label: 'General', emoji: '💡' },
];

const CATEGORY_COLORS: Record<string, string> = {
  wellness: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  dolores: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
  actualizaciones: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  eventos: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  general: 'bg-muted text-muted-foreground border-border',
};

function SortablePostItem({ post, onTogglePublish, onEdit, onDelete }: {
  post: WallPost;
  onTogglePublish: (post: WallPost) => void;
  onEdit: (post: WallPost) => void;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: post.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className={cn('glass-card p-4 flex items-start gap-4', isDragging && 'opacity-50 z-50')}>
      <button className="mt-1 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none" {...attributes} {...listeners}>
        <GripVertical className="w-5 h-5" />
      </button>
      <span className="text-2xl">{post.emoji}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold text-sm">{post.title}</h3>
          <Badge variant="outline" className={CATEGORY_COLORS[post.category] || CATEGORY_COLORS.general}>
            {CATEGORIES.find(c => c.value === post.category)?.label || post.category}
          </Badge>
          {!post.is_published && (
            <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">Borrador</Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{post.content}</p>
        <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><MousePointerClick className="w-3 h-3" />{post.click_count} clicks</span>
          <span>{new Date(post.created_at).toLocaleDateString('es-AR')}</span>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onTogglePublish(post)} title={post.is_published ? 'Ocultar' : 'Publicar'}>
          {post.is_published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEdit(post)}>
          <Pencil className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onDelete(post.id)}>
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

export function WallPostEditor() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<WallPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<WallPost | null>(null);
  const [form, setForm] = useState({ title: '', content: '', category: 'general', emoji: '📢' });
  const [saving, setSaving] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const fetchPosts = async () => {
    const { data, error } = await supabase
      .from('wall_posts')
      .select('*')
      .order('orden', { ascending: true });

    if (!error && data) setPosts(data as WallPost[]);
    setLoading(false);
  };

  useEffect(() => { fetchPosts(); }, []);

  const openNew = () => {
    setEditingPost(null);
    setForm({ title: '', content: '', category: 'general', emoji: '📢' });
    setDialogOpen(true);
  };

  const openEdit = (post: WallPost) => {
    setEditingPost(post);
    setForm({ title: post.title, content: post.content, category: post.category, emoji: post.emoji });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      toast.error('Título y contenido son requeridos');
      return;
    }
    setSaving(true);

    const cat = CATEGORIES.find(c => c.value === form.category);

    if (editingPost) {
      const { error } = await supabase
        .from('wall_posts')
        .update({ title: form.title, content: form.content, category: form.category, emoji: cat?.emoji || form.emoji })
        .eq('id', editingPost.id);
      if (error) toast.error('Error al actualizar');
      else toast.success('Post actualizado');
    } else {
      const maxOrden = posts.reduce((max, p) => Math.max(max, p.orden), -1);
      const { error } = await supabase
        .from('wall_posts')
        .insert({ title: form.title, content: form.content, category: form.category, emoji: cat?.emoji || form.emoji, author_id: user!.id, orden: maxOrden + 1 });
      if (error) toast.error('Error al crear');
      else toast.success('Post creado');
    }

    setSaving(false);
    setDialogOpen(false);
    fetchPosts();
  };

  const togglePublish = async (post: WallPost) => {
    await supabase.from('wall_posts').update({ is_published: !post.is_published }).eq('id', post.id);
    fetchPosts();
  };

  const deletePost = async (id: string) => {
    if (!confirm('¿Eliminar este post?')) return;
    await supabase.from('wall_posts').delete().eq('id', id);
    toast.success('Post eliminado');
    fetchPosts();
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = posts.findIndex(p => p.id === active.id);
    const newIndex = posts.findIndex(p => p.id === over.id);
    const reordered = arrayMove(posts, oldIndex, newIndex);
    setPosts(reordered);

    // Persist new order
    const updates = reordered.map((p, i) =>
      supabase.from('wall_posts').update({ orden: i }).eq('id', p.id)
    );
    await Promise.all(updates);
  };

  const totalClicks = posts.reduce((s, p) => s + p.click_count, 0);
  const topPost = posts.length ? posts.reduce((a, b) => a.click_count > b.click_count ? a : b) : null;

  if (loading) {
    return <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold">Muro Informativo</h2>
          <p className="text-sm text-muted-foreground">Gestiona el contenido que ven tus alumnos · Arrastra para reordenar</p>
        </div>
        <Button variant="gym" onClick={openNew}>
          <Plus className="w-4 h-4 mr-2" />
          Nuevo post
        </Button>
      </div>

      {posts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="stat-card">
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
              <MousePointerClick className="w-4 h-4" /> Total clicks
            </div>
            <p className="text-2xl font-bold">{totalClicks}</p>
          </div>
          <div className="stat-card">
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
              <TrendingUp className="w-4 h-4" /> Post más popular
            </div>
            <p className="text-sm font-semibold truncate">{topPost?.title || '-'}</p>
            <p className="text-xs text-muted-foreground">{topPost?.click_count || 0} clicks</p>
          </div>
          <div className="stat-card">
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
              📝 Posts publicados
            </div>
            <p className="text-2xl font-bold">{posts.filter(p => p.is_published).length} / {posts.length}</p>
          </div>
        </div>
      )}

      {posts.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p>No hay posts todavía. ¡Crea el primero!</p>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={posts.map(p => p.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-3">
              {posts.map(post => (
                <SortablePostItem
                  key={post.id}
                  post={post}
                  onTogglePublish={togglePublish}
                  onEdit={openEdit}
                  onDelete={deletePost}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPost ? 'Editar post' : 'Nuevo post'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-1 block">Categoría</label>
              <Select value={form.category} onValueChange={(v) => setForm(f => ({ ...f, category: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => (
                    <SelectItem key={c.value} value={c.value}>{c.emoji} {c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Título</label>
              <Input value={form.title} onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ej: Tips para prevenir lesiones" maxLength={100} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Contenido</label>
              <Textarea value={form.content} onChange={(e) => setForm(f => ({ ...f, content: e.target.value }))} placeholder="Escribe el contenido del post..." rows={5} maxLength={2000} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button variant="gym" onClick={handleSave} disabled={saving}>
              {saving ? 'Guardando...' : editingPost ? 'Actualizar' : 'Publicar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
