-- 148 — Des communautés complètes : règles, étiquettes, file de modération, exclusions,
-- demandes, guides, votes sur les commentaires, réponse retenue et classements.
-- Deux accès sont corrigés : une communauté privée ne se rejoint plus sans invitation,
-- et ses publications ne se lisent plus de l'extérieur.

-- ── Colonnes ──
alter table public.communities
  add column if not exists photo_url text not null default '',
  add column if not exists banner_url text not null default '',
  add column if not exists topic text not null default '',
  add column if not exists welcome text not null default '',
  add column if not exists approval text not null default 'libre',
  add column if not exists flair_required boolean not null default false;
alter table public.communities drop constraint if exists communities_look_check;
alter table public.communities add constraint communities_look_check check (
  approval in ('libre', 'nouveaux', 'tous') and char_length(topic) <= 40 and char_length(welcome) <= 500
  and char_length(photo_url) <= 600 and char_length(banner_url) <= 600
  and photo_url ~ '^(|/api/media/[^[:space:]]+|https://[^[:space:]]+)$' and banner_url ~ '^(|/api/media/[^[:space:]]+|https://[^[:space:]]+)$');

create table if not exists public.community_rules (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 2 and 100),
  body         text not null default '' check (char_length(body) <= 500),
  position     integer not null default 0
);
create index if not exists community_rules_idx on public.community_rules (community_id, position);

create table if not exists public.community_flairs (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  kind         text not null check (kind in ('post', 'member')),
  name         text not null check (char_length(btrim(name)) between 1 and 32),
  tone         smallint not null default 0 check (tone between 0 and 6),
  staff_only   boolean not null default false,
  position     integer not null default 0
);
create index if not exists community_flairs_idx on public.community_flairs (community_id, kind, position);

alter table public.community_members
  add column if not exists flair_id uuid references public.community_flairs(id) on delete set null,
  add column if not exists notify boolean not null default false,
  add column if not exists seen_at timestamptz not null default now();

alter table public.posts
  add column if not exists flair_id uuid references public.community_flairs(id) on delete set null,
  add column if not exists state text not null default '',
  add column if not exists state_note text not null default '',
  add column if not exists locked boolean not null default false,
  add column if not exists answer_id uuid references public.comments(id) on delete set null;
alter table public.posts drop constraint if exists posts_state_check;
alter table public.posts add constraint posts_state_check check (state in ('', 'attente', 'retire') and char_length(state_note) <= 300);
create index if not exists posts_community_state_idx on public.posts (community_id, created_at desc) where community_id is not null and state <> '';

alter table public.comments
  add column if not exists score integer not null default 0,
  add column if not exists state text not null default '',
  add column if not exists state_note text not null default '',
  add column if not exists pinned boolean not null default false,
  add column if not exists edited_at timestamptz;
alter table public.comments drop constraint if exists comments_state_check;
alter table public.comments add constraint comments_state_check check (state in ('', 'retire') and char_length(state_note) <= 300);

create table if not exists public.comment_votes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  vote       smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_votes_user_idx on public.comment_votes (user_id);

create table if not exists public.community_bans (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.users(id) on delete cascade,
  by_id        uuid references public.users(id) on delete set null,
  reason       text not null default '' check (char_length(reason) <= 300),
  until        timestamptz,
  created_at   timestamptz not null default now(),
  primary key (community_id, user_id)
);
create table if not exists public.community_requests (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.users(id) on delete cascade,
  note         text not null default '' check (char_length(note) <= 300),
  created_at   timestamptz not null default now(),
  primary key (community_id, user_id)
);
create table if not exists public.community_invites (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.users(id) on delete cascade,
  by_id        uuid references public.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (community_id, user_id)
);
create table if not exists public.community_reports (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  post_id      uuid references public.posts(id) on delete cascade,
  comment_id   uuid references public.comments(id) on delete cascade,
  reporter_id  uuid references public.users(id) on delete set null,
  rule         text not null check (char_length(btrim(rule)) between 1 and 100),
  note         text not null default '' check (char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  handled_at   timestamptz,
  handled_by   uuid references public.users(id) on delete set null,
  check (num_nonnulls(post_id, comment_id) = 1)
);
create index if not exists community_reports_open_idx on public.community_reports (community_id, created_at) where handled_at is null;
create unique index if not exists community_reports_post_once on public.community_reports (post_id, reporter_id) where handled_at is null and post_id is not null;
create unique index if not exists community_reports_comment_once on public.community_reports (comment_id, reporter_id) where handled_at is null and comment_id is not null;

create table if not exists public.community_pages (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 2 and 80),
  body         text not null default '' check (char_length(body) <= 20000),
  position     integer not null default 0,
  updated_by   uuid references public.users(id) on delete set null,
  updated_at   timestamptz not null default now()
);
create index if not exists community_pages_idx on public.community_pages (community_id, position);

create table if not exists public.community_log (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  actor_id     uuid references public.users(id) on delete set null,
  target_id    uuid references public.users(id) on delete set null,
  action       text not null check (char_length(action) between 1 and 40),
  detail       text not null default '' check (char_length(detail) <= 300),
  created_at   timestamptz not null default now()
);
create index if not exists community_log_idx on public.community_log (community_id, created_at desc);

-- Le règlement écrit d'un bloc devient une liste, une ligne par règle.
insert into public.community_rules (community_id, title, body, position)
  select c.id, left(l.line, 100), substr(l.line, 101, 500), l.n
    from public.communities c,
         lateral (select btrim(regexp_replace(one, '^\s*(?:[-*•]|\d+[.)])\s*', '')) as line, n
                    from regexp_split_to_table(coalesce(c.rules, ''), '\n') with ordinality as t(one, n)) l
   where char_length(l.line) >= 2 and l.n <= 15 and not exists (select 1 from public.community_rules r where r.community_id = c.id);

-- ── Qui voit quoi ──
create or replace function public.community_staff(c uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.community_members where community_id = c and user_id = auth.uid() and role in ('owner', 'moderator'));
$$;
create or replace function public.readable_communities()
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.communities c where c.visibility in ('public', 'restricted') or c.created_by = auth.uid()
  union select m.community_id from public.community_members m where m.user_id = auth.uid();
$$;
create or replace function public.joined_communities()
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select community_id from public.community_members where user_id = auth.uid();
$$;
create or replace function public.staffed_communities()
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select community_id from public.community_members where user_id = auth.uid() and role in ('owner', 'moderator');
$$;
create or replace function public.community_banned(c uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.community_bans where community_id = c and user_id = auth.uid() and (until is null or until > now()));
$$;
create or replace function public.can_post_community(c uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not public.community_banned(c) and exists (
    select 1 from public.communities where id = c
      and (visibility = 'public' or exists (select 1 from public.community_members where community_id = c and user_id = auth.uid())));
$$;
/** Entrer soi-même : la porte est ouverte, ou une invitation attend, et personne ne m'a exclu. */
create or replace function public.can_join_community(c uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not public.community_banned(c) and exists (
    select 1 from public.communities co where co.id = c
      and (co.visibility <> 'private' or exists (select 1 from public.community_invites i where i.community_id = c and i.user_id = auth.uid())));
$$;
create or replace function public.post_is_public(p posts)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p.visibility = 'public' and p.state = ''
     and not exists (select 1 from public.users u where u.id = p.author_id and u.is_private)
     and (p.community_id is null or exists (select 1 from public.communities c where c.id = p.community_id and c.visibility = 'public'));
$$;

drop policy if exists posts_community_read on public.posts;
create policy posts_community_read on public.posts as restrictive for select using (
  community_id is null
  or (community_id in (select public.readable_communities())
      and (state = '' or author_id = (select auth.uid()) or community_id in (select public.staffed_communities()))));

-- Publier dans une communauté, c'est écrire à ses membres, même avec un profil privé.
drop policy if exists posts_community_members on public.posts;
create policy posts_community_members on public.posts for select using (visibility = 'public' and community_id in (select public.joined_communities()));

drop policy if exists comments_state_read on public.comments;
create policy comments_state_read on public.comments as restrictive for select using (
  state = '' or author_id = (select auth.uid())
  or exists (select 1 from public.posts p where p.id = post_id and p.community_id in (select public.staffed_communities())));
drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments for update using (author_id = (select auth.uid()) and state = '') with check (author_id = (select auth.uid()));

drop policy if exists community_members_insert on public.community_members;
create policy community_members_insert on public.community_members for insert with check (
  user_id = (select auth.uid()) and (
    (role = 'member' and public.can_join_community(community_id))
    or (role = 'owner' and public.is_community_creator(community_id))));
drop policy if exists community_members_update on public.community_members;
create policy community_members_update on public.community_members for update
  using (user_id = (select auth.uid()) or public.community_staff(community_id)) with check (user_id = (select auth.uid()) or public.community_staff(community_id));

-- La publication épinglée est bien de cette communauté : la condition comparait la colonne à elle-même.
drop policy if exists community_pinned_posts_insert on public.community_pinned_posts;
create policy community_pinned_posts_insert on public.community_pinned_posts for insert with check (
  public.community_staff(community_id) and pinned_by = (select auth.uid())
  and (select p.community_id from public.posts p where p.id = post_id and p.state = '') = community_id);

alter table public.community_rules enable row level security;
alter table public.community_flairs enable row level security;
alter table public.community_bans enable row level security;
alter table public.community_requests enable row level security;
alter table public.community_invites enable row level security;
alter table public.community_reports enable row level security;
alter table public.community_pages enable row level security;
alter table public.community_log enable row level security;
alter table public.comment_votes enable row level security;
do $$
declare t text;
begin
  foreach t in array array['community_rules', 'community_flairs', 'community_pages'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (public.can_read_community(community_id))', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_write on public.%1$s for insert with check (public.community_staff(community_id))', t);
    execute format('drop policy if exists %1$s_change on public.%1$s', t);
    execute format('create policy %1$s_change on public.%1$s for update using (public.community_staff(community_id)) with check (public.community_staff(community_id))', t);
    execute format('drop policy if exists %1$s_drop on public.%1$s', t);
    execute format('create policy %1$s_drop on public.%1$s for delete using (public.community_staff(community_id))', t);
    execute format('grant select, insert, update, delete on public.%s to authenticated', t);
  end loop;
  foreach t in array array['community_bans', 'community_reports', 'community_log'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (public.community_staff(community_id))', t);
    execute format('grant select on public.%s to authenticated', t);
  end loop;
  foreach t in array array['community_requests', 'community_invites'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (user_id = (select auth.uid()) or public.community_staff(community_id))', t);
    execute format('drop policy if exists %1$s_drop on public.%1$s', t);
    execute format('create policy %1$s_drop on public.%1$s for delete using (user_id = (select auth.uid()) or public.community_staff(community_id))', t);
    execute format('grant select, delete on public.%s to authenticated', t);
  end loop;
end $$;
drop policy if exists comment_votes_read on public.comment_votes;
create policy comment_votes_read on public.comment_votes for select using (user_id = (select auth.uid()));
drop policy if exists comment_votes_write on public.comment_votes;
create policy comment_votes_write on public.comment_votes for insert with check (user_id = (select auth.uid()) and exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists comment_votes_change on public.comment_votes;
create policy comment_votes_change on public.comment_votes for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists comment_votes_drop on public.comment_votes;
create policy comment_votes_drop on public.comment_votes for delete using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.comment_votes to authenticated;

-- ── Gardes ──
create or replace function public.note_community(c uuid, p_action text, p_target uuid default null, p_detail text default '')
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.community_log (community_id, actor_id, target_id, action, detail)
    select c, auth.uid(), p_target, p_action, left(coalesce(p_detail, ''), 300) where exists (select 1 from public.communities where id = c);
$$;

/** L'état d'une nouvelle publication, selon ce que l'équipe demande à relire. */
create or replace function public.community_post_state(c uuid, p_author uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when exists (select 1 from public.community_members where community_id = c and user_id = p_author and role in ('owner', 'moderator')) then ''
    when co.approval = 'tous' then 'attente'
    when co.approval = 'nouveaux' and (select count(*) from (select 1 from public.posts where community_id = c and author_id = p_author and state = '' limit 3) seen) < 3 then 'attente'
    else '' end from public.communities co where co.id = c;
$$;

create or replace function public.keep_community_post()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_flair public.community_flairs;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.state := ''; new.state_note := ''; new.locked := false; new.answer_id := null;
    if new.community_id is not null then new.state := coalesce(public.community_post_state(new.community_id, new.author_id), ''); end if;
  else
    new.state := old.state; new.state_note := old.state_note; new.locked := old.locked; new.answer_id := old.answer_id;
    if new.flair_id is not distinct from old.flair_id then return new; end if;
  end if;
  if tg_op = 'INSERT' and new.reposted_post_id is not null and exists (
       select 1 from public.posts p join public.communities c on c.id = p.community_id where p.id = new.reposted_post_id and c.visibility = 'private') then
    raise exception 'une publication privée ne se republie pas' using errcode = 'P0001';
  end if;
  if new.community_id is null then new.flair_id := null; return new; end if;
  if new.flair_id is not null then
    select * into v_flair from public.community_flairs where id = new.flair_id and community_id = new.community_id and kind = 'post';
    if v_flair.id is null then new.flair_id := null;
    elsif v_flair.staff_only and not public.community_staff(new.community_id) then raise exception 'cette étiquette est réservée à l''équipe' using errcode = 'P0001'; end if;
  end if;
  if new.flair_id is null and not public.community_staff(new.community_id)
     and (select flair_required from public.communities where id = new.community_id)
     and exists (select 1 from public.community_flairs where community_id = new.community_id and kind = 'post' and not staff_only) then
    raise exception 'choisis une étiquette' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists keep_community_post on public.posts;
create trigger keep_community_post before insert or update on public.posts for each row execute function public.keep_community_post();

/** Une publication attendue : l'équipe est prévenue. Publiée : ceux qui l'ont demandé le sont. */
create or replace function public.after_community_post()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.communities; v_title text := coalesce(nullif(btrim(new.title), ''), left(btrim(new.text), 80));
begin
  if new.community_id is null then return null; end if;
  if tg_op = 'UPDATE' and not (old.state = 'attente' and new.state = '') then return null; end if;
  select * into v from public.communities where id = new.community_id;
  if new.state = 'attente' then
    perform public.notify_member(m.user_id, new.author_id, 'demande', 'attend ta relecture dans ' || v.name, '/communities/' || v.slug || '?panneau=file')
      from public.community_members m where m.community_id = v.id and m.role in ('owner', 'moderator') limit 20;
  elsif new.state = '' then
    perform public.notify_member(m.user_id, new.author_id, 'reponse', 'a publié dans ' || v.name || ' : ' || v_title, '/post/' || new.id)
      from public.community_members m where m.community_id = v.id and m.notify and m.user_id <> new.author_id
       and not exists (select 1 from public.user_blocks b where (b.blocker_id = m.user_id and b.blocked_id = new.author_id) or (b.blocker_id = new.author_id and b.blocked_id = m.user_id))
       and not exists (select 1 from public.user_mutes b where b.muter_id = m.user_id and b.muted_id = new.author_id) limit 500;
  end if;
  return null;
end;
$$;
drop trigger if exists after_community_post on public.posts;
create trigger after_community_post after insert or update of state on public.posts for each row execute function public.after_community_post();

/** Peut-on commenter ici ? Rend la raison du refus, ou rien. */
create or replace function public.comment_refusal(p_post uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p.community_id is null then null
    when public.community_banned(p.community_id) then 'tu es exclu de cette communauté'
    when public.community_staff(p.community_id) then null
    when p.locked then 'les commentaires sont fermés'
    when p.state <> '' and p.author_id <> auth.uid() then 'cette publication n''est plus ouverte' end
  from public.posts p where p.id = p_post;
$$;
create or replace function public.keep_comment()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_no text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.score := 0; new.state := ''; new.state_note := ''; new.pinned := false; new.edited_at := null;
    v_no := public.comment_refusal(new.post_id);
    if v_no is not null then raise exception '%', v_no using errcode = 'P0001'; end if;
    return new;
  end if;
  new.id := old.id; new.post_id := old.post_id; new.author_id := old.author_id; new.parent_id := old.parent_id; new.created_at := old.created_at;
  new.score := old.score; new.state := old.state; new.state_note := old.state_note; new.pinned := old.pinned;
  new.edited_at := case when new.text is distinct from old.text then now() else old.edited_at end;
  return new;
end;
$$;
drop trigger if exists keep_comment on public.comments;
create trigger keep_comment before insert or update on public.comments for each row execute function public.keep_comment();

create or replace function public.sync_comment_score()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.comments set score = score + (case when tg_op = 'DELETE' then 0 else new.vote end) - (case when tg_op = 'INSERT' then 0 else old.vote end)
   where id = coalesce(new.comment_id, old.comment_id);
  return null;
end;
$$;
drop trigger if exists sync_comment_score on public.comment_votes;
create trigger sync_comment_score after insert or update of vote or delete on public.comment_votes for each row execute function public.sync_comment_score();

create or replace function public.keep_community_member()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_flair public.community_flairs; v_mine text;
begin
  if current_user not in ('authenticated', 'anon') then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    new.joined_at := now(); new.seen_at := now(); new.flair_id := null; new.notify := false;
    if new.role = 'owner' and exists (select 1 from public.community_members where community_id = new.community_id and role = 'owner') then new.role := 'member'; end if;
    return new;
  end if;
  v_mine := public.community_role(old.community_id);
  if tg_op = 'DELETE' then
    if old.user_id = auth.uid() then
      if old.role = 'owner' then raise exception 'donne d''abord la communauté à quelqu''un' using errcode = 'P0001'; end if;
    elsif old.role = 'owner' or (old.role = 'moderator' and v_mine <> 'owner') then
      raise exception 'réservé au créateur' using errcode = '42501';
    end if;
    return old;
  end if;
  new.community_id := old.community_id; new.user_id := old.user_id; new.joined_at := old.joined_at;
  if new.user_id <> auth.uid() then new.notify := old.notify; new.seen_at := old.seen_at; end if;
  if new.role is distinct from old.role and (v_mine is distinct from 'owner' or old.role = 'owner' or new.role not in ('moderator', 'member')) then
    raise exception 'réservé au créateur' using errcode = '42501';
  end if;
  if new.flair_id is not null and new.flair_id is distinct from old.flair_id then
    select * into v_flair from public.community_flairs where id = new.flair_id and community_id = new.community_id and kind = 'member';
    if v_flair.id is null then new.flair_id := null;
    elsif v_flair.staff_only and v_mine not in ('owner', 'moderator') then raise exception 'cette étiquette est réservée à l''équipe' using errcode = 'P0001'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists keep_community_member on public.community_members;
create trigger keep_community_member before insert or update or delete on public.community_members for each row execute function public.keep_community_member();

create or replace function public.after_community_member()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    delete from public.community_invites where community_id = new.community_id and user_id = new.user_id;
    delete from public.community_requests where community_id = new.community_id and user_id = new.user_id;
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role and auth.uid() is not null then perform public.note_community(new.community_id, 'role', new.user_id, new.role); end if;
  elsif auth.uid() is not null and old.user_id <> auth.uid() and not exists (select 1 from public.community_bans where community_id = old.community_id and user_id = old.user_id) then
    perform public.note_community(old.community_id, 'sorti', old.user_id);
  end if;
  return null;
end;
$$;
drop trigger if exists after_community_member on public.community_members;
create trigger after_community_member after insert or update of role or delete on public.community_members for each row execute function public.after_community_member();

create or replace function public.keep_community()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return new; end if;
  if (tg_op = 'INSERT' or new.photo_url is distinct from old.photo_url) and not public.owns_image(new.photo_url) then new.photo_url := ''; end if;
  if (tg_op = 'INSERT' or new.banner_url is distinct from old.banner_url) and not public.owns_image(new.banner_url) then new.banner_url := ''; end if;
  if tg_op = 'UPDATE' then
    if (new.name, new.description, new.visibility, new.approval, new.flair_required, new.welcome, new.topic, new.photo_url, new.banner_url)
       is distinct from (old.name, old.description, old.visibility, old.approval, old.flair_required, old.welcome, old.topic, old.photo_url, old.banner_url) then
      perform public.note_community(new.id, 'reglages');
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists keep_community on public.communities;
create trigger keep_community before insert or update on public.communities for each row execute function public.keep_community();

/** Le compte du créateur a disparu : la communauté passe au plus ancien modérateur, sinon au plus ancien membre. */
create or replace function public.pass_community_on()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select m.user_id into new.created_by from public.community_members m
   where m.community_id = new.id and m.user_id <> old.created_by order by (m.role = 'moderator') desc, m.joined_at asc limit 1;
  if new.created_by is not null then update public.community_members set role = 'owner' where community_id = new.id and user_id = new.created_by; end if;
  return new;
end;
$$;
drop trigger if exists pass_community_on on public.communities;
create trigger pass_community_on before update of created_by on public.communities for each row when (old.created_by is not null and new.created_by is null) execute function public.pass_community_on();

/** Fermer une communauté rend ses publications à leurs auteurs, sans rendre public ce qui ne l'était pas. */
create or replace function public.close_community()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.posts set visibility = 'prive' where community_id = old.id and (old.visibility = 'private' or state <> '');
  return old;
end;
$$;
drop trigger if exists close_community on public.communities;
create trigger close_community before delete on public.communities for each row execute function public.close_community();

/** Bornes et journal des règles, étiquettes et guides. */
create or replace function public.keep_community_part()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v jsonb := to_jsonb(coalesce(new, old)); v_id uuid := (v ->> 'community_id')::uuid; v_max integer; v_n integer;
  v_name text := coalesce(v ->> 'title', v ->> 'name');
  v_word text := case tg_table_name when 'community_rules' then 'regle' when 'community_flairs' then 'etiquette' else 'guide' end;
begin
  if tg_op = 'INSERT' then
    v_max := case tg_table_name when 'community_rules' then 15 when 'community_flairs' then 40 else 30 end;
    execute format('select count(*) from public.%I where community_id = $1', tg_table_name) into v_n using v_id;
    if v_n >= v_max then raise exception '% au plus', v_max using errcode = 'P0001'; end if;
  end if;
  if tg_op = 'UPDATE' and (to_jsonb(new) ->> 'community_id') is distinct from (to_jsonb(old) ->> 'community_id') then raise exception 'déplacement impossible' using errcode = 'P0001'; end if;
  if tg_table_name = 'community_pages' and tg_op <> 'DELETE' then new.updated_at := now(); new.updated_by := coalesce(auth.uid(), new.updated_by); end if;
  -- Un simple changement d'ordre ne s'écrit pas au journal.
  if auth.uid() is not null and not (tg_op = 'UPDATE' and (to_jsonb(new) - 'position' - 'updated_at' - 'updated_by') = (to_jsonb(old) - 'position' - 'updated_at' - 'updated_by')) then
    perform public.note_community(v_id, v_word || case tg_op when 'INSERT' then '_plus' when 'DELETE' then '_moins' else '' end, null, v_name);
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists keep_community_part on public.community_rules;
create trigger keep_community_part before insert or update or delete on public.community_rules for each row execute function public.keep_community_part();
drop trigger if exists keep_community_part on public.community_flairs;
create trigger keep_community_part before insert or update or delete on public.community_flairs for each row execute function public.keep_community_part();
drop trigger if exists keep_community_part on public.community_pages;
create trigger keep_community_part before insert or update or delete on public.community_pages for each row execute function public.keep_community_part();

-- ── Ce que l'écran demande ──
create or replace function public.create_community(p_name text, p_about text, p_topic text, p_visibility text, p_model text default 'simple', p_photo text default '')
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_id uuid; v_slug text; v_base text; n integer := 1;
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 3 and 60 then raise exception 'le nom fait entre 3 et 60 caractères' using errcode = 'P0001'; end if;
  if p_visibility not in ('public', 'restricted', 'private') then raise exception 'accès inconnu' using errcode = 'P0001'; end if;
  if (select count(*) from public.communities where created_by = v_me and created_at > now() - interval '1 day') >= 5 then raise exception 'cinq communautés par jour au plus' using errcode = 'P0001'; end if;
  v_base := left(btrim(regexp_replace(translate(lower(btrim(p_name)), 'àâäáãéèêëîïíôöóõùûüúçñœæ', 'aaaaaeeeeiiioooouuuucnoa'), '[^a-z0-9]+', '-', 'g'), '-'), 48);
  if v_base = '' then v_base := 'communaute'; end if;
  v_slug := v_base;
  while exists (select 1 from public.communities where slug = v_slug) loop n := n + 1; v_slug := v_base || '-' || n; end loop;
  insert into public.communities (slug, name, description, rules, icon, topic, visibility, created_by, member_count, photo_url)
    values (v_slug, btrim(p_name), left(btrim(coalesce(p_about, '')), 300), '', 'grid', left(btrim(coalesce(p_topic, '')), 40), p_visibility, v_me, 1,
            case when public.owns_image(coalesce(p_photo, '')) then coalesce(p_photo, '') else '' end) returning id into v_id;
  insert into public.community_members (community_id, user_id, role) values (v_id, v_me, 'owner') on conflict do nothing;
  if p_model = 'entraide' then
    insert into public.community_flairs (community_id, kind, name, tone, position) values
      (v_id, 'post', 'Question', 2, 1), (v_id, 'post', 'Bug', 6, 2), (v_id, 'post', 'Ressource', 4, 3), (v_id, 'member', 'Débutant', 3, 1), (v_id, 'member', 'Confirmé', 5, 2);
    insert into public.community_rules (community_id, title, body, position) values
      (v_id, 'Donne le code et le message d''erreur', 'Colle le code en bloc, pas en capture.', 1), (v_id, 'Une question par publication', '', 2), (v_id, 'On répond sans se moquer', '', 3);
    update public.communities set flair_required = true where id = v_id;
  elsif p_model = 'projets' then
    insert into public.community_flairs (community_id, kind, name, tone, position) values
      (v_id, 'post', 'Je montre', 1, 1), (v_id, 'post', 'Avis demandé', 2, 2), (v_id, 'post', 'Je cherche quelqu''un', 5, 3);
    insert into public.community_rules (community_id, title, body, position) values
      (v_id, 'Montre quelque chose qu''on peut essayer', 'Un lien, un dépôt ou une capture.', 1), (v_id, 'Dis ce que tu veux savoir', 'Les avis seront plus utiles.', 2);
  end if;
  delete from public.community_log where community_id = v_id;
  return v_slug;
end;
$$;

/** Ce qu'on voit d'une communauté avant d'y entrer, et où on en est avec elle. */
create or replace function public.community_card(p_slug text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'description', c.description, 'photo_url', c.photo_url, 'topic', c.topic, 'visibility', c.visibility, 'member_count', c.member_count,
    'asked', exists (select 1 from public.community_requests r where r.community_id = c.id and r.user_id = auth.uid()),
    'invited', exists (select 1 from public.community_invites i where i.community_id = c.id and i.user_id = auth.uid()),
    'ban', (select jsonb_build_object('reason', b.reason, 'until', b.until) from public.community_bans b where b.community_id = c.id and b.user_id = auth.uid() and (b.until is null or b.until > now())))
  from public.communities c where c.slug = p_slug and auth.uid() is not null;
$$;

create or replace function public.my_communities()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.community_id, 'role', m.role, 'notify', m.notify, 'flair_id', m.flair_id,
    'fresh', (select count(*) from (select 1 from public.posts p where p.community_id = m.community_id and p.state = '' and p.created_at > m.seen_at and p.author_id <> m.user_id limit 99) q),
    'waiting', case when m.role = 'member' then 0 else
      (select count(*) from public.posts p where p.community_id = m.community_id and p.state = 'attente')
      + (select count(distinct coalesce(r.post_id, r.comment_id)) from public.community_reports r where r.community_id = m.community_id and r.handled_at is null)
      + (select count(*) from public.community_requests r where r.community_id = m.community_id) end)), '[]'::jsonb)
  from public.community_members m where m.user_id = auth.uid();
$$;
create or replace function public.see_community(p_community uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.community_members set seen_at = now() where community_id = p_community and user_id = auth.uid();
$$;

/** Les publications à montrer, dans l'ordre demandé. Sans communauté : celles que je suis, ou toutes si je n'en suis aucune. */
create or replace function public.community_feed(p_community uuid default null, p_sort text default 'chaud', p_days integer default null, p_flair uuid default null, p_words text default null, p_offset integer default 0, p_limit integer default 20)
returns uuid[] language sql stable security invoker set search_path = public, pg_temp as $$
  with mine as (select community_id from public.community_members where user_id = auth.uid()),
  found as (
    select p.id, p.created_at, p.likes, p.comments from public.posts p
     where p.community_id is not null and p.state = ''
       and (p.community_id = p_community or (p_community is null and (p.community_id in (select community_id from mine) or not exists (select 1 from mine))))
       and (p_days is null or p.created_at > now() - make_interval(days => least(p_days, 3650)))
       and (p_flair is null or p.flair_id = p_flair)
       and (coalesce(btrim(p_words), '') = '' or strpos(lower(p.title || ' ' || p.text), lower(btrim(p_words))) > 0)
       and not exists (select 1 from public.user_blocks b where (b.blocker_id = auth.uid() and b.blocked_id = p.author_id) or (b.blocker_id = p.author_id and b.blocked_id = auth.uid()))
       and not exists (select 1 from public.user_mutes b where b.muter_id = auth.uid() and b.muted_id = p.author_id)
     order by p.created_at desc limit 2000)
  select coalesce(array_agg(id), '{}') from (
    select id from found order by
      case p_sort when 'nouveau' then extract(epoch from created_at)
        when 'top' then coalesce(likes, 0)
        when 'discute' then coalesce(comments, 0)
        else sign(coalesce(likes, 0)) * log(greatest(abs(coalesce(likes, 0)) + coalesce(comments, 0) * 0.5, 1)) + extract(epoch from created_at) / 45000 end desc nulls last,
      created_at desc
    offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_limit, 20), 1), 50)) ranked;
$$;

create or replace function public.request_community(p_community uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.communities;
begin
  select * into v from public.communities where id = p_community;
  if auth.uid() is null or v.id is null then raise exception 'communauté introuvable' using errcode = 'P0001'; end if;
  if v.visibility <> 'private' then raise exception 'cette communauté est ouverte' using errcode = 'P0001'; end if;
  if public.community_banned(p_community) then raise exception 'tu es exclu de cette communauté' using errcode = '42501'; end if;
  if exists (select 1 from public.community_members where community_id = p_community and user_id = auth.uid()) then raise exception 'déjà membre' using errcode = 'P0001'; end if;
  if (select count(*) from public.community_requests where user_id = auth.uid()) >= 20 then raise exception 'vingt demandes en attente au plus' using errcode = 'P0001'; end if;
  insert into public.community_requests (community_id, user_id, note) values (p_community, auth.uid(), left(btrim(coalesce(p_note, '')), 300)) on conflict do nothing;
  if not found then return; end if;
  perform public.notify_member(m.user_id, auth.uid(), 'demande', 'demande à entrer dans ' || v.name, '/communities/' || v.slug || '?panneau=file')
    from public.community_members m where m.community_id = p_community and m.role in ('owner', 'moderator') limit 20;
end;
$$;
create or replace function public.answer_community_request(p_community uuid, p_user uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.communities;
begin
  if not public.community_staff(p_community) then raise exception 'réservé à l''équipe' using errcode = '42501'; end if;
  delete from public.community_requests where community_id = p_community and user_id = p_user;
  if not found then raise exception 'cette demande n''attend plus' using errcode = 'P0001'; end if;
  select * into v from public.communities where id = p_community;
  if p_accept then
    insert into public.community_members (community_id, user_id, role) values (p_community, p_user, 'member') on conflict do nothing;
    perform public.notify_member(p_user, auth.uid(), 'reponse', 't''a accepté dans ' || v.name, '/communities/' || v.slug);
  end if;
  perform public.note_community(p_community, case when p_accept then 'accepte' else 'refuse' end, p_user);
end;
$$;
create or replace function public.invite_to_community(p_community uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.communities;
begin
  select * into v from public.communities where id = p_community;
  if v.id is null or not (public.community_staff(p_community) or (v.visibility <> 'private' and public.community_role(p_community) is not null)) then raise exception 'réservé aux membres' using errcode = '42501'; end if;
  if exists (select 1 from public.community_members where community_id = p_community and user_id = p_user) then raise exception 'déjà membre' using errcode = 'P0001'; end if;
  if exists (select 1 from public.community_bans where community_id = p_community and user_id = p_user and (until is null or until > now())) then raise exception 'cette personne est exclue' using errcode = 'P0001'; end if;
  if exists (select 1 from public.user_blocks where (blocker_id = p_user and blocked_id = auth.uid()) or (blocker_id = auth.uid() and blocked_id = p_user)) then raise exception 'invitation impossible' using errcode = '42501'; end if;
  if (select count(*) from public.community_invites where by_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'trente invitations par jour au plus' using errcode = 'P0001'; end if;
  insert into public.community_invites (community_id, user_id, by_id) values (p_community, p_user, auth.uid()) on conflict do nothing;
  if found then perform public.notify_member(p_user, auth.uid(), 'demande', 't''invite dans ' || v.name, '/communities/' || v.slug); end if;
end;
$$;

create or replace function public.ban_community_member(p_community uuid, p_user uuid, p_reason text default '', p_days integer default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role text; v_until timestamptz := case when p_days is null then null else now() + make_interval(days => greatest(1, least(p_days, 365))) end;
begin
  if not public.community_staff(p_community) or p_user = auth.uid() then raise exception 'réservé à l''équipe' using errcode = '42501'; end if;
  select role into v_role from public.community_members where community_id = p_community and user_id = p_user;
  if v_role = 'owner' or (v_role = 'moderator' and public.community_role(p_community) <> 'owner') then raise exception 'réservé au créateur' using errcode = '42501'; end if;
  insert into public.community_bans (community_id, user_id, by_id, reason, until) values (p_community, p_user, auth.uid(), left(btrim(coalesce(p_reason, '')), 300), v_until)
    on conflict (community_id, user_id) do update set by_id = excluded.by_id, reason = excluded.reason, until = excluded.until, created_at = now();
  delete from public.community_members where community_id = p_community and user_id = p_user;
  delete from public.community_requests where community_id = p_community and user_id = p_user;
  delete from public.community_invites where community_id = p_community and user_id = p_user;
  perform public.note_community(p_community, 'exclu', p_user, coalesce(p_reason, ''));
end;
$$;
create or replace function public.unban_community_member(p_community uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.community_staff(p_community) then raise exception 'réservé à l''équipe' using errcode = '42501'; end if;
  delete from public.community_bans where community_id = p_community and user_id = p_user;
  if found then perform public.note_community(p_community, 'revient', p_user); end if;
end;
$$;
create or replace function public.give_community(p_community uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.community_role(p_community) is distinct from 'owner' then raise exception 'réservé au créateur' using errcode = '42501'; end if;
  if p_user = auth.uid() or not exists (select 1 from public.community_members where community_id = p_community and user_id = p_user) then raise exception 'choisis un autre membre' using errcode = 'P0001'; end if;
  update public.community_members set role = 'moderator' where community_id = p_community and user_id = auth.uid();
  update public.community_members set role = 'owner' where community_id = p_community and user_id = p_user;
  update public.communities set created_by = p_user where id = p_community;
  perform public.notify_member(p_user, auth.uid(), 'reponse', 't''a confié ' || (select name from public.communities where id = p_community), '/communities/' || (select slug from public.communities where id = p_community));
end;
$$;

/** Retirer, remettre, fermer : ce que l'équipe fait d'une publication ou d'un commentaire. */
create or replace function public.moderate_community(p_type text, p_id uuid, p_action text, p_reason text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_post public.posts; v_comment public.comments; v public.communities; v_reason text := left(btrim(coalesce(p_reason, '')), 300); v_author uuid; v_what text;
begin
  if p_type = 'comment' then
    select * into v_comment from public.comments where id = p_id;
    select * into v_post from public.posts where id = v_comment.post_id;
  else select * into v_post from public.posts where id = p_id; end if;
  if v_post.community_id is null or not public.community_staff(v_post.community_id) then raise exception 'réservé à l''équipe' using errcode = '42501'; end if;
  select * into v from public.communities where id = v_post.community_id;
  v_author := case when p_type = 'comment' then v_comment.author_id else v_post.author_id end;
  v_what := left(coalesce(nullif(btrim(case when p_type = 'comment' then v_comment.text else v_post.title end), ''), v_post.text), 90);
  if p_action = 'retirer' then
    if p_type = 'comment' then update public.comments set state = 'retire', state_note = v_reason, pinned = false where id = p_id;
    else update public.posts set state = 'retire', state_note = v_reason where id = p_id; delete from public.community_pinned_posts where post_id = p_id; end if;
    if v_author is not null then
      perform public.notify_member(v_author, auth.uid(), 'reponse', case when p_type = 'comment' then 'a retiré ton commentaire dans ' else 'a retiré ta publication de ' end || v.name || case when v_reason <> '' then ' : ' || v_reason else '' end, '/post/' || v_post.id);
    end if;
  elsif p_action = 'remettre' then
    if p_type = 'comment' then update public.comments set state = '', state_note = '' where id = p_id;
    else
      update public.posts set state = '', state_note = '' where id = p_id;
      if v_post.state = 'attente' and v_author is not null then perform public.notify_member(v_author, auth.uid(), 'reponse', 'a accepté ta publication dans ' || v.name, '/post/' || p_id); end if;
    end if;
  elsif p_action in ('fermer', 'rouvrir') and p_type = 'post' then update public.posts set locked = p_action = 'fermer' where id = p_id;
  elsif p_action in ('epingler', 'detacher') and p_type = 'comment' then
    update public.comments set pinned = (id = p_id and p_action = 'epingler') where post_id = v_post.id and (pinned or id = p_id);
  elsif p_action = 'classer' then null;
  elsif p_action = 'etiqueter' and p_type = 'post' then
    update public.posts set flair_id = (select id from public.community_flairs where id::text = p_reason and community_id = v.id and kind = 'post') where id = p_id;
    v_reason := '';
  else raise exception 'geste inconnu' using errcode = 'P0001'; end if;
  if p_action in ('retirer', 'remettre', 'classer') then
    update public.community_reports set handled_at = now(), handled_by = auth.uid() where handled_at is null and ((p_type = 'post' and post_id = p_id) or (p_type = 'comment' and comment_id = p_id));
  end if;
  perform public.note_community(v.id, p_action || case when p_type = 'comment' then '_commentaire' else '' end, v_author, v_what || case when v_reason <> '' then ' (' || v_reason || ')' else '' end);
end;
$$;

/** La réponse qui a réglé la question, choisie par son auteur ou l'équipe. */
create or replace function public.keep_answer(p_post uuid, p_comment uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.posts; v_author uuid;
begin
  select * into v from public.posts where id = p_post;
  if v.id is null or auth.uid() is null or not (v.author_id = auth.uid() or (v.community_id is not null and public.community_staff(v.community_id))) then raise exception 'réservé à l''auteur de la publication' using errcode = '42501'; end if;
  if p_comment is not null then
    select author_id into v_author from public.comments where id = p_comment and post_id = p_post and state = '';
    if not found then raise exception 'ce commentaire n''est plus là' using errcode = 'P0001'; end if;
  end if;
  update public.posts set answer_id = p_comment where id = p_post;
  if p_comment is not null and v_author is not null then perform public.notify_member(v_author, auth.uid(), 'reponse', 'a retenu ta réponse', '/post/' || p_post); end if;
end;
$$;

create or replace function public.report_to_community(p_type text, p_id uuid, p_rule text, p_note text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_post public.posts; v public.communities; v_first boolean;
begin
  if p_type = 'comment' then select p.* into v_post from public.posts p join public.comments c on c.post_id = p.id where c.id = p_id;
  else select * into v_post from public.posts where id = p_id; end if;
  if auth.uid() is null or v_post.community_id is null or not public.can_read_community(v_post.community_id) then raise exception 'publication introuvable' using errcode = 'P0001'; end if;
  if (select count(*) from public.community_reports where reporter_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then raise exception 'vingt signalements par heure au plus' using errcode = 'P0001'; end if;
  select * into v from public.communities where id = v_post.community_id;
  v_first := not exists (select 1 from public.community_reports where handled_at is null and (post_id = p_id or comment_id = p_id));
  insert into public.community_reports (community_id, post_id, comment_id, reporter_id, rule, note)
    values (v.id, case when p_type = 'comment' then null else p_id end, case when p_type = 'comment' then p_id end, auth.uid(), left(btrim(p_rule), 100), left(btrim(coalesce(p_note, '')), 500)) on conflict do nothing;
  if v_first and found then
    perform public.notify_member(m.user_id, null, 'demande', 'Un signalement attend l''équipe de ' || v.name, '/communities/' || v.slug || '?panneau=file')
      from public.community_members m where m.community_id = v.id and m.role in ('owner', 'moderator') and m.user_id <> auth.uid() limit 20;
  end if;
end;
$$;

/** Ce qui attend l'équipe : à relire, signalé, demandes d'entrée. */
create or replace function public.community_queue(p_community uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with face as (select u.id, jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url) as v from public.users u),
  said as (select coalesce(r.post_id, r.comment_id) as id, r.comment_id is not null as is_comment, min(r.created_at) as since, count(*) as n, jsonb_agg(jsonb_build_object('rule', r.rule, 'note', r.note) order by r.created_at) as why
             from public.community_reports r where r.community_id = p_community and r.handled_at is null group by 1, 2 order by 3 limit 60)
  select case when not public.community_staff(p_community) then null else jsonb_build_object(
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'text', left(p.text, 600), 'media_url', p.media_url, 'media_type', p.media_type, 'link_url', p.link_url, 'code', left(p.code, 600), 'created_at', p.created_at, 'author', f.v) order by p.created_at), '[]'::jsonb)
                  from (select * from public.posts where community_id = p_community and state = 'attente' order by created_at limit 60) p left join face f on f.id = p.author_id),
    'reported', (select coalesce(jsonb_agg(jsonb_build_object('type', case when s.is_comment then 'comment' else 'post' end, 'id', s.id, 'post_id', coalesce(c.post_id, p.id), 'title', coalesce(p.title, ''), 'text', left(coalesce(c.text, p.text, ''), 600),
                   'state', coalesce(c.state, p.state), 'count', s.n, 'why', s.why, 'since', s.since, 'author', f.v) order by s.n desc, s.since), '[]'::jsonb)
                  from said s left join public.comments c on s.is_comment and c.id = s.id left join public.posts p on not s.is_comment and p.id = s.id left join face f on f.id = coalesce(c.author_id, p.author_id)),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('note', r.note, 'created_at', r.created_at, 'user', f.v) order by r.created_at), '[]'::jsonb)
                  from public.community_requests r join face f on f.id = r.user_id where r.community_id = p_community)) end;
$$;

create or replace function public.community_stats(p_community uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when not public.can_read_community(p_community) then null else jsonb_build_object(
    'members', (select count(*) from public.community_members where community_id = p_community),
    'joined', (select count(*) from public.community_members where community_id = p_community and joined_at > now() - interval '30 days'),
    'posts', (select count(*) from public.posts where community_id = p_community and state = '' and created_at > now() - interval '30 days'),
    'comments', (select count(*) from public.comments c join public.posts p on p.id = c.post_id where p.community_id = p_community and c.created_at > now() - interval '30 days'),
    'days', (select jsonb_agg(coalesce(n.c, 0) order by d.day) from generate_series(current_date - 29, current_date, interval '1 day') d(day)
              left join (select created_at::date as day, count(*) as c from public.posts where community_id = p_community and state = '' and created_at > current_date - 30 group by 1) n on n.day = d.day::date),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url, 'points', t.n) order by t.n desc), '[]'::jsonb)
              from (select q.author_id, sum(q.n) as n from (
                      select author_id, 2 + greatest(coalesce(likes, 0), 0) as n from public.posts where community_id = p_community and state = '' and created_at > now() - interval '30 days'
                      union all select c.author_id, 1 + greatest(c.score, 0) from public.comments c join public.posts p on p.id = c.post_id where p.community_id = p_community and c.state = '' and c.created_at > now() - interval '30 days') q
                    where q.author_id is not null group by 1 order by 2 desc limit 5) t join public.users u on u.id = t.author_id)) end;
$$;

do $$
declare f text;
begin
  foreach f in array array['create_community(text, text, text, text, text, text)', 'community_card(text)', 'my_communities()', 'see_community(uuid)', 'community_feed(uuid, text, integer, uuid, text, integer, integer)',
    'request_community(uuid, text)', 'answer_community_request(uuid, uuid, boolean)', 'invite_to_community(uuid, uuid)', 'ban_community_member(uuid, uuid, text, integer)', 'unban_community_member(uuid, uuid)',
    'give_community(uuid, uuid)', 'moderate_community(text, uuid, text, text)', 'keep_answer(uuid, uuid)', 'report_to_community(text, uuid, text, text)', 'community_queue(uuid)', 'community_stats(uuid)',
    'community_staff(uuid)', 'community_banned(uuid)', 'can_join_community(uuid)', 'can_post_community(uuid)', 'readable_communities()', 'joined_communities()', 'staffed_communities()', 'community_post_state(uuid, uuid)', 'comment_refusal(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  -- Les règles d'accès les évaluent aussi pour un visiteur, qui ne voit rien.
  foreach f in array array['community_staff(uuid)', 'readable_communities()', 'joined_communities()', 'staffed_communities()', 'can_join_community(uuid)', 'can_post_community(uuid)'] loop
    execute 'grant execute on function public.' || f || ' to anon';
  end loop;
  foreach f in array array['note_community(uuid, text, uuid, text)', 'after_community_post()', 'after_community_member()', 'keep_community()', 'keep_community_part()', 'pass_community_on()', 'close_community()', 'sync_comment_score()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $$;

comment on column public.posts.state is 'Vide : visible. attente : à relire par l''équipe de la communauté. retire : retirée par elle.';
comment on column public.posts.answer_id is 'Le commentaire qui a réglé la question.';
comment on column public.communities.approval is 'Ce que l''équipe relit avant parution : rien, les trois premières publications d''un membre, ou tout.';
