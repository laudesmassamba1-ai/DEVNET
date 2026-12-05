-- ============================================================
-- 097 — Votes Reddit dans les communautés
--
-- Un membre exprime un seul vote par publication : +1 ou -1.
-- Le score n'est pas stocké dans posts : il est toujours dérivé des
-- votes, ce qui empêche les compteurs de dériver des lignes réelles.
-- Les clés d'identité sont immuables ; seul le sens du vote se modifie.
-- ============================================================

create table if not exists public.community_post_votes (
  community_id uuid not null references public.communities(id) on delete cascade,
  post_id      uuid not null references public.posts(id) on delete cascade,
  user_id      uuid not null references public.users(id) on delete cascade,
  vote         smallint not null check (vote in (-1, 1)),
  created_at   timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists community_post_votes_score_idx
  on public.community_post_votes (community_id, post_id, vote);

alter table public.community_post_votes enable row level security;

drop policy if exists community_post_votes_read on public.community_post_votes;
create policy community_post_votes_read
  on public.community_post_votes
  for select
  using (public.can_read_community(community_id));

drop policy if exists community_post_votes_insert on public.community_post_votes;
create policy community_post_votes_insert
  on public.community_post_votes
  for insert
  with check (
    user_id = auth.uid()
    and vote in (-1, 1)
    and exists (
      select 1
        from public.posts p
       where p.id = post_id
         and p.community_id = community_post_votes.community_id
    )
    and public.can_read_community(community_id)
  );

drop policy if exists community_post_votes_update on public.community_post_votes;
create policy community_post_votes_update
  on public.community_post_votes
  for update
  using (
    user_id = auth.uid()
    and public.can_read_community(community_id)
  )
  with check (
    user_id = auth.uid()
    and vote in (-1, 1)
    and exists (
      select 1
        from public.posts p
       where p.id = post_id
         and p.community_id = community_post_votes.community_id
    )
    and public.can_read_community(community_id)
  );

drop policy if exists community_post_votes_delete on public.community_post_votes;
create policy community_post_votes_delete
  on public.community_post_votes
  for delete
  using (user_id = auth.uid());

-- Aucun utilisateur ne peut réattribuer un vote ou le déplacer vers
-- une autre communauté/publication. Seule la valeur vote est éditable.
revoke all on public.community_post_votes from anon, authenticated;
grant select, insert, delete on public.community_post_votes to authenticated;
grant update (vote) on public.community_post_votes to authenticated;

comment on table public.community_post_votes is
  'Votes positifs/négatifs par personne sur les publications de communauté. Le score reste dérivé des lignes.';