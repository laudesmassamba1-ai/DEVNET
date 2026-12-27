-- ============================================================
--  DEVNET — migration 126 : profil, listes, recherche, classements
-- ============================================================
alter table public.users add column if not exists banner_url text not null default '';
alter table public.users drop constraint if exists users_banner_url_check;
alter table public.users add constraint users_banner_url_check
  check (banner_url = '' or (banner_url ~ '^(/api/media/|https://)' and char_length(banner_url) <= 600));
-- Ce que le membre cherche : affiché sur son profil et dans les offres.
alter table public.users add column if not exists open_to text[] not null default '{}';
alter table public.users drop constraint if exists users_open_to_check;
alter table public.users add constraint users_open_to_check
  check (open_to <@ array['stage','alternance','emploi','freelance','coequipiers','mentorat']);
alter table public.users add column if not exists welcomed_at timestamptz;
-- Les membres déjà là connaissent la maison : l'accueil est pour les suivants.
update public.users set welcomed_at = now() where welcomed_at is null;
grant select (banner_url, open_to, welcomed_at) on public.users to anon, authenticated;
grant update (banner_url, open_to, welcomed_at) on public.users to authenticated;

create or replace function public.enforce_banner_owner()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_path text;
begin
  if new.banner_url = '' then return new; end if;
  v_path := public.media_path_of(new.banner_url);
  if new.banner_url like '/api/media/%' and (v_path is null or not exists (
    select 1 from public.media_files m where m.path = v_path and m.owner_id = new.id)) then
    raise exception 'image non possédée par le membre' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_banner_owner() from public, anon, authenticated;
drop trigger if exists enforce_banner_owner on public.users;
create trigger enforce_banner_owner before insert or update of banner_url on public.users
  for each row execute function public.enforce_banner_owner();

-- ── Listes de membres ──
create table if not exists public.user_lists (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.users(id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 40),
  description text not null default '' check (char_length(description) <= 160),
  is_public   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists user_lists_owner_idx on public.user_lists (owner_id, created_at desc);
create table if not exists public.user_list_members (
  list_id  uuid not null references public.user_lists(id) on delete cascade,
  user_id  uuid not null references public.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
alter table public.user_lists enable row level security;
alter table public.user_list_members enable row level security;
drop policy if exists user_lists_read on public.user_lists;
create policy user_lists_read on public.user_lists for select to authenticated using (is_public or owner_id = (select auth.uid()));
drop policy if exists user_lists_insert on public.user_lists;
create policy user_lists_insert on public.user_lists for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists user_lists_update on public.user_lists;
create policy user_lists_update on public.user_lists for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists user_lists_delete on public.user_lists;
create policy user_lists_delete on public.user_lists for delete to authenticated using (owner_id = (select auth.uid()));
drop policy if exists user_list_members_read on public.user_list_members;
create policy user_list_members_read on public.user_list_members for select to authenticated
  using (exists (select 1 from public.user_lists l where l.id = list_id));
drop policy if exists user_list_members_insert on public.user_list_members;
create policy user_list_members_insert on public.user_list_members for insert to authenticated
  with check (exists (select 1 from public.user_lists l where l.id = list_id and l.owner_id = (select auth.uid()))
    and not exists (select 1 from public.user_blocks b where b.blocker_id = user_id and b.blocked_id = (select auth.uid())));
drop policy if exists user_list_members_delete on public.user_list_members;
create policy user_list_members_delete on public.user_list_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.user_lists l where l.id = list_id and l.owner_id = (select auth.uid())));

-- ── Recherches gardées ──
create table if not exists public.saved_searches (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.users(id) on delete cascade,
  query      text not null check (char_length(trim(query)) between 1 and 100),
  scope      text not null default 'tout' check (char_length(scope) <= 20),
  created_at timestamptz not null default now(),
  unique (user_id, query, scope)
);
alter table public.saved_searches enable row level security;
drop policy if exists saved_searches_own on public.saved_searches;
create policy saved_searches_own on public.saved_searches for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── Classements ──
-- Mêmes points que `lib/gamification.ts` (XP) : publication 10, avec du
-- code 20, message de groupe 5, avec du code 10, j'aime reçu 2. Le bonus
-- de présence reste personnel, il n'entre pas dans une comparaison.
create or replace function public.leaderboard(p_days integer default 7, p_lang text default null, p_city text default null, p_circle boolean default false)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  since as (select case when coalesce(p_days, 0) <= 0 then '-infinity'::timestamptz
                        else now() - make_interval(days => least(p_days, 366)) end as at),
  people as (
    select u.* from public.users u, me
     where me.id is not null
       and (not u.is_private or u.id = me.id)
       and (p_lang is null or exists (select 1 from unnest(u.langages) l where lower(l) = lower(p_lang)))
       and (p_city is null or lower(trim(u.ville)) = lower(trim(p_city)))
       and (not p_circle or u.id = me.id or exists (select 1 from public.follows f where f.follower_id = me.id and f.followee_id = u.id))
       and not exists (select 1 from public.user_blocks b where (b.blocker_id = me.id and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = me.id))
  ),
  points as (
    select author_id as id, sum(case when has_code then 20 else 10 end) as n from public.posts, since
     where created_at >= since.at and visibility = 'public' group by 1
    union all
    select author_id, sum(case when is_code then 10 else 5 end) from public.group_messages, since
     where created_at >= since.at group by 1
    union all
    select p.author_id, count(*) * 2 from public.post_likes l join public.posts p on p.id = l.post_id, since
     where l.created_at >= since.at and l.user_id <> p.author_id and coalesce(l.vote, 1) = 1 group by 1
  ),
  totals as (
    select p.id, sum(x.n)::int as points from people p join points x on x.id = p.id group by p.id having sum(x.n) > 0
  ),
  ranked as (select id, points, rank() over (order by points desc)::int as rank from totals)
  select jsonb_build_object(
    'total', (select count(*) from ranked),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'rank', r.rank, 'points', r.points, 'me', r.id = (select id from me),
        'user', jsonb_build_object('id', p.id, 'prenom', p.prenom, 'pseudo', p.pseudo, 'avatar_color', p.avatar_color,
          'avatar_url', p.avatar_url, 'verified', p.verified, 'is_admin', p.is_admin, 'ville', p.ville, 'langages', p.langages)
      ) order by r.rank, p.pseudo)
      from ranked r join people p on p.id = r.id where r.rank <= 50 or r.id = (select id from me)), '[]'::jsonb)
  );
$$;
revoke all on function public.leaderboard(integer, text, text, boolean) from public, anon;
grant execute on function public.leaderboard(integer, text, text, boolean) to authenticated;

-- ── Récapitulatif de la semaine ──
create or replace function public.week_recap()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id), w as (select now() - interval '7 days' as at)
  select jsonb_build_object(
    'posts', (select count(*) from public.posts, me, w where author_id = me.id and created_at >= w.at),
    'likes', (select count(*) from public.post_likes l join public.posts p on p.id = l.post_id, me, w
               where p.author_id = me.id and l.user_id <> me.id and coalesce(l.vote, 1) = 1 and l.created_at >= w.at),
    'comments', (select count(*) from public.comments c join public.posts p on p.id = c.post_id, me, w
                  where p.author_id = me.id and c.author_id <> me.id and c.created_at >= w.at),
    'followers', (select count(*) from public.follows, me, w where followee_id = me.id and created_at >= w.at),
    'commits', (select count(*) from public.git_commits, me, w where author_id = me.id and created_at >= w.at),
    'best', (select jsonb_build_object('id', p.id, 'text', left(coalesce(nullif(p.title, ''), p.text), 120), 'likes', p.likes)
               from public.posts p, me, w where p.author_id = me.id and p.created_at >= w.at and p.likes > 0
              order by p.likes desc, p.created_at desc limit 1)
  ) from me where me.id is not null;
$$;
revoke all on function public.week_recap() from public, anon;
grant execute on function public.week_recap() to authenticated;
