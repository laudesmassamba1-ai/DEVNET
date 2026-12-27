-- ============================================================
--  DEVNET — migration 124 : qui voit quoi, brouillons, sondages
--
--   1. Compte privé : on demande à suivre, le membre accepte.
--   2. Publication pour tous, pour ses abonnés, ou pour soi.
--   3. Brouillons gardés sur le compte, publication programmée.
--   4. Sondages : voter marche pour tout le monde (le verrou de la
--      route était refusé par la RLS à qui n'était pas l'auteur).
--   5. Dossiers de signets, versions d'une publication modifiée.
--   6. Notifications : deux genres de plus, et un lien par ligne.
-- ============================================================

-- ------------------------------------------------------------
--  1. Compte privé
-- ------------------------------------------------------------
alter table public.users add column if not exists is_private boolean not null default false;
grant select (is_private) on public.users to anon, authenticated;
grant update (is_private) on public.users to authenticated;
create index if not exists users_private_idx on public.users (id) where is_private;

create table if not exists public.follow_requests (
  follower_id uuid not null references public.users(id) on delete cascade,
  followee_id uuid not null references public.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follow_requests_followee_idx on public.follow_requests (followee_id, created_at desc);
alter table public.follow_requests enable row level security;

drop policy if exists follow_requests_read on public.follow_requests;
create policy follow_requests_read on public.follow_requests for select to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));
drop policy if exists follow_requests_insert on public.follow_requests;
create policy follow_requests_insert on public.follow_requests for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and exists (select 1 from public.users u where u.id = followee_id and u.is_private)
    and not exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.followee_id = follow_requests.followee_id)
  );
-- Retirer sa demande. Refuser passe par la fonction ci-dessous.
drop policy if exists follow_requests_delete on public.follow_requests;
create policy follow_requests_delete on public.follow_requests for delete to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- On ne suit pas un compte privé sans son accord.
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and not exists (select 1 from public.users u where u.id = followee_id and u.is_private)
  );
-- Un membre peut aussi retirer quelqu'un de ses abonnés.
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- ------------------------------------------------------------
--  2. Notifications : demandes et réponses
-- ------------------------------------------------------------
alter table public.notifications add column if not exists link_path text;
alter table public.notifications drop constraint if exists notifications_link_path_check;
alter table public.notifications add constraint notifications_link_path_check
  check (link_path is null or (link_path ~ '^/[^/\\]' and char_length(link_path) <= 300));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('like','follow','mention','comment','message','moderation','appeal','live','demande','reponse'));

alter table public.notifications drop constraint if exists notifications_shape;
alter table public.notifications add constraint notifications_shape check (
  (kind in ('like','mention') and post_id is not null)
  or (kind = 'comment' and post_id is not null and comment_id is not null)
  or kind = 'follow'
  or (kind = 'live' and live_id is not null)
  or (kind = 'message' and conversation_id is not null)
  or (kind in ('moderation','appeal') and sanction_id is not null)
  or (kind = 'mention' and code_mention_id is not null and project_id is not null and mention_message is not null)
  or (kind in ('demande','reponse') and link_path is not null and mention_message is not null)
);

create table if not exists public.notification_preferences (
  user_id     uuid primary key references public.users(id) on delete cascade,
  -- Ce que le membre ne veut plus recevoir du tout.
  muted_kinds text[] not null default '{}',
  -- Ce qui reste dans l'application, sans bannière sur l'appareil.
  quiet_kinds text[] not null default '{}',
  -- Heures calmes, à l'heure locale du membre. Vides : jamais.
  quiet_from  smallint check (quiet_from between 0 and 23),
  quiet_to    smallint check (quiet_to between 0 and 23),
  timezone    text not null default 'Europe/Paris' check (char_length(timezone) between 1 and 60),
  weekly_recap boolean not null default true,
  updated_at  timestamptz not null default now(),
  check (muted_kinds <@ array['like','follow','mention','comment','message','live','demande','reponse']),
  check (quiet_kinds <@ array['like','follow','mention','comment','message','live','demande','reponse','groupe']),
  check ((quiet_from is null) = (quiet_to is null))
);
alter table public.notification_preferences enable row level security;
drop policy if exists notification_preferences_own on public.notification_preferences;
create policy notification_preferences_own on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Une seule porte : ce que le membre a coupé n'entre pas, et une
-- publication qu'il ne peut pas lire ne lui est pas annoncée.
create or replace function public.filter_notification()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_post public.posts;
begin
  if new.kind not in ('moderation','appeal') and exists (
    select 1 from public.notification_preferences p
     where p.user_id = new.recipient_id and new.kind = any (p.muted_kinds)
  ) then
    return null;
  end if;
  if new.post_id is not null then
    select * into v_post from public.posts where id = new.post_id;
    if v_post.visibility <> 'public' and v_post.author_id is distinct from new.recipient_id
       and (v_post.visibility = 'prive' or not exists (
         select 1 from public.follows f where f.follower_id = new.recipient_id and f.followee_id = v_post.author_id)) then
      return null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.filter_notification() from public, anon, authenticated;

-- Deux demandes de la même personne pour deux objets sont deux lignes.
drop index if exists public.notifications_event_uidx;
create unique index notifications_event_uidx on public.notifications (
  recipient_id, kind, coalesce(actor_id::text, ''), coalesce(post_id::text, ''), coalesce(comment_id::text, ''),
  coalesce(conversation_id, ''), coalesce(sanction_id::text, ''), coalesce(code_mention_id::text, ''),
  coalesce(live_id::text, ''), coalesce(link_path, ''), coalesce(case when kind in ('demande','reponse') then mention_message end, '')
);

-- L'écriture d'une demande ou d'une réponse. Réservée aux fonctions de la base.
create or replace function public.notify_member(p_recipient uuid, p_actor uuid, p_kind text, p_note text, p_path text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_recipient is null or p_recipient = p_actor then return; end if;
  insert into public.notifications (recipient_id, actor_id, kind, mention_message, link_path)
  values (p_recipient, p_actor, p_kind, left(p_note, 200), p_path)
  on conflict do nothing;
end;
$$;
revoke all on function public.notify_member(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function public.notify_follow_request()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.notify_member(new.followee_id, new.follower_id, 'demande', 'veut te suivre', '/profile?tab=demandes');
  return new;
end;
$$;
revoke all on function public.notify_follow_request() from public, anon, authenticated;
drop trigger if exists on_follow_requests_notify on public.follow_requests;
create trigger on_follow_requests_notify after insert on public.follow_requests
  for each row execute function public.notify_follow_request();

create or replace function public.answer_follow_request(p_follower uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  delete from public.follow_requests where follower_id = p_follower and followee_id = v_me;
  if not found then raise exception 'demande introuvable' using errcode = 'P0002'; end if;
  if p_accept then
    insert into public.follows (follower_id, followee_id) values (p_follower, v_me) on conflict do nothing;
    perform public.notify_member(p_follower, v_me, 'reponse', 'a accepté ta demande',
      '/u/' || (select pseudo from public.users where id = v_me));
  end if;
end;
$$;
revoke all on function public.answer_follow_request(uuid, boolean) from public, anon;
grant execute on function public.answer_follow_request(uuid, boolean) to authenticated;

-- Redevenir public accepte les demandes en attente : elles n'ont plus d'objet.
create or replace function public.open_account()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.follows (follower_id, followee_id)
    select r.follower_id, r.followee_id from public.follow_requests r where r.followee_id = new.id
    on conflict do nothing;
  delete from public.follow_requests where followee_id = new.id;
  return new;
end;
$$;
revoke all on function public.open_account() from public, anon, authenticated;
drop trigger if exists on_account_opened on public.users;
create trigger on_account_opened after update of is_private on public.users
  for each row when (old.is_private and not new.is_private) execute function public.open_account();

-- ------------------------------------------------------------
--  3. Audience d'une publication
-- ------------------------------------------------------------
alter table public.posts add column if not exists visibility text not null default 'public';
alter table public.posts drop constraint if exists posts_visibility_check;
alter table public.posts add constraint posts_visibility_check check (visibility in ('public','abonnes','prive'));
-- L'avertissement posé par l'auteur : le contenu reste replié jusqu'au clic.
alter table public.posts add column if not exists content_warning text not null default '';
alter table public.posts drop constraint if exists posts_content_warning_check;
alter table public.posts add constraint posts_content_warning_check check (char_length(content_warning) <= 80);
alter table public.posts add column if not exists edited_at timestamptz;

-- Les deux sous-requêtes ne dépendent pas de la ligne : PostgreSQL les
-- calcule une fois par lecture, pas une fois par publication.
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (
  (select auth.role()) = 'authenticated'
  and (
    author_id = (select auth.uid())
    or (visibility = 'public' and author_id not in (select u.id from public.users u where u.is_private))
    or (visibility <> 'prive' and author_id in (select f.followee_id from public.follows f where f.follower_id = (select auth.uid())))
  )
);

-- Un commentaire se lit là où se lit sa publication.
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select using (
  (select auth.role()) = 'authenticated'
  and exists (select 1 from public.posts p where p.id = post_id)
);
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated with check (
  (select auth.uid()) = author_id
  and exists (select 1 from public.posts p where p.id = post_id)
);

drop trigger if exists filter_notification on public.notifications;
create trigger filter_notification before insert on public.notifications
  for each row execute function public.filter_notification();

-- Ce qui est public pour un visiteur, une page partagée ou l'API.
create or replace function public.post_is_public(p public.posts)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p.visibility = 'public'
     and not exists (select 1 from public.users u where u.id = p.author_id and u.is_private)
     and (p.community_id is null or exists (select 1 from public.communities c where c.id = p.community_id and c.visibility = 'public'));
$$;
revoke all on function public.post_is_public(public.posts) from public, anon, authenticated;

-- ------------------------------------------------------------
--  4. Versions d'une publication modifiée
-- ------------------------------------------------------------
create table if not exists public.post_versions (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts(id) on delete cascade,
  title       text not null default '',
  text        text not null default '',
  code        text not null default '',
  lang        text not null default '',
  replaced_at timestamptz not null default now()
);
create index if not exists post_versions_post_idx on public.post_versions (post_id, replaced_at desc);
alter table public.post_versions enable row level security;
drop policy if exists post_versions_read on public.post_versions;
create policy post_versions_read on public.post_versions for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

create or replace function public.keep_post_version()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (old.title, old.text, old.code) is distinct from (new.title, new.text, new.code) then
    insert into public.post_versions (post_id, title, text, code, lang)
    values (old.id, coalesce(old.title,''), coalesce(old.text,''), coalesce(old.code,''), coalesce(old.lang,''));
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;
  return new;
end;
$$;
revoke all on function public.keep_post_version() from public, anon, authenticated;
drop trigger if exists keep_post_version on public.posts;
create trigger keep_post_version before update on public.posts
  for each row execute function public.keep_post_version();

-- ------------------------------------------------------------
--  5. Brouillons et publications programmées
-- ------------------------------------------------------------
create table if not exists public.post_drafts (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null default auth.uid() references public.users(id) on delete cascade,
  payload     jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) < 200000),
  publish_at  timestamptz,
  state       text not null default 'brouillon' check (state in ('brouillon','programme','envoi','refuse')),
  problem     text not null default '' check (char_length(problem) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (state <> 'programme' or publish_at is not null)
);
create index if not exists post_drafts_author_idx on public.post_drafts (author_id, updated_at desc);
create index if not exists post_drafts_due_idx on public.post_drafts (publish_at) where state = 'programme';
alter table public.post_drafts enable row level security;
drop policy if exists post_drafts_own on public.post_drafts;
create policy post_drafts_own on public.post_drafts for all to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

create or replace function public.limit_post_drafts()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from public.post_drafts where author_id = new.author_id) >= 50 then
    raise exception 'cinquante brouillons au plus' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_post_drafts() from public, anon, authenticated;
drop trigger if exists limit_post_drafts on public.post_drafts;
create trigger limit_post_drafts before insert on public.post_drafts
  for each row execute function public.limit_post_drafts();

-- ------------------------------------------------------------
--  6. Sondages
-- ------------------------------------------------------------
drop policy if exists polls_read on public.polls;
create policy polls_read on public.polls for select using (exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists polls_insert on public.polls;
create policy polls_insert on public.polls for insert to authenticated with check (
  author_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
);
drop policy if exists poll_options_read on public.poll_options;
create policy poll_options_read on public.poll_options for select using (exists (select 1 from public.polls p where p.id = poll_id));
-- Le vote passe par `vote_poll` : l'ancienne règle comparait l'option à elle-même.
drop policy if exists poll_votes_insert on public.poll_votes;
create policy poll_votes_insert on public.poll_votes for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.polls p join public.poll_options o on o.poll_id = p.id
     where p.id = poll_votes.poll_id and o.id = poll_votes.option_id
       and p.closed_at is null and p.closes_at > now())
);

-- Le total d'une réponse, sans jamais dire qui l'a choisie.
create or replace function public.poll_option_votes(p_option uuid)
returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.poll_votes where option_id = p_option;
$$;
create or replace function public.poll_voters(p_poll uuid)
returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(distinct user_id)::int from public.poll_votes where poll_id = p_poll;
$$;

-- Sans `security definer` : la RLS décide des sondages visibles.
create or replace function public.poll_results(p_posts uuid[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'post_id', p.post_id, 'author_id', p.author_id, 'question', p.question,
    'multiple', p.multiple_choice, 'closes_at', p.closes_at,
    'open', p.closed_at is null and p.closes_at > now(),
    'voters', public.poll_voters(p.id),
    'mine', (select coalesce(jsonb_agg(v.option_id), '[]'::jsonb) from public.poll_votes v
              where v.poll_id = p.id and v.user_id = (select auth.uid())),
    'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'votes', public.poll_option_votes(o.id)) order by o.position)
                  from public.poll_options o where o.poll_id = p.id)
  )), '[]'::jsonb)
  from public.polls p where p.post_id = any (p_posts[1:100]);
$$;

-- Voter, changer d'avis, retirer sa voix : le même geste.
create or replace function public.vote_poll(p_poll uuid, p_option uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_poll public.polls; v_had boolean; v_post public.posts;
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  select * into v_poll from public.polls where id = p_poll for update;
  select * into v_post from public.posts where id = v_poll.post_id;
  if v_poll.id is null or not (
    v_post.author_id = v_me
    or (v_post.visibility = 'public' and not exists (select 1 from public.users u where u.id = v_post.author_id and u.is_private))
    or (v_post.visibility <> 'prive' and exists (select 1 from public.follows f where f.follower_id = v_me and f.followee_id = v_post.author_id))
  ) then
    raise exception 'sondage introuvable' using errcode = 'P0002';
  end if;
  if v_poll.closed_at is not null or v_poll.closes_at <= now() then
    raise exception 'sondage clos' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.poll_options where id = p_option and poll_id = p_poll) then
    raise exception 'réponse inconnue' using errcode = 'P0001';
  end if;
  v_had := exists (select 1 from public.poll_votes where poll_id = p_poll and option_id = p_option and user_id = v_me);
  delete from public.poll_votes where poll_id = p_poll and user_id = v_me and (option_id = p_option or not v_poll.multiple_choice);
  if not v_had then
    insert into public.poll_votes (poll_id, option_id, user_id) values (p_poll, p_option, v_me);
  end if;
  return public.poll_results(array[v_poll.post_id]) -> 0;
end;
$$;
revoke all on function public.poll_option_votes(uuid) from public;
revoke all on function public.poll_voters(uuid) from public;
revoke all on function public.vote_poll(uuid, uuid) from public, anon;
grant execute on function public.poll_option_votes(uuid), public.poll_voters(uuid), public.poll_results(uuid[]) to anon, authenticated;
grant execute on function public.vote_poll(uuid, uuid) to authenticated;

-- ------------------------------------------------------------
--  7. Dossiers de signets
-- ------------------------------------------------------------
create table if not exists public.bookmark_folders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.users(id) on delete cascade,
  name       text not null check (char_length(trim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index if not exists bookmark_folders_name_idx on public.bookmark_folders (user_id, lower(name));
alter table public.bookmark_folders enable row level security;
drop policy if exists bookmark_folders_own on public.bookmark_folders;
create policy bookmark_folders_own on public.bookmark_folders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.bookmarks add column if not exists folder_id uuid references public.bookmark_folders(id) on delete set null;
create index if not exists bookmarks_folder_idx on public.bookmarks (folder_id) where folder_id is not null;
-- L'ancienne règle d'insertion valait pour tout : elle aurait laissé
-- ranger un signet dans le dossier d'un autre.
drop policy if exists bookmarks_insert on public.bookmarks;
create policy bookmarks_insert on public.bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and (folder_id is null or exists (
    select 1 from public.bookmark_folders d where d.id = folder_id and d.user_id = (select auth.uid()))));
drop policy if exists bookmarks_update on public.bookmarks;
create policy bookmarks_update on public.bookmarks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (folder_id is null or exists (
    select 1 from public.bookmark_folders d where d.id = folder_id and d.user_id = (select auth.uid()))));
