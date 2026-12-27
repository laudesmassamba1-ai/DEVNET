-- 122 — Monter sur scène, épingler, prévenir
--
-- Un direct se regardait seul, et rien dans DevNet ne disait qu'il commençait.
--
--   1. `live_guests` : un spectateur demande la parole, ou l'hôte l'invite. Une
--      fois d'accord tous les deux, il passe à l'antenne avec son micro et, s'il
--      veut, sa caméra. Son flux part vers l'hôte, qui le mélange au sien.
--   2. `lives.pin_*` : ce dont on parle (une leçon, un projet, une publication).
--      Seul un chemin interne est accepté : une épingle ne sort pas de DevNet.
--   3. Une notification `live` pour les abonnés, une par salon.

-- ------------------------------------------------------------
--  1. Invités
-- ------------------------------------------------------------

create table if not exists public.live_guests (
  live_id    uuid not null references public.lives(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  -- demande : le spectateur lève la main. invite : l'hôte propose.
  -- accord  : l'hôte a dit oui à une demande. scene : à l'antenne.
  state      text not null check (state in ('demande', 'invite', 'accord', 'scene')),
  mic_on     boolean not null default true,
  cam_on     boolean not null default false,
  -- Coupé par l'hôte : l'invité ne peut pas se remettre le son lui-même.
  hushed     boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (live_id, user_id)
);

create index if not exists live_guests_user_idx on public.live_guests (user_id);
alter table public.live_guests enable row level security;

create or replace function public.guard_live_guest()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_host uuid;
begin
  if v_me is null then
    return new;
  end if;
  -- Le verrou sur le salon rend le compte des places exact.
  select host_id into v_host from public.lives
   where id = new.live_id and state = 'en_direct' for update;
  if v_host is null then
    raise exception 'ce direct est terminé' using errcode = '42501';
  end if;
  if new.user_id = v_host then
    raise exception 'l''hôte est déjà à l''antenne' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if not ((v_me = new.user_id and new.state = 'demande') or (v_me = v_host and new.state = 'invite')) then
      raise exception 'invitation refusée' using errcode = '42501';
    end if;
    new.hushed := false;
    new.created_at := now();
    if exists (select 1 from public.user_blocks b
                where (b.blocker_id = v_host and b.blocked_id = new.user_id)
                   or (b.blocker_id = new.user_id and b.blocked_id = v_host)) then
      raise exception 'invitation refusée' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.live_id <> old.live_id or new.user_id <> old.user_id then
    raise exception 'invitation refusée' using errcode = '42501';
  end if;
  new.created_at := old.created_at;
  if v_me = v_host then
    -- L'hôte accepte une demande et coupe un micro. Il n'ouvre jamais ceux d'un autre.
    if new.state <> old.state and not (old.state = 'demande' and new.state = 'accord') then
      raise exception 'seul l''invité peut monter sur scène' using errcode = '42501';
    end if;
    new.mic_on := old.mic_on;
    new.cam_on := old.cam_on;
  else
    if new.state <> old.state and not (old.state in ('invite', 'accord') and new.state = 'scene') then
      raise exception 'l''hôte n''a pas encore accepté' using errcode = '42501';
    end if;
    new.hushed := old.hushed;
  end if;
  if new.state = 'scene' and old.state <> 'scene'
     and (select count(*) from public.live_guests g where g.live_id = new.live_id and g.state = 'scene') >= 3 then
    raise exception 'la scène est complète' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_live_guest() from public, anon, authenticated;
drop trigger if exists live_guests_guard on public.live_guests;
create trigger live_guests_guard
  before insert or update on public.live_guests
  for each row execute function public.guard_live_guest();

-- Tout le monde voit qui est à l'antenne ; une demande ne regarde que deux personnes.
drop policy if exists "live_guests_read" on public.live_guests;
create policy "live_guests_read" on public.live_guests
  for select using (
    state = 'scene' or user_id = auth.uid()
    or exists (select 1 from public.lives l where l.id = live_id and l.host_id = auth.uid())
  );

drop policy if exists "live_guests_insert" on public.live_guests;
create policy "live_guests_insert" on public.live_guests
  for insert with check (
    user_id = auth.uid()
    or exists (select 1 from public.lives l where l.id = live_id and l.host_id = auth.uid())
  );

drop policy if exists "live_guests_update" on public.live_guests;
create policy "live_guests_update" on public.live_guests
  for update using (
    user_id = auth.uid()
    or exists (select 1 from public.lives l where l.id = live_id and l.host_id = auth.uid())
  );

drop policy if exists "live_guests_delete" on public.live_guests;
create policy "live_guests_delete" on public.live_guests
  for delete using (
    user_id = auth.uid()
    or exists (select 1 from public.lives l where l.id = live_id and l.host_id = auth.uid())
  );

-- Le flux de l'invité remonte vers l'hôte : une offre, une réponse.
alter table public.live_signals drop constraint if exists live_signals_kind_check;
alter table public.live_signals add constraint live_signals_kind_check
  check (kind in ('demande', 'offre', 'reponse', 'fin', 'montee', 'retour'));

-- ------------------------------------------------------------
--  2. L'épingle, et le plus grand nombre de personnes réunies
-- ------------------------------------------------------------

alter table public.lives
  add column if not exists pin_href text not null default '',
  add column if not exists pin_title text not null default '',
  add column if not exists peak integer not null default 0;

alter table public.lives drop constraint if exists lives_pin_check;
alter table public.lives add constraint lives_pin_check
  check (
    (pin_href = '' or (pin_href ~ '^/[a-z][A-Za-z0-9/_?=&.-]*$' and char_length(pin_href) <= 300))
    and char_length(pin_title) <= 140
    and peak between 0 and 100000
  );

-- ------------------------------------------------------------
--  3. « X est en direct »
-- ------------------------------------------------------------

alter table public.notifications
  add column if not exists live_id uuid references public.lives(id) on delete cascade;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('like', 'follow', 'mention', 'comment', 'message', 'moderation', 'appeal', 'live'));

alter table public.notifications drop constraint if exists notifications_shape;
alter table public.notifications add constraint notifications_shape
  check (
    (kind in ('like', 'mention') and post_id is not null)
    or (kind = 'comment' and post_id is not null and comment_id is not null)
    or (kind = 'follow')
    or (kind = 'live' and live_id is not null)
    or (kind = 'message' and conversation_id is not null)
    or (kind in ('moderation', 'appeal') and sanction_id is not null)
    or (
      kind = 'mention'
      and code_mention_id is not null
      and project_id is not null
      and mention_message is not null
    )
  );

drop index if exists public.notifications_event_uidx;
create unique index notifications_event_uidx
  on public.notifications (
    recipient_id,
    kind,
    coalesce(actor_id::text, ''),
    coalesce(post_id::text, ''),
    coalesce(comment_id::text, ''),
    coalesce(conversation_id, ''),
    coalesce(sanction_id::text, ''),
    coalesce(code_mention_id::text, ''),
    coalesce(live_id::text, '')
  );

create or replace function public.notify_live()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.state <> 'en_direct' then
    return new;
  end if;
  -- Un salon rouvert aussitôt (coupure, titre à corriger) ne prévient pas deux fois.
  if exists (select 1 from public.lives l
              where l.host_id = new.host_id and l.id <> new.id
                and l.started_at > now() - interval '15 minutes') then
    return new;
  end if;
  insert into public.notifications (recipient_id, actor_id, kind, live_id, created_at)
  select f.follower_id, new.host_id, 'live', new.id, now()
    from public.follows f
   where f.followee_id = new.host_id
     and f.follower_id <> new.host_id
     and not exists (select 1 from public.user_mutes m where m.muter_id = f.follower_id and m.muted_id = new.host_id)
     and not exists (select 1 from public.user_blocks b
                      where (b.blocker_id = f.follower_id and b.blocked_id = new.host_id)
                         or (b.blocker_id = new.host_id and b.blocked_id = f.follower_id))
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function public.notify_live() from public, anon, authenticated;
drop trigger if exists on_lives_notify on public.lives;
create trigger on_lives_notify
  after insert on public.lives
  for each row execute function public.notify_live();
