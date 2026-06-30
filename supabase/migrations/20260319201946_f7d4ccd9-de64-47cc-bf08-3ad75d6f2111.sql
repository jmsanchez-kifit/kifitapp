
ALTER TABLE public.wall_posts ADD COLUMN orden INTEGER NOT NULL DEFAULT 0;

-- Set initial order based on created_at
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at DESC) - 1 as rn
  FROM public.wall_posts
)
UPDATE public.wall_posts SET orden = ordered.rn FROM ordered WHERE wall_posts.id = ordered.id;
