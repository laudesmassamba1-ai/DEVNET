-- 147 — Des salons complets : catégories, canaux privés, annonces, vocal, forum, fils,
-- surnoms, emojis, robots, et des notifications réglables par salon et par canal.

-- ── Colonnes ──
alter table public.groups
  add column if not exists photo_url text not null default '',
  add column if not exists banner_url text not null default '',
  add column if not exists welcome_channel uuid,
  add column if not exists default_notify text not null default 'mentions';
alter table public.groups drop constraint if exists groups_look_check;
alter table public.groups add constraint groups_look_check check (
  default_notify in ('tout', 'mentions') and char_length(photo_url) <= 600 and char_length(banner_url) <= 600
  and photo_url ~ '^(|/api/media/[^[:space:]]+|https://[^[:space:]]+)$' and banner_url ~ '^(|/api/media/[^[:space:]]+|https://[^[:space:]]+)$');

create table if not exists public.channel_categories (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 32),
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  unique (group_id, id)
);
create index if not exists channel_categories_group_idx on public.channel_categories (group_id, position);

alter table public.channels
  add column if not exists category_id uuid,
  add column if not exists kind text not null default 'texte',
  add column if not exists allowed_roles uuid[] not null default '{}',
  add column if not exists last_at timestamptz;
alter table public.channels drop constraint if exists channels_kind_check;
alter table public.channels add constraint channels_kind_check check (kind in ('texte', 'annonces', 'vocal', 'forum'));
alter table public.channels drop constraint if exists channels_category_fkey;
alter table public.channels add constraint channels_category_fkey
  foreign key (group_id, category_id) references public.channel_categories (group_id, id) on delete set null (category_id);
alter table public.groups drop constraint if exists groups_welcome_channel_fkey;
alter table public.groups add constraint groups_welcome_channel_fkey foreign key (welcome_channel) references public.channels(id) on delete set null;

create table if not exists public.channel_access (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  primary key (channel_id, user_id)
);
create index if not exists channel_access_user_idx on public.channel_access (user_id);

alter table public.channel_members
  add column if not exists notify_level text not null default '',
  add column if not exists muted_until timestamptz;
alter table public.channel_members drop constraint if exists channel_members_notify_check;
alter table public.channel_members add constraint channel_members_notify_check check (notify_level in ('', 'tout', 'mentions', 'rien'));

alter table public.group_members
  add column if not exists nickname text not null default '',
  add column if not exists notify_level text not null default '',
  add column if not exists quiet_until timestamptz;
alter table public.group_members drop constraint if exists group_members_shape_check;
alter table public.group_members add constraint group_members_shape_check check (char_length(nickname) <= 32 and notify_level in ('', 'tout', 'mentions', 'rien'));

alter table public.group_roles
  add column if not exists color smallint not null default 0,
  add column if not exists position integer not null default 0,
  add column if not exists shown boolean not null default false;
alter table public.group_roles drop constraint if exists group_roles_color_check;
alter table public.group_roles add constraint group_roles_color_check check (color between 0 and 6);
alter table public.group_roles drop constraint if exists group_roles_rights_check;
alter table public.group_roles add constraint group_roles_rights_check
  check (rights <@ array['epingler', 'effacer', 'canaux', 'inviter', 'exclure', 'annoncer', 'emojis']);

/** Un fil part d'un message ; dans un forum, ce message est le sujet. */
create table if not exists public.group_threads (
  id         uuid primary key references public.group_messages(id) on delete cascade,
  group_id   uuid not null references public.groups(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  title      text not null default '',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  replies    integer not null default 0,
  closed     boolean not null default false,
  pinned     boolean not null default false
);
create index if not exists group_threads_channel_idx on public.group_threads (channel_id, pinned desc, last_at desc);

create table if not exists public.group_webhooks (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups(id) on delete cascade,
  channel_id   uuid not null references public.channels(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 32),
  token_hash   text not null,
  created_by   uuid references public.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists group_webhooks_group_idx on public.group_webhooks (group_id);

alter table public.group_messages
  add column if not exists thread_id uuid,
  add column if not exists event text not null default '',
  add column if not exists webhook_id uuid references public.group_webhooks(id) on delete set null;
alter table public.group_messages drop constraint if exists group_messages_thread_fkey;
alter table public.group_messages add constraint group_messages_thread_fkey foreign key (thread_id) references public.group_threads(id) on delete cascade;
alter table public.group_messages drop constraint if exists group_messages_event_check;
alter table public.group_messages add constraint group_messages_event_check check (event in ('', 'rejoint', 'epingle'));
create index if not exists group_messages_thread_idx on public.group_messages (thread_id, created_at) where thread_id is not null;
create index if not exists groups_photo_path_idx on public.groups (public.media_path_of(photo_url)) where photo_url <> '';
create index if not exists groups_banner_path_idx on public.groups (public.media_path_of(banner_url)) where banner_url <> '';
create index if not exists group_messages_group_idx on public.group_messages (group_id, created_at desc);

create table if not exists public.group_emojis (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  name       text not null check (name ~ '^[a-z0-9_]{2,24}$'),
  url        text not null check (url ~ '^/api/media/[^[:space:]]+$'),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, name)
);
create index if not exists group_emojis_path_idx on public.group_emojis (public.media_path_of(url));

alter table public.notifications add column if not exists channel_id uuid references public.channels(id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_shape;
alter table public.notifications add constraint notifications_shape check (
     (kind in ('like', 'mention') and post_id is not null)
  or (kind = 'comment' and post_id is not null and comment_id is not null)
  or kind = 'follow'
  or (kind = 'live' and live_id is not null)
  or (kind = 'message' and conversation_id is not null)
  or (kind in ('message', 'mention') and channel_id is not null and link_path is not null and mention_message is not null)
  or (kind in ('moderation', 'appeal') and sanction_id is not null)
  or (kind = 'mention' and code_mention_id is not null and project_id is not null and mention_message is not null)
  or (kind in ('demande', 'reponse') and link_path is not null and mention_message is not null));
-- Une ligne par canal : le nouveau message remplace l'ancien.
create unique index if not exists notifications_channel_uidx on public.notifications (recipient_id, kind, channel_id) where channel_id is not null;

alter table public.group_log drop constraint if exists group_log_action_check;
alter table public.group_log add constraint group_log_action_check check (action in
  ('entree', 'accepte', 'refuse', 'exclu', 'banni', 'debanni', 'role', 'message_supprime', 'reglages',
   'canal_cree', 'canal_change', 'canal_supprime', 'silence', 'parole', 'surnom', 'cede', 'robot'));
alter table public.calls drop constraint if exists calls_scope_check;
alter table public.calls add constraint calls_scope_check check (scope in ('direct', 'group', 'prive', 'vocal'));

-- ── Reprise de l'existant ──
-- L'adhésion est une ligne ; quelques salons anciens n'ont que le tableau.
insert into public.group_members (group_id, user_id, role)
  select g.id, u.id, case when u.id = g.created_by then 'owner' else 'member' end
    from public.groups g join public.users u on u.id = any (g.members) or u.id = g.created_by
   where not exists (select 1 from public.group_bans b where b.group_id = g.id and b.user_id = u.id)
  on conflict do nothing;
-- Un message sans canal se lisait par tout le monde : il rejoint le premier canal de son salon.
update public.group_messages m set channel_id = (select c.id from public.channels c where c.group_id = m.group_id order by c.is_private, c.position, c.created_at limit 1)
 where m.channel_id is null;
update public.channels c set last_at = (select max(m.created_at) from public.group_messages m where m.channel_id = c.id) where c.last_at is null;

-- ── Qui voit, qui écrit ──
create or replace function public.member_can(p_user uuid, p_group uuid, p_right text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.groups g where g.id = p_group and g.created_by = p_user)
      or exists (select 1 from public.group_members m left join public.group_roles r on r.id = m.role_id and r.group_id = m.group_id
                  where m.group_id = p_group and m.user_id = p_user and (m.role in ('owner', 'moderator') or p_right = any (r.rights)));
$$;

create or replace function public.user_sees_channel(p_user uuid, p_channel uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.channels c join public.group_members m on m.group_id = c.group_id and m.user_id = p_user
     where c.id = p_channel and (
       not c.is_private or m.role_id = any (c.allowed_roles)
       or exists (select 1 from public.channel_access a where a.channel_id = c.id and a.user_id = p_user)
       or public.member_can(p_user, c.group_id, 'canaux')));
$$;
create or replace function public.can_see_channel(p_channel uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.user_sees_channel(auth.uid(), p_channel);
$$;

/** Tous mes canaux, calculés une fois par requête. */
create or replace function public.my_channels()
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.group_members m join public.channels c on c.group_id = m.group_id
    left join public.group_roles r on r.id = m.role_id and r.group_id = m.group_id
   where m.user_id = auth.uid() and (
     not c.is_private or m.role in ('owner', 'moderator') or 'canaux' = any (r.rights) or m.role_id = any (c.allowed_roles)
     or exists (select 1 from public.channel_access a where a.channel_id = c.id and a.user_id = m.user_id));
$$;

create or replace function public.can_write_channel(p_channel uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.channels c join public.group_members m on m.group_id = c.group_id and m.user_id = auth.uid()
     where c.id = p_channel and public.user_sees_channel(auth.uid(), c.id)
       and (c.kind <> 'annonces' or public.member_can(auth.uid(), c.group_id, 'annoncer'))
       and (m.quiet_until is null or m.quiet_until <= now() or m.role in ('owner', 'moderator')));
$$;

create or replace function public.owns_image(p_url text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_url = '' or exists (select 1 from public.media_files f where f.path = public.media_path_of(p_url) and f.owner_id = auth.uid() and f.kind = 'image');
$$;

-- ── Règles d'accès ──
alter table public.channel_categories enable row level security;
alter table public.channel_access enable row level security;
alter table public.group_threads enable row level security;
alter table public.group_webhooks enable row level security;
alter table public.group_emojis enable row level security;

drop policy if exists channel_categories_read on public.channel_categories;
create policy channel_categories_read on public.channel_categories for select using (
  public.is_group_member(group_id) or exists (select 1 from public.groups g where g.id = group_id and g.visibility = 'public'));
drop policy if exists channel_categories_insert on public.channel_categories;
create policy channel_categories_insert on public.channel_categories for insert with check (public.group_can(group_id, 'canaux'));
drop policy if exists channel_categories_update on public.channel_categories;
create policy channel_categories_update on public.channel_categories for update using (public.group_can(group_id, 'canaux')) with check (public.group_can(group_id, 'canaux'));
drop policy if exists channel_categories_delete on public.channel_categories;
create policy channel_categories_delete on public.channel_categories for delete using (public.group_can(group_id, 'canaux'));

drop policy if exists channels_read on public.channels;
create policy channels_read on public.channels for select using (
  id = any (array(select public.my_channels()))
  or (not is_private and exists (select 1 from public.groups g where g.id = group_id and g.visibility = 'public')));
drop policy if exists channels_insert on public.channels;
create policy channels_insert on public.channels for insert with check (created_by = (select auth.uid()) and public.group_can(group_id, 'canaux'));
drop policy if exists channels_update on public.channels;
create policy channels_update on public.channels for update using (public.group_can(group_id, 'canaux')) with check (public.group_can(group_id, 'canaux'));
drop policy if exists channels_delete on public.channels;
create policy channels_delete on public.channels for delete using (public.group_can(group_id, 'canaux'));

drop policy if exists channel_access_read on public.channel_access;
create policy channel_access_read on public.channel_access for select using (
  user_id = (select auth.uid()) or exists (select 1 from public.channels c where c.id = channel_id and public.group_can(c.group_id, 'canaux')));

-- Ce que chacun a lu ne se montre que par `channel_reads`, selon son réglage.
drop policy if exists cm_read on public.channel_members;
create policy cm_read on public.channel_members for select using (user_id = (select auth.uid()));
drop policy if exists cm_self on public.channel_members;
drop policy if exists cm_update on public.channel_members;

drop policy if exists gm_read on public.group_messages;
create policy gm_read on public.group_messages for select using (channel_id = any (array(select public.my_channels())));
drop policy if exists gm_insert on public.group_messages;
create policy gm_insert on public.group_messages for insert with check ((select auth.uid()) = author_id and public.can_write_channel(channel_id));
drop policy if exists gm_update on public.group_messages;
create policy gm_update on public.group_messages for update
  using ((select auth.uid()) = author_id and event = '' and poll = '' and webhook_id is null and public.can_write_channel(channel_id))
  with check ((select auth.uid()) = author_id);
drop policy if exists gm_delete on public.group_messages;
create policy gm_delete on public.group_messages for delete using (
  ((select auth.uid()) = author_id and event = '') or (public.group_can(group_id, 'effacer') and public.can_see_channel(channel_id)));
revoke insert, update on public.group_messages from anon, authenticated;
grant insert (id, group_id, channel_id, thread_id, author_id, author_name, author_color, text, reply_to_id, is_code, sticker_id, gif_url, gif_alt,
              media_url, media_type, media_waveform, media_duration_ms, media_name, media_size, forwarded, mentions, poll)
  on public.group_messages to authenticated;
grant update (text, is_code, edited_at, mentions) on public.group_messages to authenticated;

drop policy if exists group_message_pins_read on public.group_message_pins;
create policy group_message_pins_read on public.group_message_pins for select using (channel_id = any (array(select public.my_channels())));
drop policy if exists group_message_pins_insert on public.group_message_pins;
create policy group_message_pins_insert on public.group_message_pins for insert with check (
  public.group_can(group_id, 'epingler') and pinned_by = (select auth.uid()) and public.can_see_channel(channel_id)
  and exists (select 1 from public.group_messages gm where gm.id = message_id and gm.group_id = group_message_pins.group_id and gm.channel_id = group_message_pins.channel_id and gm.event = ''));

drop policy if exists group_threads_read on public.group_threads;
create policy group_threads_read on public.group_threads for select using (channel_id = any (array(select public.my_channels())));
drop policy if exists group_threads_insert on public.group_threads;
create policy group_threads_insert on public.group_threads for insert with check (
  created_by = (select auth.uid()) and public.can_write_channel(channel_id)
  and exists (select 1 from public.group_messages m join public.channels c on c.id = m.channel_id
               where m.id = group_threads.id and m.channel_id = group_threads.channel_id and m.thread_id is null and m.event = ''
                 and (c.kind <> 'forum' or m.author_id = (select auth.uid()))));
drop policy if exists group_threads_update on public.group_threads;
create policy group_threads_update on public.group_threads for update
  using (created_by = (select auth.uid()) or public.group_can(group_id, 'effacer')) with check (created_by = (select auth.uid()) or public.group_can(group_id, 'effacer'));
drop policy if exists group_threads_delete on public.group_threads;
create policy group_threads_delete on public.group_threads for delete using (public.group_can(group_id, 'effacer'));

drop policy if exists group_webhooks_read on public.group_webhooks;
create policy group_webhooks_read on public.group_webhooks for select using (public.group_can(group_id, 'canaux'));
drop policy if exists group_webhooks_delete on public.group_webhooks;
create policy group_webhooks_delete on public.group_webhooks for delete using (public.group_can(group_id, 'canaux'));

drop policy if exists group_emojis_read on public.group_emojis;
create policy group_emojis_read on public.group_emojis for select using ((select auth.uid()) is not null);
drop policy if exists group_emojis_insert on public.group_emojis;
create policy group_emojis_insert on public.group_emojis for insert with check (created_by = (select auth.uid()) and public.group_can(group_id, 'emojis') and public.owns_image(url));
drop policy if exists group_emojis_update on public.group_emojis;
create policy group_emojis_update on public.group_emojis for update using (public.group_can(group_id, 'emojis')) with check (public.group_can(group_id, 'emojis'));
drop policy if exists group_emojis_delete on public.group_emojis;
create policy group_emojis_delete on public.group_emojis for delete using (public.group_can(group_id, 'emojis'));

revoke all on public.channel_categories, public.channel_access, public.group_threads, public.group_webhooks, public.group_emojis from anon, authenticated;
grant select, insert, update, delete on public.channel_categories to authenticated;
grant select on public.channel_access to authenticated;
grant select, insert, delete on public.group_threads to authenticated;
grant update (title, closed, pinned) on public.group_threads to authenticated;
grant select (id, group_id, channel_id, name, created_by, created_at, last_used_at), delete on public.group_webhooks to authenticated;
grant select, insert, delete on public.group_emojis to authenticated;
grant update (name) on public.group_emojis to authenticated;
grant select on public.channel_categories to anon;
revoke insert, update, delete on public.channel_members from anon, authenticated;
grant all on public.channel_categories, public.channel_access, public.group_threads, public.group_webhooks, public.group_emojis to service_role;

-- ── Un message de salon, de l'écriture à la cloche ──
create or replace function public.shape_group_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_channel public.channels; v_thread public.group_threads;
begin
  select * into v_channel from public.channels where id = new.channel_id;
  if v_channel.id is null then raise exception 'canal introuvable' using errcode = '42501'; end if;
  new.group_id := v_channel.group_id;
  if auth.uid() is not null and new.event = '' then new.created_at := clock_timestamp(); end if;
  if new.webhook_id is null then
    select coalesce(nullif(btrim(m.nickname), ''), nullif(btrim(u.prenom), ''), u.pseudo, ''), coalesce(u.avatar_color, new.author_color)
      into new.author_name, new.author_color
      from public.users u left join public.group_members m on m.user_id = u.id and m.group_id = new.group_id where u.id = new.author_id;
    new.author_name := coalesce(new.author_name, '');
  end if;
  if new.reply_to_id is not null and not exists (select 1 from public.group_messages p where p.id = new.reply_to_id and p.channel_id = new.channel_id) then
    new.reply_to_id := null;
  end if;
  if new.thread_id is not null then
    select * into v_thread from public.group_threads where id = new.thread_id and channel_id = new.channel_id;
    if v_thread.id is null then raise exception 'ce fil n''existe plus' using errcode = 'P0002'; end if;
    if v_thread.closed and not public.member_can(new.author_id, new.group_id, 'effacer') then raise exception 'ce fil est fermé' using errcode = 'P0001'; end if;
  end if;
  if cardinality(new.mentions) > 0 then
    -- Prévenir beaucoup de monde d'un coup demande le droit d'annoncer.
    if cardinality(new.mentions) > 8 and not public.member_can(new.author_id, new.group_id, 'annoncer') then
      new.mentions := '{}';
    else
      new.mentions := coalesce((select array_agg(distinct one) from unnest(new.mentions) one where one <> new.author_id and public.user_sees_channel(one, new.channel_id)), '{}');
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists shape_group_message on public.group_messages;
create trigger shape_group_message before insert on public.group_messages for each row execute function public.shape_group_message();

create or replace function public.keep_channel_pace()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_slow integer; v_group uuid; v_last timestamptz;
begin
  if new.channel_id is null or new.event <> '' or new.webhook_id is not null then return new; end if;
  select slow_s, group_id into v_slow, v_group from public.channels where id = new.channel_id;
  if v_group is distinct from new.group_id then
    raise exception 'ce canal est dans un autre salon' using errcode = '42501';
  end if;
  if coalesce(v_slow, 0) = 0 or auth.uid() is null or public.group_can(v_group, 'effacer') then return new; end if;
  -- Une seule écriture dit oui ou non : deux envois au même instant n'en laissent passer qu'un.
  insert into public.channel_pace as p (channel_id, user_id, last_at) values (new.channel_id, new.author_id, clock_timestamp())
    on conflict (channel_id, user_id) do update set last_at = excluded.last_at
      where p.last_at <= excluded.last_at - make_interval(secs => v_slow);
  if not found then
    select last_at into v_last from public.channel_pace where channel_id = new.channel_id and user_id = new.author_id;
    raise exception 'mode lent : encore % s', greatest(1, ceil(extract(epoch from v_last + make_interval(secs => v_slow) - clock_timestamp())))::integer
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

/** Qui un message prévient, et comment : « mention » passe avant « message ». */
create or replace function public.group_message_audience(p_message uuid)
returns table (user_id uuid, kind text) language sql stable security definer set search_path = public, pg_temp as $$
  with msg as (select * from public.group_messages where id = p_message),
  named as (
    select unnest(mentions) as id from msg
    union select p.author_id from msg join public.group_messages p on p.id = msg.reply_to_id
    union select t.created_by from msg join public.group_threads t on t.id = msg.thread_id
    union select r.author_id from msg join public.group_messages r on r.id = msg.thread_id
    union select o.author_id from msg join public.group_messages o on o.thread_id = msg.thread_id and o.webhook_id is null)
  select m.user_id, case when n.id is not null then 'mention' else 'message' end
    from msg join public.group_members m on m.group_id = msg.group_id join public.groups g on g.id = msg.group_id
    left join public.channel_members c on c.channel_id = msg.channel_id and c.user_id = m.user_id
    left join named n on n.id = m.user_id
    cross join lateral (select coalesce(nullif(c.notify_level, ''), nullif(m.notify_level, ''), g.default_notify) as level) l
   where msg.event = '' and m.user_id <> msg.author_id and l.level <> 'rien'
     and (n.id is not null or (l.level = 'tout' and msg.thread_id is null))
     and coalesce(m.muted_until, '-infinity') < now() and coalesce(c.muted_until, '-infinity') < now()
     and public.user_sees_channel(m.user_id, msg.channel_id)
     and not exists (select 1 from public.user_blocks b where b.blocker_id = m.user_id and b.blocked_id = msg.author_id)
   limit 1000;
$$;

create or replace function public.after_group_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_channel public.channels; v_group text;
begin
  update public.channels set last_at = greatest(coalesce(last_at, new.created_at), new.created_at) where id = new.channel_id and new.thread_id is null returning * into v_channel;
  if new.thread_id is not null then
    update public.group_threads set replies = replies + 1, last_at = greatest(last_at, new.created_at) where id = new.thread_id;
    select * into v_channel from public.channels where id = new.channel_id;
  end if;
  if new.event <> '' then return null; end if;
  if new.webhook_id is null then
    insert into public.channel_members (channel_id, user_id, last_read_at) values (new.channel_id, new.author_id, new.created_at)
      on conflict (channel_id, user_id) do update set last_read_at = greatest(channel_members.last_read_at, excluded.last_read_at);
  end if;
  select name into v_group from public.groups where id = new.group_id;
  insert into public.notifications as n (recipient_id, actor_id, kind, channel_id, mention_message, link_path)
    select a.user_id, new.author_id, a.kind, new.channel_id,
           left(case when a.kind = 'mention' then 't''a répondu ou cité dans #' else 'a écrit dans #' end || coalesce(nullif(v_channel.name, ''), v_channel.slug) || ', ' || v_group, 200),
           '/groups/' || new.group_id || '?c=' || v_channel.slug || case when a.kind = 'mention' then coalesce('&fil=' || new.thread_id, '') || '&m=' || new.id else '' end
      from public.group_message_audience(new.id) a
    on conflict (recipient_id, kind, channel_id) where channel_id is not null
      do update set actor_id = excluded.actor_id, mention_message = excluded.mention_message, link_path = excluded.link_path, created_at = now(), read_at = null, push_sent_at = null;
  return null;
end;
$$;
drop trigger if exists after_group_message on public.group_messages;
create trigger after_group_message after insert on public.group_messages for each row execute function public.after_group_message();

create or replace function public.after_group_message_gone()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.thread_id is not null then update public.group_threads set replies = greatest(0, replies - 1) where id = old.thread_id; end if;
  delete from public.message_reactions where target_type = 'group_message' and target_id = old.id;
  delete from public.message_votes where target_type = 'group_message' and target_id = old.id;
  return null;
end;
$$;
drop trigger if exists after_group_message_gone on public.group_messages;
create trigger after_group_message_gone after delete on public.group_messages for each row execute function public.after_group_message_gone();

/** Ce que l'auteur d'un fil ne choisit pas. */
create or replace function public.shape_group_thread()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    select m.group_id into new.group_id from public.group_messages m where m.id = new.id;
    new.created_at := now(); new.last_at := now(); new.replies := 0; new.closed := false; new.pinned := false;
  elsif new.pinned is distinct from old.pinned and auth.uid() is not null and not public.group_can(old.group_id, 'epingler') then
    raise exception 'réservé à l''équipe du salon' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists shape_group_thread on public.group_threads;
create trigger shape_group_thread before insert or update of title, closed, pinned on public.group_threads for each row execute function public.shape_group_thread();

/** Dire bonjour à qui arrive, si le salon l'a choisi. */
create or replace function public.welcome_group_member()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_channel uuid;
begin
  select welcome_channel into v_channel from public.groups where id = new.group_id;
  if v_channel is null or new.role = 'owner' then return null; end if;
  begin
    insert into public.group_messages (group_id, channel_id, author_id, text, event) values (new.group_id, v_channel, new.user_id, '', 'rejoint');
  exception when others then null; -- une annonce manquée n'empêche pas d'entrer
  end;
  return null;
end;
$$;
drop trigger if exists welcome_group_member on public.group_members;
create trigger welcome_group_member after insert on public.group_members for each row execute function public.welcome_group_member();

create or replace function public.tell_group_pin()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null then
    insert into public.group_messages (group_id, channel_id, author_id, text, event, reply_to_id) values (new.group_id, new.channel_id, new.pinned_by, '', 'epingle', new.message_id);
  end if;
  return null;
end;
$$;
drop trigger if exists tell_group_pin on public.group_message_pins;
create trigger tell_group_pin after insert on public.group_message_pins for each row execute function public.tell_group_pin();

/** Qui quitte un salon perd ses accès particuliers et ses notifications. */
create or replace function public.forget_group_member()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.channel_access a using public.channels c where c.id = a.channel_id and c.group_id = old.group_id and a.user_id = old.user_id;
  delete from public.channel_members m using public.channels c where c.id = m.channel_id and c.group_id = old.group_id and m.user_id = old.user_id;
  delete from public.notifications n using public.channels c where c.id = n.channel_id and c.group_id = old.group_id and n.recipient_id = old.user_id;
  update public.groups set members = array_remove(members, old.user_id) where id = old.group_id and old.user_id = any (members);
  return null;
end;
$$;
drop trigger if exists forget_group_member on public.group_members;
create trigger forget_group_member after delete on public.group_members for each row execute function public.forget_group_member();

/** Un salon dont le créateur part revient au plus ancien modérateur, sinon au plus ancien membre. */
create or replace function public.pass_group_on()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select m.user_id into new.created_by from public.group_members m
   where m.group_id = new.id and m.user_id <> old.created_by order by (m.role = 'moderator') desc, m.joined_at asc limit 1;
  if new.created_by is not null then update public.group_members set role = 'owner', role_id = null where group_id = new.id and user_id = new.created_by; end if;
  return new;
end;
$$;
drop trigger if exists pass_group_on on public.groups;
create trigger pass_group_on before update of created_by on public.groups for each row when (old.created_by is not null and new.created_by is null) execute function public.pass_group_on();

create or replace function public.keep_group_look()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return new; end if;
  if (tg_op = 'INSERT' or new.photo_url is distinct from old.photo_url) and not public.owns_image(new.photo_url) then new.photo_url := ''; end if;
  if (tg_op = 'INSERT' or new.banner_url is distinct from old.banner_url) and not public.owns_image(new.banner_url) then new.banner_url := ''; end if;
  if new.welcome_channel is not null and not exists (select 1 from public.channels c where c.id = new.welcome_channel and c.group_id = new.id) then new.welcome_channel := null; end if;
  return new;
end;
$$;
drop trigger if exists keep_group_look on public.groups;
create trigger keep_group_look before insert or update on public.groups for each row execute function public.keep_group_look();

/** Bornes et journal des canaux. */
create or replace function public.keep_channels()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_name text := coalesce(nullif(coalesce(new.name, old.name), ''), new.slug, old.slug);
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.groups where id = old.group_id) then
      if v_me is not null and not exists (select 1 from public.channels where group_id = old.group_id and id <> old.id and kind = 'texte') then
        raise exception 'un salon garde au moins un canal de texte' using errcode = 'P0001';
      end if;
      if v_me is not null then insert into public.group_log (group_id, actor_id, action, detail) values (old.group_id, v_me, 'canal_supprime', left(v_name, 200)); end if;
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.channels where group_id = new.group_id) >= 100 then raise exception 'cent canaux au plus' using errcode = 'P0001'; end if;
    if v_me is not null then insert into public.group_log (group_id, actor_id, action, detail) values (new.group_id, v_me, 'canal_cree', left(v_name, 200)); end if;
  else
    if new.group_id <> old.group_id then raise exception 'un canal reste dans son salon' using errcode = '42501'; end if;
    if v_me is not null and (old.name, old.topic, old.is_private, old.kind, old.slow_s) is distinct from (new.name, new.topic, new.is_private, new.kind, new.slow_s) then
      insert into public.group_log (group_id, actor_id, action, detail) values (new.group_id, v_me, 'canal_change', left(v_name, 200));
    end if;
  end if;
  new.allowed_roles := coalesce((select array_agg(r.id) from public.group_roles r where r.group_id = new.group_id and r.id = any (new.allowed_roles)), '{}');
  return new;
end;
$$;
drop trigger if exists keep_channels on public.channels;
create trigger keep_channels before insert or delete or update of name, topic, is_private, kind, slow_s, allowed_roles, group_id on public.channels for each row execute function public.keep_channels();

create or replace function public.cap_group_extras()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_max integer := tg_argv[0]::integer; v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name), hashtext(new.group_id::text));
  execute format('select count(*) from public.%I where group_id = $1', tg_table_name) into v_count using new.group_id;
  if v_count >= v_max then raise exception '% au plus', v_max using errcode = 'P0001'; end if;
  return new;
end;
$$;
drop trigger if exists cap_group_extras on public.group_emojis;
create trigger cap_group_extras before insert on public.group_emojis for each row execute function public.cap_group_extras('100');
drop trigger if exists cap_group_extras on public.channel_categories;
create trigger cap_group_extras before insert on public.channel_categories for each row execute function public.cap_group_extras('30');
drop trigger if exists cap_group_extras on public.group_webhooks;
create trigger cap_group_extras before insert on public.group_webhooks for each row execute function public.cap_group_extras('10');

-- ── Ce que l'écran demande ──
/** Mes salons d'un coup d'œil : non lu, cité, sourdine. */
create or replace function public.my_groups()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.group_id, 'role', m.role, 'muted_until', m.muted_until, 'notify_level', m.notify_level,
           'last_at', (select max(c.last_at) from public.channels c where c.group_id = m.group_id and public.user_sees_channel(m.user_id, c.id)),
           'unread', exists (select 1 from public.channels c left join public.channel_members r on r.channel_id = c.id and r.user_id = m.user_id
                              where c.group_id = m.group_id and c.last_at > coalesce(r.last_read_at, m.joined_at)
                                and coalesce(r.muted_until, '-infinity') < now() and public.user_sees_channel(m.user_id, c.id)),
           'mentions', (select count(*) from public.notifications n join public.channels c on c.id = n.channel_id
                         where c.group_id = m.group_id and n.recipient_id = m.user_id and n.kind = 'mention' and n.read_at is null))), '[]'::jsonb)
    from public.group_members m where m.user_id = auth.uid();
$$;

/** Un salon : ce que j'ai à lire dans chaque canal, et qui parle en vocal. */
create or replace function public.group_board(p_group uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'read_at', coalesce(r.last_read_at, m.joined_at), 'notify_level', coalesce(r.notify_level, ''), 'muted_until', r.muted_until,
           'unread', (select count(*) from (select 1 from public.group_messages g where g.channel_id = c.id and g.thread_id is null and g.event = '' and g.author_id <> m.user_id
                                               and g.created_at > coalesce(r.last_read_at, m.joined_at) limit 100) few),
           'mentions', (select count(*) from (select 1 from public.group_messages g where g.channel_id = c.id and g.created_at > coalesce(r.last_read_at, m.joined_at)
                                                 and m.user_id = any (g.mentions) limit 100) few),
           'voices', case when c.kind = 'vocal' then (
               select coalesce(jsonb_agg(p.user_id order by p.joined_at), '[]'::jsonb) from public.calls k join public.call_participants p on p.call_id = k.id and p.state = 'joined'
                 join public.user_presence s on s.user_id = p.user_id and s.seen_at > now() - interval '4 minutes'
                where k.scope = 'vocal' and k.context_id = c.id::text and k.status = 'active') else '[]'::jsonb end)), '[]'::jsonb)
    from public.group_members m join public.channels c on c.group_id = m.group_id
    left join public.channel_members r on r.channel_id = c.id and r.user_id = m.user_id
   where m.group_id = p_group and m.user_id = auth.uid() and public.user_sees_channel(m.user_id, c.id);
$$;

create or replace function public.read_channel(p_channel uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.can_see_channel(p_channel) then return; end if;
  insert into public.channel_members (channel_id, user_id, last_read_at) values (p_channel, auth.uid(), now())
    on conflict (channel_id, user_id) do update set last_read_at = now();
  update public.notifications set read_at = now() where recipient_id = auth.uid() and channel_id = p_channel and read_at is null;
end;
$$;

/** Reprendre plus tard : le canal redevient non lu à partir de ce message. */
create or replace function public.unread_channel(p_channel uuid, p_message uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.can_see_channel(p_channel) then return; end if;
  insert into public.channel_members (channel_id, user_id, last_read_at)
    select p_channel, auth.uid(), g.created_at - interval '1 millisecond' from public.group_messages g where g.id = p_message and g.channel_id = p_channel
    on conflict (channel_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

create or replace function public.read_group(p_group uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.channel_members (channel_id, user_id, last_read_at)
    select c.id, auth.uid(), now() from public.channels c where c.group_id = p_group and public.can_see_channel(c.id)
    on conflict (channel_id, user_id) do update set last_read_at = now();
  update public.notifications n set read_at = now() from public.channels c
   where c.id = n.channel_id and c.group_id = p_group and n.recipient_id = auth.uid() and n.read_at is null;
$$;

create or replace function public.channel_reads(p_channel uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when not public.can_see_channel(p_channel) then '[]'::jsonb else (
    select coalesce(jsonb_agg(jsonb_build_object('user_id', r.user_id, 'at', r.last_read_at)), '[]'::jsonb)
      from public.channel_members r left join public.user_safety_settings s on s.user_id = r.user_id
     where r.channel_id = p_channel and r.last_read_at is not null and coalesce(s.read_receipts, true)) end;
$$;

create or replace function public.set_group_notify(p_group uuid, p_level text, p_until timestamptz default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.group_members set notify_level = p_level, muted_until = p_until where group_id = p_group and user_id = auth.uid();
$$;
create or replace function public.set_channel_notify(p_channel uuid, p_level text, p_until timestamptz default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.can_see_channel(p_channel) then raise exception 'canal introuvable' using errcode = '42501'; end if;
  insert into public.channel_members (channel_id, user_id, notify_level, muted_until, last_read_at) values (p_channel, auth.uid(), p_level, p_until, now())
    on conflict (channel_id, user_id) do update set notify_level = excluded.notify_level, muted_until = excluded.muted_until;
end;
$$;

-- ── Tenir un salon ──
create or replace function public.create_group(p_name text, p_about text, p_category text, p_visibility text, p_model text default 'simple', p_photo text default '')
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_group uuid; v_category uuid; v_welcome uuid; v_block jsonb; v_channel jsonb; v_blocks jsonb; i integer := 0; j integer := 0;
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'le nom fait entre 2 et 60 caractères' using errcode = 'P0001'; end if;
  if (select count(*) from public.groups where created_by = v_me and created_at > now() - interval '1 day') >= 10 then raise exception 'dix salons par jour au plus' using errcode = 'P0001'; end if;
  insert into public.groups (name, description, category, visibility, created_by, members, member_count, photo_url)
    values (btrim(p_name), left(btrim(coalesce(p_about, '')), 200), left(coalesce(nullif(btrim(p_category), ''), 'Groupe'), 40), p_visibility, v_me, array[v_me], 1,
            case when public.owns_image(coalesce(p_photo, '')) then coalesce(p_photo, '') else '' end) returning id into v_group;
  insert into public.group_members (group_id, user_id, role) values (v_group, v_me, 'owner') on conflict do nothing;
  v_blocks := case p_model
    when 'classe' then '[{"n":"Infos","c":[["annonces","annonces","Dates et consignes."],["général","texte","Pour se présenter et parler de tout."]]},{"n":"Travail","c":[["entraide","forum","Une question par sujet."],["ressources","texte","Liens, fiches et corrigés."]]},{"n":"Vocal","c":[["salle d''étude","vocal",""]]}]'
    when 'projet' then '[{"n":"Projet","c":[["général","texte","Ce qui se passe cette semaine."],["décisions","annonces","Ce qui est tranché."]]},{"n":"Technique","c":[["code","texte","Revues et questions de code."],["bugs","forum","Un sujet par bug."]]},{"n":"Vocal","c":[["point du jour","vocal",""]]}]'
    when 'communaute' then '[{"n":"Accueil","c":[["règles et annonces","annonces","À lire en arrivant."],["présentations","texte","Dis qui tu es et ce que tu apprends."]]},{"n":"Discussions","c":[["général","texte","Parler de tout."],["entraide","forum","Pose ta question."],["projets","texte","Montre ce que tu construis."]]},{"n":"Vocal","c":[["le comptoir","vocal",""]]}]'
    else '[{"n":"","c":[["général","texte","La discussion principale."]]}]' end::jsonb;
  for v_block in select * from jsonb_array_elements(v_blocks) loop
    v_category := null; i := i + 1;
    if v_block ->> 'n' <> '' then insert into public.channel_categories (group_id, name, position) values (v_group, v_block ->> 'n', i) returning id into v_category; end if;
    for v_channel in select * from jsonb_array_elements(v_block -> 'c') loop
      j := j + 1;
      insert into public.channels (group_id, slug, name, topic, position, kind, category_id, created_by)
        values (v_group, regexp_replace(translate(lower(v_channel ->> 0), 'éèêàùîôç''', 'eeeauioc '), '[^a-z0-9]+', '-', 'g'), v_channel ->> 0, v_channel ->> 2, j, v_channel ->> 1, v_category, v_me);
    end loop;
  end loop;
  select id into v_welcome from public.channels where group_id = v_group and kind = 'texte' order by position limit 1;
  update public.groups set welcome_channel = v_welcome where id = v_group;
  delete from public.group_log where group_id = v_group;
  return v_group;
end;
$$;

create or replace function public.save_channel_access(p_channel uuid, p_private boolean, p_roles uuid[], p_people uuid[])
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_group uuid;
begin
  select group_id into v_group from public.channels where id = p_channel;
  if v_group is null or not public.group_can(v_group, 'canaux') then raise exception 'réservé à l''équipe du salon' using errcode = '42501'; end if;
  update public.channels set is_private = p_private, allowed_roles = coalesce(p_roles, '{}') where id = p_channel;
  delete from public.channel_access where channel_id = p_channel and user_id <> all (coalesce(p_people, '{}'));
  insert into public.channel_access (channel_id, user_id)
    select p_channel, m.user_id from public.group_members m where m.group_id = v_group and m.user_id = any (coalesce(p_people, '{}')) on conflict do nothing;
  delete from public.notifications n where n.channel_id = p_channel and not public.user_sees_channel(n.recipient_id, p_channel);
end;
$$;

/** L'ordre des catégories et des canaux, tel que l'écran l'a rangé. */
create or replace function public.arrange_channels(p_group uuid, p_order jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.group_can(p_group, 'canaux') then raise exception 'réservé à l''équipe du salon' using errcode = '42501'; end if;
  update public.channel_categories c set position = o.position from jsonb_to_recordset(p_order -> 'categories') as o(id uuid, position integer) where c.id = o.id and c.group_id = p_group;
  update public.channels c set position = o.position, category_id = o.category_id
    from jsonb_to_recordset(p_order -> 'channels') as o(id uuid, position integer, category_id uuid)
   where c.id = o.id and c.group_id = p_group and (o.category_id is null or exists (select 1 from public.channel_categories k where k.id = o.category_id and k.group_id = p_group));
end;
$$;

create or replace function public.set_group_nickname(p_group uuid, p_user uuid, p_name text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user <> auth.uid() and not public.keeps_group(p_group) then raise exception 'réservé à l''équipe du salon' using errcode = '42501'; end if;
  update public.group_members set nickname = left(btrim(coalesce(p_name, '')), 32) where group_id = p_group and user_id = p_user;
  if found and p_user <> auth.uid() then insert into public.group_log (group_id, actor_id, target_id, action, detail) values (p_group, auth.uid(), p_user, 'surnom', left(btrim(coalesce(p_name, '')), 32)); end if;
end;
$$;

/** Retirer la parole un moment, sans exclure. Zéro minute la rend. */
create or replace function public.silence_group_member(p_group uuid, p_user uuid, p_minutes integer)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.group_can(p_group, 'exclure') or p_user = auth.uid() or public.member_can(p_user, p_group, 'exclure') then raise exception 'refusé' using errcode = '42501'; end if;
  update public.group_members set quiet_until = case when p_minutes > 0 then now() + make_interval(mins => least(p_minutes, 40320)) end where group_id = p_group and user_id = p_user;
  if found then
    insert into public.group_log (group_id, actor_id, target_id, action, detail) values (p_group, auth.uid(), p_user, case when p_minutes > 0 then 'silence' else 'parole' end, case when p_minutes > 0 then p_minutes::text else '' end);
  end if;
end;
$$;

create or replace function public.give_group(p_group uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.groups where id = p_group and created_by = auth.uid()) then raise exception 'réservé au propriétaire' using errcode = '42501'; end if;
  if p_user = auth.uid() or not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user) then raise exception 'cette personne n''est pas dans le salon' using errcode = 'P0002'; end if;
  update public.groups set created_by = p_user where id = p_group;
  update public.group_members set role = 'moderator' where group_id = p_group and user_id = auth.uid();
  update public.group_members set role = 'owner', role_id = null where group_id = p_group and user_id = p_user;
  insert into public.group_log (group_id, actor_id, target_id, action) values (p_group, auth.uid(), p_user, 'cede');
end;
$$;

/** L'adresse d'un robot : le jeton n'est rendu qu'ici, la base n'en garde que l'empreinte. */
create or replace function public.create_channel_webhook(p_channel uuid, p_name text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_group uuid; v_id uuid; v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select group_id into v_group from public.channels where id = p_channel and kind <> 'vocal';
  if v_group is null or not public.group_can(v_group, 'canaux') then raise exception 'réservé à l''équipe du salon' using errcode = '42501'; end if;
  insert into public.group_webhooks (group_id, channel_id, name, token_hash, created_by)
    values (v_group, p_channel, left(btrim(p_name), 32), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid()) returning id into v_id;
  insert into public.group_log (group_id, actor_id, action, detail) values (v_group, auth.uid(), 'robot', left(btrim(p_name), 32));
  return jsonb_build_object('id', v_id, 'token', v_token);
end;
$$;

create or replace function public.group_stats(p_group uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when not public.is_group_member(p_group) then null else (
    with said as (select m.* from public.group_messages m where m.group_id = p_group and m.event = '' and m.created_at > current_date - 30 and m.channel_id = any (array(select public.my_channels())))
    select jsonb_build_object(
      'members', (select count(*) from public.group_members where group_id = p_group),
      'joined', (select count(*) from public.group_members where group_id = p_group and joined_at > now() - interval '30 days'),
      'messages', (select count(*) from said),
      'writers', (select count(distinct author_id) from said),
      'days', (select jsonb_agg(coalesce(n.c, 0) order by d.day) from generate_series(current_date - 29, current_date, interval '1 day') d(day)
                left join (select created_at::date as day, count(*) as c from said group by 1) n on n.day = d.day::date),
      'channels', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'messages', c.n) order by c.n desc), '[]'::jsonb)
                     from (select ch.name, count(m.id) as n from public.channels ch join said m on m.channel_id = ch.id group by ch.id, ch.name order by n desc limit 5) c),
      'top', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url, 'messages', t.n) order by t.n desc), '[]'::jsonb)
                from (select author_id, count(*) as n from said where webhook_id is null group by 1 order by n desc limit 5) t join public.users u on u.id = t.author_id))) end;
$$;

create or replace function public.vote_message(p_type text, p_message uuid, p_choice integer, p_on boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_poll text; v_closed timestamptz;
begin
  if p_type = 'direct_message' then
    select d.poll, d.poll_closed_at into v_poll, v_closed from public.direct_messages d where d.id = p_message and public.in_conversation(d.conversation_id);
  else
    select g.poll, g.poll_closed_at into v_poll, v_closed from public.group_messages g where g.id = p_message and public.can_see_channel(g.channel_id);
  end if;
  if coalesce(v_poll, '') = '' then raise exception 'sondage introuvable' using errcode = 'P0002'; end if;
  if v_closed is not null then raise exception 'ce sondage est terminé' using errcode = 'P0001'; end if;
  if v_poll = 'un' or not p_on then
    delete from public.message_votes where target_type = p_type and target_id = p_message and user_id = auth.uid() and (v_poll = 'un' or choice = p_choice);
  end if;
  if p_on then
    insert into public.message_votes (target_type, target_id, user_id, choice) values (p_type, p_message, auth.uid(), p_choice) on conflict do nothing;
  end if;
end;
$$;

-- ── Fichiers et direct ──
CREATE OR REPLACE FUNCTION public.can_read_media_file(target_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not public.media_file_is_private(target_path)
      or exists (
           select 1 from public.media_files mf
            where mf.path = target_path
              and mf.owner_id = auth.uid()
         )
      or exists (
           select 1
             from public.stories s
             join public.media_files mf
               on mf.path = target_path
              and mf.owner_id = s.author_id
            where s.media_url <> ''
              and public.media_path_of(s.media_url) = target_path
              and s.expires_at > now()
              and (
                s.audience = 'public'
                or s.author_id = auth.uid()
                or (
                  s.audience = 'followers'
                  and exists (
                    select 1
                      from public.follows f
                     where f.followee_id = s.author_id
                       and f.follower_id = auth.uid()
                  )
                )
              )
         )
      or exists (
           select 1
             from public.posts p
             join public.follows f
               on f.followee_id = p.author_id
              and f.follower_id = auth.uid()
            where p.media_url <> ''
              and public.media_path_of(p.media_url) = target_path
              and p.visibility <> 'prive'
         )
      or exists (
           select 1
             from public.direct_messages dm
             join public.conversations c on c.id = dm.conversation_id
            where dm.media_url <> ''
              and public.media_path_of(dm.media_url) = target_path
              and auth.uid() = any(c.participants)
         )
      or exists (
           select 1
             from public.group_messages gm
            where gm.media_url <> ''
              and public.media_path_of(gm.media_url) = target_path
              and public.can_see_channel(gm.channel_id)
         );
$function$;

CREATE OR REPLACE FUNCTION public.note_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  r record;
  k jsonb;
  s text[];
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_table_name = 'posts' then
    k := jsonb_build_object('id', r.id); s := array[r.community_id::text];
  elsif tg_table_name = 'direct_messages' then
    k := jsonb_build_object('id', r.id); s := array[r.conversation_id];
  elsif tg_table_name = 'conversations' then
    -- Qui vient d'être retiré doit aussi l'apprendre.
    k := jsonb_build_object('id', r.id);
    s := case when tg_op = 'UPDATE' then (old.participants || new.participants)::text[] else r.participants::text[] end;
  elsif tg_table_name = 'conversation_members' then
    k := jsonb_build_object('conversation_id', r.conversation_id, 'user_id', r.user_id); s := array[r.conversation_id];
  elsif tg_table_name = 'group_messages' then
    k := jsonb_build_object('id', r.id); s := array[r.group_id::text, r.channel_id::text];
  elsif tg_table_name = 'group_message_pins' then
    k := jsonb_build_object('channel_id', r.channel_id, 'message_id', r.message_id);
    s := array[r.group_id::text, r.channel_id::text];
  elsif tg_table_name = 'group_threads' then
    k := jsonb_build_object('id', r.id); s := array[r.group_id::text, r.channel_id::text];
  elsif tg_table_name = 'channels' then
    k := jsonb_build_object('id', r.id); s := array[r.group_id::text];
  elsif tg_table_name = 'stories' then
    k := jsonb_build_object('id', r.id); s := array[r.author_id::text];
  elsif tg_table_name = 'community_members' then
    k := jsonb_build_object('community_id', r.community_id, 'user_id', r.user_id); s := array[r.community_id::text];
  elsif tg_table_name = 'community_pinned_posts' then
    k := jsonb_build_object('community_id', r.community_id, 'post_id', r.post_id); s := array[r.community_id::text];
  elsif tg_table_name = 'project_sessions' then
    k := jsonb_build_object('project_id', r.project_id, 'user_id', r.user_id); s := array[r.project_id::text];
  elsif tg_table_name = 'git_files' then
    k := jsonb_build_object('project_id', r.project_id, 'branch', r.branch, 'path', r.path); s := array[r.project_id::text];
  elsif tg_table_name = 'call_participants' then
    k := jsonb_build_object('call_id', r.call_id, 'user_id', r.user_id); s := array[r.call_id::text];
  elsif tg_table_name = 'calls' then
    k := jsonb_build_object('id', r.id); s := array[r.id::text];
  elsif tg_table_name = 'call_signals' then
    k := jsonb_build_object('id', r.id); s := array[r.to_user::text];
  else
    return null;
  end if;
  insert into public.change_log (tbl, op, row_key, scopes)
  values (tg_table_name, left(tg_op, 1)::"char", k, array_remove(s, null));
  return null;
end;
$function$;


create or replace function public.media_shown_openly(target_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts p
      left join public.users u on u.id = p.author_id
     where p.media_url <> ''
       and public.media_path_of(p.media_url) = target_path
       and p.visibility = 'public'
       and not coalesce(u.is_private, false)
  ) or exists (select 1 from public.groups g where g.photo_url <> '' and public.media_path_of(g.photo_url) = target_path)
    or exists (select 1 from public.groups g where g.banner_url <> '' and public.media_path_of(g.banner_url) = target_path)
    or exists (select 1 from public.group_emojis e where public.media_path_of(e.url) = target_path);
$$;

drop trigger if exists zz_note_change on public.group_threads;
create trigger zz_note_change after insert or delete or update on public.group_threads for each row execute function public.note_change();
drop trigger if exists zz_note_change on public.channels;
create trigger zz_note_change after insert or delete or update of name, topic, position, category_id, kind, is_private, allowed_roles, slow_s on public.channels for each row execute function public.note_change();

-- ── Qui peut appeler ces fonctions ──
do $$
declare f text;
begin
  foreach f in array array[
    'can_see_channel(uuid)', 'my_channels()', 'can_write_channel(uuid)', 'owns_image(text)', 'my_groups()', 'group_board(uuid)', 'read_channel(uuid)', 'unread_channel(uuid, uuid)', 'read_group(uuid)',
    'channel_reads(uuid)', 'set_group_notify(uuid, text, timestamptz)', 'set_channel_notify(uuid, text, timestamptz)', 'create_group(text, text, text, text, text, text)',
    'save_channel_access(uuid, boolean, uuid[], uuid[])', 'arrange_channels(uuid, jsonb)', 'set_group_nickname(uuid, uuid, text)', 'silence_group_member(uuid, uuid, integer)',
    'give_group(uuid, uuid)', 'create_channel_webhook(uuid, text)'
  ] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  foreach f in array array['member_can(uuid, uuid, text)', 'user_sees_channel(uuid, uuid)', 'group_message_audience(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  -- Les règles d'accès les évaluent aussi pour un visiteur, qui ne voit rien.
  foreach f in array array['can_see_channel(uuid)', 'my_channels()', 'can_write_channel(uuid)', 'owns_image(text)'] loop
    execute 'grant execute on function public.' || f || ' to anon';
  end loop;
end $$;

comment on column public.channels.kind is 'texte ; annonces : seule l''équipe écrit ; vocal : on y entre pour parler ; forum : un sujet par question.';
comment on column public.group_messages.thread_id is 'Le fil où ce message a été écrit ; vide dans le canal.';
comment on column public.group_members.quiet_until is 'Jusqu''à quand cette personne ne peut pas écrire.';
comment on table public.channel_access is 'Les personnes ajoutées à un canal privé, en plus des rôles.';
