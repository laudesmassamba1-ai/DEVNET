-- 091 — « Pas intéressé » sur une publication
--
-- Le fil doit pouvoir retirer une publication sans bloquer son auteur et
-- sans la supprimer. Ce sont deux gestes différents : bloquer coupe toute
-- la relation, masquer un post ne dit rien de la personne.
--
-- La ligne est par lecteur et par publication. L'insertion est idempotente
-- pour qu'un double appui ne transforme pas le geste en erreur.

create table if not exists public.feed_hidden_posts (
  user_id    uuid not null references auth.users(id) on delete cascade,
  post_id    uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index if not exists feed_hidden_posts_user_idx
  on public.feed_hidden_posts (user_id, created_at desc);

alter table public.feed_hidden_posts enable row level security;

drop policy if exists "feed_hidden_posts_read" on public.feed_hidden_posts;
create policy "feed_hidden_posts_read" on public.feed_hidden_posts
  for select using (auth.uid() = user_id);

drop policy if exists "feed_hidden_posts_insert" on public.feed_hidden_posts;
create policy "feed_hidden_posts_insert" on public.feed_hidden_posts
  for insert with check (auth.uid() = user_id);

drop policy if exists "feed_hidden_posts_delete" on public.feed_hidden_posts;
create policy "feed_hidden_posts_delete" on public.feed_hidden_posts
  for delete using (auth.uid() = user_id);

comment on table public.feed_hidden_posts is
  'Publications retirées du fil par leur lecteur, sans blocage d''auteur.';
