-- ============================================================
-- 095 — Publications épinglées dans les communautés
--
-- Une communauté peut conserver des annonces, règles importantes ou
-- ressources en haut de son fil. Seuls owner/moderator peuvent épingler
-- ou retirer une épingle ; la lecture garde exactement la visibilité de
-- la communauté et le post doit appartenir à celle-ci.
-- ============================================================

create table if not exists public.community_pinned_posts (
  community_id uuid not null references public.communities(id) on delete cascade,
  post_id      uuid not null references public.posts(id) on delete cascade,
  pinned_by    uuid not null references public.users(id) on delete restrict,
  created_at   timestamptz not null default now(),
  primary key (community_id, post_id)
);

create index if not exists community_pinned_posts_order_idx
  on public.community_pinned_posts (community_id, created_at desc);

alter table public.community_pinned_posts enable row level security;

drop policy if exists community_pinned_posts_read on public.community_pinned_posts;
create policy community_pinned_posts_read
  on public.community_pinned_posts
  for select
  using (public.can_read_community(community_id));

drop policy if exists community_pinned_posts_insert on public.community_pinned_posts;
create policy community_pinned_posts_insert
  on public.community_pinned_posts
  for insert
  with check (
    public.community_role(community_id) in ('owner', 'moderator')
    and pinned_by = auth.uid()
    and exists (
      select 1
        from public.posts p
       where p.id = post_id
         and p.community_id = community_id
    )
  );

drop policy if exists community_pinned_posts_delete on public.community_pinned_posts;
create policy community_pinned_posts_delete
  on public.community_pinned_posts
  for delete
  using (public.community_role(community_id) in ('owner', 'moderator'));

revoke all on public.community_pinned_posts from anon, authenticated;
grant select, insert, delete on public.community_pinned_posts to authenticated;

comment on table public.community_pinned_posts is
  'Épingles de communauté : visibles selon la visibilité du fil, modifiables uniquement par owner/moderator.';
