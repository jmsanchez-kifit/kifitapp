import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { ChevronDown, ChevronUp, MousePointerClick } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface WallPost {
  id: string;
  title: string;
  content: string;
  category: string;
  emoji: string;
  created_at: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  wellness: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  dolores: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
  actualizaciones: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  eventos: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  general: 'bg-muted text-muted-foreground border-border',
};

const CATEGORY_LABELS: Record<string, string> = {
  wellness: 'Wellness',
  dolores: 'Dolores / Lesiones',
  actualizaciones: 'Actualizaciones',
  eventos: 'Eventos KIFIT',
  general: 'General',
};

export function WallFeed() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<WallPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [clickedIds, setClickedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const fetchPosts = async () => {
      const { data } = await supabase
        .from('wall_posts')
        .select('id, title, content, category, emoji, created_at')
        .eq('is_published', true)
        .order('orden', { ascending: true });

      if (data) setPosts(data as WallPost[]);
      setLoading(false);
    };

    const fetchClicked = async () => {
      if (!user) return;
      const { data } = await supabase
        .from('wall_post_clicks')
        .select('post_id')
        .eq('user_id', user.id);
      if (data) setClickedIds(new Set(data.map(d => d.post_id)));
    };

    fetchPosts();
    fetchClicked();
  }, [user]);

  const handleToggle = async (postId: string) => {
    const isExpanding = expandedId !== postId;
    setExpandedId(isExpanding ? postId : null);

    // Track click only once per user per post
    if (isExpanding && user && !clickedIds.has(postId)) {
      setClickedIds(prev => new Set(prev).add(postId));
      await supabase.from('wall_post_clicks').insert({ post_id: postId, user_id: user.id });
      await supabase.rpc('increment_wall_post_clicks', { post_id: postId });
    }
  };

  if (loading) {
    return <div className="flex justify-center py-4"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" /></div>;
  }

  if (posts.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold flex items-center gap-2">
        📋 Novedades KIFIT
      </h2>
      {posts.map(post => (
        <div key={post.id} className="glass-card overflow-hidden">
          <button
            onClick={() => handleToggle(post.id)}
            className="w-full flex items-center justify-between p-4 text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xl shrink-0">{post.emoji}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold text-sm">{post.title}</h3>
                  <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', CATEGORY_COLORS[post.category] || CATEGORY_COLORS.general)}>
                    {CATEGORY_LABELS[post.category] || post.category}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {new Date(post.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                </p>
              </div>
            </div>
            {expandedId === post.id ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
          </button>
          {expandedId === post.id && (
            <div className="px-4 pb-4 pl-12">
              <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">{post.content}</p>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
