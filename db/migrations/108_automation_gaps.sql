-- ============================================================
--  DEVNET — migration 108 : automatisation, lacunes comblées
--
--  Trois lacunes, une seule règle :
--
--   1. **Notifications de commentaire** — le centre n'avait que
--      like/follow/mention/message. Un commentaire sur une publication
--      ne produisait aucune ligne.
--   2. **Cycle de vie des médias** — `media_files` n'avait pas d'état :
--      impossible de distinguer une réservation d'un fichier prêt, donc
--      aucun événement `media.uploaded`, `media.ready` ou `media.failed`.
--   3. **Sondages** — aucune table n'existait. Le contrat d'événements
--      les nommait pourtant (`poll.created`, `poll.closed`).
--
--  Et une correction de fond : **tout événement naît dans la transaction
--  du fait qui le produit**. La migration 043 avait déjà ce réflexe pour
--  `post.created`, `proof.verified` et `user.registered` ; les autres
--  événements étaient publiés après coup par l'application. Ici, les
--  déclencheurs prennent le relais : si l'écriture est annulée, l'événement
--  disparaît avec elle ; si l'écriture réussit, l'événement existe.
-- ============================================================


-- ------------------------------------------------------------
--  1. Notifications : commentaire et suivi du push
-- ------------------------------------------------------------

-- `push_sent_at` rend l'envoi de la bannière idempotent. Un Workflow
-- rejoué ne doit pas faire vibrer deux fois le même téléphone.
alter table public.notifications
  add column if not exists push_sent_at timestamptz;

-- Les noms d'événements documentés utilisent des segments soulignés
-- (`user.deletion_requested`, `message.offline_notification_requested`).
-- L'ancienne contrainte les refusait ; on l'élargit sans accepter autre
-- chose que des segments minuscules.
alter table public.event_outbox drop constraint if exists event_outbox_type_check;
alter table public.event_outbox
  add constraint event_outbox_type_check
    check (type ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$');

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
    check (kind in ('like', 'follow', 'mention', 'message', 'comment', 'moderation', 'appeal'));

alter table public.notifications drop constraint if exists notifications_shape;
alter table public.notifications
  add constraint notifications_shape
    check (
      (kind in ('like', 'mention') and post_id is not null)
      or (kind = 'comment' and post_id is not null and comment_id is not null)
      or (kind = 'follow')
      or (kind = 'message' and conversation_id is not null)
      or (kind in ('moderation', 'appeal') and sanction_id is not null)
      or (
        kind = 'mention'
        and code_mention_id is not null
        and project_id is not null
        and mention_message is not null
      )
    );

-- Un commentaire vise l'auteur de la publication, ou l'auteur du
-- commentaire parent quand c'est une réponse. Jamais soi-même : la règle
-- est déjà dans `raise_notification`.
create or replace function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_recipient uuid;
begin
  if new.parent_id is not null then
    select author_id into v_recipient from public.comments where id = new.parent_id;
  end if;

  if v_recipient is null then
    select author_id into v_recipient from public.posts where id = new.post_id;
  end if;

  perform public.raise_notification(
    v_recipient, new.author_id, 'comment', new.post_id, new.id
  );
  return new;
end;
$$;

revoke all on function public.notify_comment() from public, anon, authenticated;

drop trigger if exists on_comments_notify on public.comments;
create trigger on_comments_notify
  after insert on public.comments
  for each row execute function public.notify_comment();


-- ------------------------------------------------------------
--  2. Médias : un état explicite
-- ------------------------------------------------------------

alter table public.media_files
  add column if not exists status text not null default 'uploaded';

alter table public.media_files drop constraint if exists media_files_status_allowed;
alter table public.media_files
  add constraint media_files_status_allowed
    check (status in ('uploaded', 'ready', 'failed'));

comment on column public.media_files.status is
  'uploaded : réservation reçue ; ready : fichier écrit ; failed : écriture abandonnée.';


-- ------------------------------------------------------------
--  3. Sondages
-- ------------------------------------------------------------

create table if not exists public.polls (
  id              uuid primary key default gen_random_uuid(),
  post_id         uuid not null unique references public.posts(id) on delete cascade,
  author_id       uuid not null references public.users(id) on delete cascade,
  question        text not null check (char_length(trim(question)) between 1 and 300),
  multiple_choice boolean not null default false,
  closes_at       timestamptz not null default (now() + interval '7 days'),
  closed_at       timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists polls_due_idx
  on public.polls (closes_at)
  where closed_at is null;

create table if not exists public.poll_options (
  id        uuid primary key default gen_random_uuid(),
  poll_id   uuid not null references public.polls(id) on delete cascade,
  label     text not null check (char_length(trim(label)) between 1 and 120),
  position  integer not null default 0 check (position >= 0),
  unique (poll_id, position)
);

create index if not exists poll_options_poll_idx
  on public.poll_options (poll_id, position);

create table if not exists public.poll_votes (
  poll_id    uuid not null references public.polls(id) on delete cascade,
  option_id  uuid not null references public.poll_options(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, option_id, user_id)
);

create index if not exists poll_votes_poll_idx
  on public.poll_votes (poll_id, option_id);

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

drop policy if exists "polls_read" on public.polls;
create policy "polls_read" on public.polls
  for select using (true);

drop policy if exists "polls_insert" on public.polls;
create policy "polls_insert" on public.polls
  for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "polls_close_own" on public.polls;
create policy "polls_close_own" on public.polls
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists "poll_options_read" on public.poll_options;
create policy "poll_options_read" on public.poll_options
  for select using (true);

drop policy if exists "poll_options_insert" on public.poll_options;
create policy "poll_options_insert" on public.poll_options
  for insert to authenticated
  with check (
    exists (
      select 1 from public.polls p
       where p.id = poll_id and p.author_id = auth.uid()
    )
  );

drop policy if exists "poll_votes_read" on public.poll_votes;
create policy "poll_votes_read" on public.poll_votes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "poll_votes_insert" on public.poll_votes;
create policy "poll_votes_insert" on public.poll_votes
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.polls p
       where p.id = poll_id and p.closed_at is null and p.closes_at > now()
    )
    and exists (
      select 1 from public.poll_options o
       where o.id = option_id and o.poll_id = poll_id
    )
  );

drop policy if exists "poll_votes_delete_own" on public.poll_votes;
create policy "poll_votes_delete_own" on public.poll_votes
  for delete to authenticated using (user_id = auth.uid());

grant select on public.polls, public.poll_options to anon, authenticated;
grant insert on public.polls to authenticated;
grant update (closed_at) on public.polls to authenticated;
grant insert on public.poll_options to authenticated;
grant select, insert, delete on public.poll_votes to authenticated;

comment on table public.polls is
  'Sondage attaché à une publication. Le comptage reste transactionnel dans le backend, jamais dans un Workflow.';


-- ------------------------------------------------------------
--  4. Émission transactionnelle des événements
-- ------------------------------------------------------------

create or replace function public.automation_emit_event(
  p_type        text,
  p_version     integer,
  p_actor       uuid,
  p_subject     jsonb,
  p_data        jsonb,
  p_correlation text default null
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.event_outbox
    (type, version, actor, subject, data, correlation_id)
  values
    (p_type, p_version, p_actor,
     coalesce(p_subject, '{}'::jsonb),
     coalesce(p_data, '{}'::jsonb),
     p_correlation);
$$;

revoke all on function public.automation_emit_event(text, integer, uuid, jsonb, jsonb, text)
  from public, anon, authenticated;


-- 4.1 Publications : édition et suppression. La création est déjà couverte
--     par la migration 043 (`event_post_created`).
create or replace function public.automation_post_edited()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'post.edited', 1, new.author_id,
    jsonb_build_object('post', new.id::text),
    jsonb_build_object('postId', new.id::text, 'authorId', new.author_id::text),
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists automation_post_edited on public.posts;
create trigger automation_post_edited
  after update of text, code, has_code, media_url on public.posts
  for each row
  when (
    old.text is distinct from new.text
    or old.code is distinct from new.code
    or old.has_code is distinct from new.has_code
    or old.media_url is distinct from new.media_url
  )
  execute function public.automation_post_edited();

create or replace function public.automation_post_deleted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'post.deleted', 1, old.author_id,
    jsonb_build_object('post', old.id::text),
    jsonb_build_object('postId', old.id::text, 'authorId', old.author_id::text),
    old.id::text
  );
  return old;
end;
$$;

drop trigger if exists automation_post_deleted on public.posts;
create trigger automation_post_deleted
  after delete on public.posts
  for each row execute function public.automation_post_deleted();


-- 4.2 Commentaires
create or replace function public.automation_comment_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'comment.created', 1, new.author_id,
    jsonb_build_object('comment', new.id::text, 'post', new.post_id::text),
    jsonb_build_object(
      'commentId', new.id::text,
      'postId', new.post_id::text,
      'authorId', new.author_id::text,
      'parentId', new.parent_id::text
    ),
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists automation_comment_created on public.comments;
create trigger automation_comment_created
  after insert on public.comments
  for each row execute function public.automation_comment_created();

create or replace function public.automation_comment_deleted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'comment.deleted', 1, old.author_id,
    jsonb_build_object('comment', old.id::text, 'post', old.post_id::text),
    jsonb_build_object('commentId', old.id::text, 'postId', old.post_id::text),
    old.id::text
  );
  return old;
end;
$$;

drop trigger if exists automation_comment_deleted on public.comments;
create trigger automation_comment_deleted
  after delete on public.comments
  for each row execute function public.automation_comment_deleted();


-- 4.3 Mentions réelles, dérivées du texte écrit
create or replace function public.automation_mentions_from_posts()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid;
begin
  for v_user in
    select u.id
      from unnest(public.extract_mentions(new.text)) as m(pseudo)
      join public.users u on u.pseudo = lower(m.pseudo)
     where u.id is distinct from new.author_id
  loop
    perform public.automation_emit_event(
      'mention.created', 1, new.author_id,
      jsonb_build_object('post', new.id::text),
      jsonb_build_object(
        'recipientId', v_user::text,
        'postId', new.id::text,
        'commentId', null,
        'actorId', new.author_id::text
      ),
      new.id::text
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists automation_mentions_from_posts on public.posts;
create trigger automation_mentions_from_posts
  after insert on public.posts
  for each row execute function public.automation_mentions_from_posts();

create or replace function public.automation_mentions_from_comments()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid;
begin
  for v_user in
    select u.id
      from unnest(public.extract_mentions(new.text)) as m(pseudo)
      join public.users u on u.pseudo = lower(m.pseudo)
     where u.id is distinct from new.author_id
  loop
    perform public.automation_emit_event(
      'mention.created', 1, new.author_id,
      jsonb_build_object('post', new.post_id::text),
      jsonb_build_object(
        'recipientId', v_user::text,
        'postId', new.post_id::text,
        'commentId', new.id::text,
        'actorId', new.author_id::text
      ),
      new.id::text
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists automation_mentions_from_comments on public.comments;
create trigger automation_mentions_from_comments
  after insert on public.comments
  for each row execute function public.automation_mentions_from_comments();


-- 4.4 Abonnements
create or replace function public.automation_follow_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'follow.created', 1, new.follower_id,
    jsonb_build_object('user', new.followee_id::text),
    jsonb_build_object(
      'followerId', new.follower_id::text,
      'recipientId', new.followee_id::text
    )
  );
  return new;
end;
$$;

drop trigger if exists automation_follow_created on public.follows;
create trigger automation_follow_created
  after insert on public.follows
  for each row execute function public.automation_follow_created();

create or replace function public.automation_follow_removed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'follow.removed', 1, old.follower_id,
    jsonb_build_object('user', old.followee_id::text),
    jsonb_build_object(
      'followerId', old.follower_id::text,
      'recipientId', old.followee_id::text
    )
  );
  return old;
end;
$$;

drop trigger if exists automation_follow_removed on public.follows;
create trigger automation_follow_removed
  after delete on public.follows
  for each row execute function public.automation_follow_removed();


-- 4.5 Statuts
create or replace function public.automation_status_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'status.created', 1, new.author_id,
    jsonb_build_object('story', new.id::text),
    jsonb_build_object('storyId', new.id::text, 'authorId', new.author_id::text),
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists automation_status_created on public.stories;
create trigger automation_status_created
  after insert on public.stories
  for each row execute function public.automation_status_created();


-- 4.6 Signalements
create or replace function public.automation_report_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target_type text;
  v_target_id   text;
begin
  if new.post_id is not null then
    v_target_type := 'post'; v_target_id := new.post_id::text;
  elsif new.comment_id is not null then
    v_target_type := 'comment'; v_target_id := new.comment_id::text;
  elsif new.message_id is not null then
    v_target_type := 'group_message'; v_target_id := new.message_id::text;
  else
    v_target_type := 'user'; v_target_id := new.reported_user::text;
  end if;

  perform public.automation_emit_event(
    'report.created', 1, new.reporter_id,
    jsonb_build_object('report', new.id::text),
    jsonb_build_object(
      'reportId', new.id::text,
      'targetType', v_target_type,
      'targetId', v_target_id,
      'reason', new.reason,
      'reporterId', new.reporter_id::text
    ),
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists automation_report_created on public.reports;
create trigger automation_report_created
  after insert on public.reports
  for each row execute function public.automation_report_created();


-- 4.7 Médias
create or replace function public.automation_media_uploaded()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'media.uploaded', 1, new.owner_id,
    jsonb_build_object('media', new.path),
    jsonb_build_object(
      'path', new.path,
      'ownerId', new.owner_id::text,
      'mediaKind', new.kind,
      'mime', new.mime,
      'byteSize', new.byte_size
    ),
    new.path
  );
  return new;
end;
$$;

drop trigger if exists automation_media_uploaded on public.media_files;
create trigger automation_media_uploaded
  after insert on public.media_files
  for each row execute function public.automation_media_uploaded();

create or replace function public.automation_media_status_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  perform public.automation_emit_event(
    case new.status
      when 'ready'  then 'media.ready'
      when 'failed' then 'media.failed'
      else 'media.uploaded'
    end,
    1,
    new.owner_id,
    jsonb_build_object('media', new.path),
    jsonb_build_object(
      'path', new.path,
      'ownerId', new.owner_id::text,
      'mediaKind', new.kind,
      'mime', new.mime,
      'byteSize', new.byte_size,
      'status', new.status
    ),
    new.path
  );
  return new;
end;
$$;

drop trigger if exists automation_media_status_changed on public.media_files;
create trigger automation_media_status_changed
  after update of status on public.media_files
  for each row execute function public.automation_media_status_changed();


-- 4.8 Sondages
create or replace function public.automation_poll_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'poll.created', 1, new.author_id,
    jsonb_build_object('poll', new.id::text),
    jsonb_build_object(
      'pollId', new.id::text,
      'postId', new.post_id::text,
      'authorId', new.author_id::text,
      'multipleChoice', new.multiple_choice,
      'closesAt', new.closes_at
    ),
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists automation_poll_created on public.polls;
create trigger automation_poll_created
  after insert on public.polls
  for each row execute function public.automation_poll_created();

create or replace function public.automation_poll_closed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.automation_emit_event(
    'poll.closed', 1, new.author_id,
    jsonb_build_object('poll', new.id::text),
    jsonb_build_object('pollId', new.id::text, 'postId', new.post_id::text),
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists automation_poll_closed on public.polls;
create trigger automation_poll_closed
  after update of closed_at on public.polls
  for each row
  when (old.closed_at is null and new.closed_at is not null)
  execute function public.automation_poll_closed();


-- 4.9 Conformité : demande et achèvement
create or replace function public.automation_deletion_requested()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.kind = 'deletion' then
    perform public.automation_emit_event(
      'user.deletion_requested', 1, new.user_id,
      jsonb_build_object('user', new.user_id::text),
      jsonb_build_object('userId', new.user_id::text, 'requestId', new.id::text),
      new.id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists automation_deletion_requested on public.compliance_requests;
create trigger automation_deletion_requested
  after insert on public.compliance_requests
  for each row execute function public.automation_deletion_requested();

create or replace function public.automation_deletion_completed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.kind = 'deletion' and new.status = 'done' then
    perform public.automation_emit_event(
      'user.deletion_completed', 1, new.user_id,
      jsonb_build_object('user', new.user_id::text),
      jsonb_build_object('userId', new.user_id::text, 'requestId', new.id::text),
      new.id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists automation_deletion_completed on public.compliance_requests;
create trigger automation_deletion_completed
  after update of status on public.compliance_requests
  for each row
  when (old.status is distinct from new.status)
  execute function public.automation_deletion_completed();
