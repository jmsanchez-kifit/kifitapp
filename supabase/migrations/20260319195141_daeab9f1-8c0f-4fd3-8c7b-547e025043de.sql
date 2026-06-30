
-- Table for wall/news posts
CREATE TABLE public.wall_posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  author_id UUID NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  emoji TEXT DEFAULT '📢',
  is_published BOOLEAN NOT NULL DEFAULT true,
  click_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.wall_posts ENABLE ROW LEVEL SECURITY;

-- Everyone authenticated can read published posts
CREATE POLICY "Anyone can view published posts"
ON public.wall_posts FOR SELECT TO authenticated
USING (is_published = true OR has_role(auth.uid(), 'admin'::app_role));

-- Admins can manage all posts
CREATE POLICY "Admins can manage posts"
ON public.wall_posts FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Timestamp trigger
CREATE TRIGGER update_wall_posts_updated_at
BEFORE UPDATE ON public.wall_posts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Table for click tracking
CREATE TABLE public.wall_post_clicks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id UUID NOT NULL REFERENCES public.wall_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  clicked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.wall_post_clicks ENABLE ROW LEVEL SECURITY;

-- Users can insert their own clicks
CREATE POLICY "Users can register clicks"
ON public.wall_post_clicks FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Admins can view all clicks
CREATE POLICY "Admins can view clicks"
ON public.wall_post_clicks FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Users can view own clicks
CREATE POLICY "Users can view own clicks"
ON public.wall_post_clicks FOR SELECT TO authenticated
USING (auth.uid() = user_id);

-- Function to increment click count
CREATE OR REPLACE FUNCTION public.increment_wall_post_clicks(post_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.wall_posts SET click_count = click_count + 1 WHERE id = post_id;
END;
$$;
