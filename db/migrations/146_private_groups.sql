-- ============================================================
--  DEVNET — migration 146 : groupes de messages et vie des messages
--
--   1. Une conversation peut réunir jusqu'à cent personnes : nom, photo,
--      description, administrateurs, lien d'invitation, réglages.
--   2. Un message peut être supprimé pour tous ou pour soi, disparaître après
--      un délai, être épinglé pour la conversation, porter un fichier ou un
--      sondage, citer des personnes.
--   3. « Lu » s'affiche enfin : la policy de lecture ne montrait à chacun que
--      sa propre ligne.
--   4. Confidentialité : accusés de lecture, saisie, dernière connexion, qui
--      peut m'ajouter ou m'appeler, durée par défaut.
--
--  Corrigé au passage :
--   · un participant pouvait réécrire la liste des participants ;
--   · on pouvait écrire dans une conversation dont on n'est pas membre, et
--     sous le nom de quelqu'un d'autre ;
--   · les réactions se lisaient et se posaient sur n'importe quel message ;
--   · transférer la photo d'un autre était refusé ;
--   · un fichier de message supprimé devenait lisible par son adresse.
--
--  Retour arrière : supprimer les fonctions, tables et colonnes ajoutées ici,
--  puis reprendre les policies de 004, 017, 018 et 104 et les fonctions
--  `note_change` (133), `notify_direct_message`, `quiet_places` (127),
--  `enforce_media_owner` et `can_read_media_file` (131).
-- ============================================================

-- ── Colonnes ──
alter table public.conversations
  add column if not exists kind text not null default 'duo',
  add column if not exists title text not null default '',
  add column if not exists about text not null default '',
  add column if not exists photo_url text not null default '',
  add column if not exists created_by uuid references public.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists admins uuid[] not null default '{}',
  add column if not exists only_admins_write boolean not null default false,
  add column if not exists only_admins_edit boolean not null default false,
  add column if not exists only_admins_add boolean not null default false,
  add column if not exists invite_code text,
  add column if not exists ttl_s integer not null default 0,
  add column if not exists last_author uuid,
  add column if not exists last_event text not null default '',
  add column if not exists last_id uuid;
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check check (kind in ('duo', 'groupe'));
alter table public.conversations drop constraint if exists conversations_title_check;
alter table public.conversations add constraint conversations_title_check
  check (char_length(title) <= 60 and (kind = 'duo' or char_length(btrim(title)) >= 1));
alter table public.conversations drop constraint if exists conversations_about_check;
alter table public.conversations add constraint conversations_about_check check (char_length(about) <= 500);
alter table public.conversations drop constraint if exists conversations_photo_check;
alter table public.conversations add constraint conversations_photo_check
  check (photo_url = '' or (char_length(photo_url) <= 900 and photo_url ~ '^(https://|/api/media/)[^[:space:]]+$'));
alter table public.conversations drop constraint if exists conversations_ttl_check;
alter table public.conversations add constraint conversations_ttl_check check (ttl_s in (0, 3600, 86400, 604800, 7776000));
create unique index if not exists conversations_invite_uidx on public.conversations (invite_code) where invite_code is not null;

alter table public.conversation_members
  add column if not exists joined_at timestamptz not null default now(),
  -- Rien d'antérieur ne se montre : arrivée dans un groupe, ou discussion vidée.
  add column if not exists sees_from timestamptz not null default '-infinity',
  add column if not exists hidden_at timestamptz,
  add column if not exists pinned_at timestamptz,
  add column if not exists marked_unread boolean not null default false,
  add column if not exists notify_level text not null default 'tout';
alter table public.conversation_members drop constraint if exists conversation_members_notify_check;
alter table public.conversation_members add constraint conversation_members_notify_check check (notify_level in ('tout', 'mentions', 'rien'));

alter table public.direct_messages
  add column if not exists forwarded boolean not null default false,
  add column if not exists deleted_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists mentions uuid[] not null default '{}',
  add column if not exists event text not null default '',
  add column if not exists event_targets uuid[] not null default '{}',
  add column if not exists event_note text not null default '',
  add column if not exists media_name text not null default '',
  add column if not exists media_size integer not null default 0,
  -- Le texte porte la question puis un choix par ligne : il reste chiffré.
  add column if not exists poll text not null default '',
  add column if not exists poll_closed_at timestamptz;
alter table public.group_messages
  add column if not exists forwarded boolean not null default false,
  add column if not exists mentions uuid[] not null default '{}',
  add column if not exists media_name text not null default '',
  add column if not exists media_size integer not null default 0,
  add column if not exists poll text not null default '',
  add column if not exists poll_closed_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['direct_messages', 'group_messages'] loop
    execute format('alter table public.%1$I drop constraint if exists %1$s_media_type_allowed', t);
    execute format('alter table public.%1$I add constraint %1$s_media_type_allowed check (media_type in ('''', ''image'', ''video'', ''audio'', ''file''))', t);
    execute format('alter table public.%1$I drop constraint if exists %1$s_media_name_check', t);
    execute format('alter table public.%1$I add constraint %1$s_media_name_check check (char_length(media_name) <= 160 and media_size >= 0)', t);
    execute format('alter table public.%1$I drop constraint if exists %1$s_poll_check', t);
    execute format('alter table public.%1$I add constraint %1$s_poll_check check (poll in ('''', ''un'', ''plusieurs''))', t);
    execute format('alter table public.%1$I drop constraint if exists %1$s_mentions_check', t);
    execute format('alter table public.%1$I add constraint %1$s_mentions_check check (cardinality(mentions) <= 100)', t);
  end loop;
end $$;
alter table public.direct_messages drop constraint if exists direct_messages_event_check;
alter table public.direct_messages add constraint direct_messages_event_check check (event in
  ('', 'cree', 'ajoute', 'rejoint', 'parti', 'retire', 'admin', 'plus_admin', 'titre', 'photo', 'description', 'duree', 'epingle', 'regles'));
create index if not exists direct_messages_expires_idx on public.direct_messages (expires_at) where expires_at is not null;

alter table public.media_files add column if not exists name text not null default '';
alter table public.media_files add column if not exists retired boolean not null default false;
alter table public.media_files drop constraint if exists media_files_kind_allowed;
alter table public.media_files add constraint media_files_kind_allowed check (kind in ('image', 'video', 'audio', 'file'));

alter table public.user_safety_settings
  add column if not exists read_receipts boolean not null default true,
  add column if not exists show_typing boolean not null default true,
  add column if not exists show_seen text not null default 'contacts',
  add column if not exists who_can_add text not null default 'contacts',
  add column if not exists who_can_call text not null default 'contacts',
  add column if not exists default_ttl_s integer not null default 0;
alter table public.user_safety_settings drop constraint if exists user_safety_settings_private_check;
alter table public.user_safety_settings add constraint user_safety_settings_private_check check (
  show_seen in ('everyone', 'contacts', 'nobody') and who_can_add in ('contacts', 'nobody')
  and who_can_call in ('contacts', 'nobody') and default_ttl_s in (0, 3600, 86400, 604800, 7776000));

-- ── Tables ──
create table if not exists public.message_hidden (
  user_id    uuid not null references public.users(id) on delete cascade,
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
create index if not exists message_hidden_message_idx on public.message_hidden (message_id);
create table if not exists public.conversation_pins (
  conversation_id text not null references public.conversations(id) on delete cascade,
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  pinned_by  uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (conversation_id, message_id)
);
create index if not exists conversation_pins_message_idx on public.conversation_pins (message_id);
create table if not exists public.message_votes (
  target_type text not null check (target_type in ('direct_message', 'group_message')),
  target_id  uuid not null,
  user_id    uuid not null references public.users(id) on delete cascade,
  choice     smallint not null check (choice between 0 and 11),
  created_at timestamptz not null default now(),
  primary key (target_type, target_id, user_id, choice)
);
create index if not exists message_votes_user_idx on public.message_votes (user_id);
create table if not exists public.user_presence (
  user_id uuid primary key references public.users(id) on delete cascade,
  seen_at timestamptz not null default now()
);

-- ── Qui est dans la conversation, qui y décide ──
create or replace function public.in_conversation(p_conversation text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.conversation_members m where m.conversation_id = p_conversation and m.user_id = auth.uid());
$$;
create or replace function public.keeps_conversation(p_conversation text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.conversations c
                  where c.id = p_conversation and c.kind = 'groupe' and auth.uid() = any (c.admins) and auth.uid() = any (c.participants));
$$;
/** Nom, photo, épingles, durée : tous, ou les administrateurs seulement. */
create or replace function public.may_edit_conversation(p_conversation text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.conversations c
                  where c.id = p_conversation and auth.uid() = any (c.participants)
                    and (c.kind = 'duo' or not c.only_admins_edit or auth.uid() = any (c.admins)));
$$;
create or replace function public.may_write_conversation(p_conversation text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.conversations c
                  where c.id = p_conversation and auth.uid() = any (c.participants)
                    and (c.kind = 'duo' or not c.only_admins_write or auth.uid() = any (c.admins)));
$$;
/** Deux personnes qui se suivent, ou qui se parlent déjà, sans blocage. */
create or replace function public.are_contacts(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select a <> b
     and not exists (select 1 from public.user_blocks k where (k.blocker_id = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id = a))
     and ((exists (select 1 from public.follows f where f.follower_id = a and f.followee_id = b)
           and exists (select 1 from public.follows f where f.follower_id = b and f.followee_id = a))
          or exists (select 1 from public.conversations c where c.id = least(a, b)::text || '|' || greatest(a, b)::text and c.last_message_at is not null
                       and exists (select 1 from public.direct_messages d where d.conversation_id = c.id)));
$$;
revoke all on function public.are_contacts(uuid, uuid) from public, anon, authenticated;

-- ── Lire ──
create or replace function public.conversation_seen_from(p_conversation text)
returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select m.sees_from from public.conversation_members m where m.conversation_id = p_conversation and m.user_id = auth.uid();
$$;
drop policy if exists cm_read on public.conversation_members;
create policy cm_read on public.conversation_members for select
  using ((select auth.uid()) = user_id or public.in_conversation(conversation_id));
-- L'heure de lecture passe par `conversation_reads`, qui respecte le réglage de chacun.
revoke select on public.conversation_members from anon, authenticated;
grant select (conversation_id, user_id, joined_at) on public.conversation_members to authenticated;
revoke update on public.conversation_members from anon, authenticated;
grant update (last_read_at, archived_at, muted_until, pinned_at, marked_unread, notify_level) on public.conversation_members to authenticated;

create or replace function public.hides_message(p_message uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.message_hidden h where h.message_id = p_message and h.user_id = auth.uid());
$$;
drop policy if exists dm_read on public.direct_messages;
create policy dm_read on public.direct_messages for select using (
  -- Vaut `null`, donc rien, pour qui n'est pas dans la conversation.
  created_at >= public.conversation_seen_from(conversation_id)
  and (expires_at is null or expires_at > now())
  and not public.hides_message(id)
);

alter table public.message_hidden enable row level security;
alter table public.conversation_pins enable row level security;
alter table public.message_votes enable row level security;
alter table public.user_presence enable row level security;
revoke all on public.message_hidden, public.conversation_pins, public.message_votes, public.user_presence from anon, authenticated;
grant all on public.message_hidden, public.conversation_pins, public.message_votes, public.user_presence to service_role;
grant select, insert on public.message_hidden to authenticated;
grant select, insert, delete on public.conversation_pins to authenticated;
grant select on public.message_votes to authenticated;

drop policy if exists message_hidden_read on public.message_hidden;
create policy message_hidden_read on public.message_hidden for select using (user_id = (select auth.uid()));
drop policy if exists message_hidden_insert on public.message_hidden;
create policy message_hidden_insert on public.message_hidden for insert
  with check (user_id = (select auth.uid()) and exists (select 1 from public.direct_messages d where d.id = message_id));

drop policy if exists conversation_pins_read on public.conversation_pins;
create policy conversation_pins_read on public.conversation_pins for select using (public.in_conversation(conversation_id));
drop policy if exists conversation_pins_insert on public.conversation_pins;
create policy conversation_pins_insert on public.conversation_pins for insert with check (
  pinned_by = (select auth.uid()) and public.may_edit_conversation(conversation_id)
  and exists (select 1 from public.direct_messages d
               where d.id = message_id and d.conversation_id = conversation_pins.conversation_id and d.event = '' and d.deleted_at is null)
);
drop policy if exists conversation_pins_delete on public.conversation_pins;
create policy conversation_pins_delete on public.conversation_pins for delete using (public.may_edit_conversation(conversation_id));

-- Une réaction ou un vote se lit quand le message se lit : la sous-requête
-- passe par les policies des messages.
drop policy if exists message_votes_read on public.message_votes;
create policy message_votes_read on public.message_votes for select using (
  (target_type = 'direct_message' and exists (select 1 from public.direct_messages d where d.id = target_id))
  or (target_type = 'group_message' and exists (select 1 from public.group_messages g where g.id = target_id)));
drop policy if exists message_reactions_read on public.message_reactions;
create policy message_reactions_read on public.message_reactions for select using (
  (target_type = 'direct_message' and exists (select 1 from public.direct_messages d where d.id = target_id))
  or (target_type = 'group_message' and exists (select 1 from public.group_messages g where g.id = target_id)));
drop policy if exists message_reactions_insert on public.message_reactions;
create policy message_reactions_insert on public.message_reactions for insert with check (
  user_id = (select auth.uid()) and (
    (target_type = 'direct_message' and exists (select 1 from public.direct_messages d where d.id = target_id and d.event = '' and d.deleted_at is null))
    or (target_type = 'group_message' and exists (select 1 from public.group_messages g where g.id = target_id))));
revoke update on public.message_reactions from anon, authenticated;
-- N'importe quel emoji, ou celui d'un salon (`e:` et son identifiant).
alter table public.message_reactions drop constraint if exists message_reactions_emoji_check;
alter table public.message_reactions add constraint message_reactions_emoji_check
  check (emoji ~ '^e:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or (char_length(emoji) between 1 and 16 and emoji !~ '[[:space:][:cntrl:]<>&"''A-Za-z]'));
delete from public.message_reactions a using public.message_reactions b
 where a.target_type = b.target_type and a.target_id = b.target_id and a.user_id = b.user_id and a.emoji = b.emoji and a.ctid > b.ctid;
create unique index if not exists message_reactions_once_uidx on public.message_reactions (target_type, target_id, user_id, emoji);

-- ── Écrire ──
drop policy if exists conv_insert on public.conversations;
create policy conv_insert on public.conversations for insert with check (
  kind = 'duo' and (select auth.uid()) = any (participants) and cardinality(participants) = 2
  and id = least(participants[1], participants[2])::text || '|' || greatest(participants[1], participants[2])::text);
drop policy if exists conv_update on public.conversations;
create policy conv_update on public.conversations for update
  using (public.may_write_conversation(id)) with check (public.may_write_conversation(id));
revoke select, insert, update, delete on public.conversations from anon, authenticated;
grant insert (id, participants, last_message, last_message_at) on public.conversations to authenticated;
grant update (last_message, last_message_at) on public.conversations to authenticated;
-- Le code d'invitation se demande par `conversation_invite`.
grant select (id, participants, last_message, last_message_at, kind, title, about, photo_url, created_by, created_at, admins,
              only_admins_write, only_admins_edit, only_admins_add, ttl_s, last_author, last_event, last_id) on public.conversations to authenticated;

drop policy if exists dm_insert on public.direct_messages;
create policy dm_insert on public.direct_messages for insert
  with check ((select auth.uid()) = author_id and public.may_write_conversation(conversation_id));
drop policy if exists dm_update on public.direct_messages;
create policy dm_update on public.direct_messages for update
  using ((select auth.uid()) = author_id and deleted_at is null and event = '' and poll = '')
  with check ((select auth.uid()) = author_id);
drop policy if exists dm_delete on public.direct_messages;
create policy dm_delete on public.direct_messages for delete using ((select auth.uid()) = author_id and event = '');
revoke insert on public.direct_messages from anon, authenticated;
grant insert (id, conversation_id, author_id, author_name, text, reply_to_id, is_code, story_id, sticker_id, gif_url, gif_alt,
              media_url, media_type, media_waveform, media_duration_ms, media_name, media_size, forwarded, mentions, poll)
  on public.direct_messages to authenticated;
revoke insert on public.group_messages from anon, authenticated;
grant insert (id, group_id, channel_id, author_id, author_name, author_color, text, reply_to_id, is_code, sticker_id, gif_url, gif_alt,
              media_url, media_type, media_waveform, media_duration_ms, media_name, media_size, forwarded, mentions, poll)
  on public.group_messages to authenticated;

/** Ce que l'auteur ne choisit pas : son nom, la fin de vie, les personnes citées. */
create or replace function public.shape_private_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_conv public.conversations;
begin
  if new.event <> '' then return new; end if;
  select * into v_conv from public.conversations where id = new.conversation_id;
  select coalesce(nullif(btrim(u.prenom), ''), u.pseudo, '') into new.author_name from public.users u where u.id = new.author_id;
  new.author_name := coalesce(new.author_name, '');
  if v_conv.ttl_s > 0 then new.expires_at := now() + make_interval(secs => v_conv.ttl_s); end if;
  new.mentions := coalesce((select array_agg(distinct one) from unnest(new.mentions) one where one = any (v_conv.participants) and one <> new.author_id), '{}');
  if new.reply_to_id is not null and not exists (
    select 1 from public.direct_messages d where d.id = new.reply_to_id and d.conversation_id = new.conversation_id and d.event = '') then
    new.reply_to_id := null;
  end if;
  return new;
end;
$$;
drop trigger if exists shape_private_message on public.direct_messages;
create trigger shape_private_message before insert on public.direct_messages for each row execute function public.shape_private_message();

/** La liste des conversations suit le dernier message, et revient chez qui l'avait effacée. */
create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.conversations
     set last_message_at = greatest(coalesce(last_message_at, new.created_at), new.created_at), last_author = new.author_id, last_event = new.event, last_id = new.id,
         last_message = case when new.event <> '' then '' else last_message end
   where id = new.conversation_id;
  update public.conversation_members set hidden_at = null where conversation_id = new.conversation_id and hidden_at is not null;
  return null;
end;
$$;
drop trigger if exists touch_conversation on public.direct_messages;
create trigger touch_conversation after insert on public.direct_messages for each row execute function public.touch_conversation();

create or replace function public.set_first_duration()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.kind = 'duo' and auth.uid() is not null then
    new.created_by := auth.uid();
    select s.default_ttl_s into new.ttl_s from public.user_safety_settings s where s.user_id = auth.uid();
    new.ttl_s := coalesce(new.ttl_s, 0);
  end if;
  return new;
end;
$$;
drop trigger if exists set_first_duration on public.conversations;
create trigger set_first_duration before insert on public.conversations for each row execute function public.set_first_duration();

-- Un groupe suit ses membres : la ligne d'appartenance fait foi, d'où qu'elle
-- parte (départ, exclusion, compte supprimé).
create or replace function public.follow_conversation_members()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_left uuid[]; v_admins uuid[]; v_next uuid;
begin
  if tg_op = 'INSERT' then
    update public.conversations set participants = array_append(participants, new.user_id)
     where id = new.conversation_id and kind = 'groupe' and not (new.user_id = any (participants));
    return null;
  end if;
  update public.conversations
     set participants = array_remove(participants, old.user_id), admins = array_remove(admins, old.user_id)
   where id = old.conversation_id and kind = 'groupe'
   returning participants, admins into v_left, v_admins;
  if not found then return null; end if;
  if cardinality(v_left) = 0 then
    delete from public.conversations where id = old.conversation_id;
  elsif cardinality(v_admins) = 0 then
    select m.user_id into v_next from public.conversation_members m where m.conversation_id = old.conversation_id order by m.joined_at, m.user_id limit 1;
    if v_next is not null then update public.conversations set admins = array[v_next] where id = old.conversation_id; end if;
  end if;
  return null;
end;
$$;
drop trigger if exists follow_conversation_members on public.conversation_members;
create trigger follow_conversation_members after insert or delete on public.conversation_members
  for each row execute function public.follow_conversation_members();

-- ── Ce que font les membres ──
create or replace function public.say_event(p_conversation text, p_event text, p_targets uuid[] default '{}', p_note text default '')
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.direct_messages (conversation_id, author_id, author_name, text, event, event_targets, event_note)
  select p_conversation, u.id, coalesce(nullif(btrim(u.prenom), ''), u.pseudo, ''), '', p_event, coalesce(p_targets, '{}'), left(coalesce(p_note, ''), 200)
    from public.users u where u.id = auth.uid();
$$;
revoke all on function public.say_event(text, text, uuid[], text) from public, anon, authenticated;

/** Ajoute ceux qui l'acceptent, envoie une invitation aux autres. */
create or replace function public.bring_into_conversation(p_conversation text, p_people uuid[], p_said boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); v_conv public.conversations; v_in uuid[]; v_asked uuid[]; v_code text;
begin
  select * into v_conv from public.conversations where id = p_conversation for update;
  select coalesce(array_agg(one), '{}') into v_in from (
    select distinct p as one from unnest(p_people) p
      left join public.user_safety_settings s on s.user_id = p
     where p <> me and not (p = any (v_conv.participants)) and public.are_contacts(me, p) and coalesce(s.who_can_add, 'contacts') <> 'nobody') q;
  select coalesce(array_agg(one), '{}') into v_asked from (
    select distinct p as one from unnest(p_people) p join public.users u on u.id = p
     where p <> me and not (p = any (v_conv.participants)) and not (p = any (v_in))
       and not exists (select 1 from public.user_blocks k where (k.blocker_id = me and k.blocked_id = p) or (k.blocker_id = p and k.blocked_id = me))) q;
  if cardinality(v_conv.participants) + cardinality(v_in) > 100 then raise exception 'un groupe réunit cent personnes au plus' using errcode = 'P0001'; end if;
  insert into public.conversation_members (conversation_id, user_id, sees_from) select p_conversation, one, now() from unnest(v_in) one on conflict do nothing;
  if p_said and cardinality(v_in) > 0 then perform public.say_event(p_conversation, 'ajoute', v_in); end if;
  perform public.notify_member(one, me, 'reponse', 't''a ajouté dans le groupe ' || v_conv.title, '/messages?c=' || p_conversation) from unnest(v_in) one;
  if cardinality(v_asked) > 0 then
    v_code := public.conversation_code(p_conversation, false);
    perform public.notify_member(one, me, 'demande', 't''invite dans le groupe ' || v_conv.title, '/messages/rejoindre/' || v_code) from unnest(v_asked) one;
  end if;
  return jsonb_build_object('id', p_conversation, 'added', to_jsonb(v_in), 'invited', to_jsonb(v_asked));
end;
$$;
create or replace function public.conversation_code(p_conversation text, p_new boolean)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text;
begin
  select invite_code into v_code from public.conversations where id = p_conversation;
  if v_code is null or p_new then
    v_code := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 22);
    update public.conversations set invite_code = v_code where id = p_conversation;
  end if;
  return v_code;
end;
$$;
revoke all on function public.bring_into_conversation(text, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.conversation_code(text, boolean) from public, anon, authenticated;

create or replace function public.create_conversation_group(p_title text, p_people uuid[], p_photo text default '')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); v_id text := gen_random_uuid()::text; v_ttl integer;
begin
  if me is null then raise exception 'session requise' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 60 then raise exception 'donne un nom au groupe, soixante caractères au plus' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_people), 0) = 0 then raise exception 'choisis au moins une personne' using errcode = 'P0001'; end if;
  if (select count(*) from public.conversations where created_by = me and kind = 'groupe' and created_at > now() - interval '1 day') >= 20 then
    raise exception 'vingt groupes par jour au plus' using errcode = 'P0001';
  end if;
  select default_ttl_s into v_ttl from public.user_safety_settings where user_id = me;
  insert into public.conversations (id, kind, title, photo_url, participants, admins, created_by, ttl_s, last_message, last_message_at)
    values (v_id, 'groupe', btrim(p_title), coalesce(p_photo, ''), array[me], array[me], me, coalesce(v_ttl, 0), '', now());
  perform public.say_event(v_id, 'cree', '{}', btrim(p_title));
  return public.bring_into_conversation(v_id, p_people, true);
end;
$$;

create or replace function public.add_to_conversation(p_conversation text, p_people uuid[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.conversations c where c.id = p_conversation and c.kind = 'groupe' and auth.uid() = any (c.participants)
                    and (not c.only_admins_add or auth.uid() = any (c.admins))) then
    raise exception 'réservé aux administrateurs du groupe' using errcode = '42501';
  end if;
  return public.bring_into_conversation(p_conversation, p_people, true);
end;
$$;

create or replace function public.remove_from_conversation(p_conversation text, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user = auth.uid() then
    if not exists (select 1 from public.conversations c where c.id = p_conversation and c.kind = 'groupe' and p_user = any (c.participants)) then
      raise exception 'groupe introuvable' using errcode = 'P0002';
    end if;
    perform public.say_event(p_conversation, 'parti');
  else
    if not public.keeps_conversation(p_conversation) then raise exception 'réservé aux administrateurs du groupe' using errcode = '42501'; end if;
    if p_user = (select created_by from public.conversations where id = p_conversation) then
      raise exception 'on ne retire pas la personne qui a créé le groupe' using errcode = '42501';
    end if;
    if not exists (select 1 from public.conversation_members where conversation_id = p_conversation and user_id = p_user) then
      raise exception 'cette personne n''est plus dans le groupe' using errcode = 'P0002';
    end if;
    perform public.say_event(p_conversation, 'retire', array[p_user]);
  end if;
  delete from public.conversation_members where conversation_id = p_conversation and user_id = p_user;
  delete from public.notifications where recipient_id = p_user and conversation_id = p_conversation;
end;
$$;

create or replace function public.set_conversation_admin(p_conversation text, p_user uuid, p_admin boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_conv public.conversations;
begin
  if not public.keeps_conversation(p_conversation) then raise exception 'réservé aux administrateurs du groupe' using errcode = '42501'; end if;
  select * into v_conv from public.conversations where id = p_conversation for update;
  if not (p_user = any (v_conv.participants)) then raise exception 'cette personne n''est plus dans le groupe' using errcode = 'P0002'; end if;
  if (p_user = any (v_conv.admins)) = p_admin then return; end if;
  if not p_admin and p_user = v_conv.created_by and p_user <> auth.uid() then
    raise exception 'la personne qui a créé le groupe reste administratrice' using errcode = '42501';
  end if;
  if not p_admin and cardinality(v_conv.admins) = 1 then raise exception 'un groupe garde au moins un administrateur' using errcode = 'P0001'; end if;
  update public.conversations set admins = case when p_admin then array_append(admins, p_user) else array_remove(admins, p_user) end where id = p_conversation;
  perform public.say_event(p_conversation, case when p_admin then 'admin' else 'plus_admin' end, array[p_user]);
end;
$$;

create or replace function public.save_conversation_group(p_conversation text, p_title text default null, p_about text default null, p_photo text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_conv public.conversations;
begin
  select * into v_conv from public.conversations where id = p_conversation and kind = 'groupe' for update;
  if v_conv.id is null or not public.may_edit_conversation(p_conversation) then raise exception 'réservé aux administrateurs du groupe' using errcode = '42501'; end if;
  if p_title is not null and char_length(btrim(p_title)) not between 1 and 60 then raise exception 'donne un nom au groupe, soixante caractères au plus' using errcode = 'P0001'; end if;
  update public.conversations set title = coalesce(btrim(p_title), title), about = coalesce(left(btrim(p_about), 500), about), photo_url = coalesce(p_photo, photo_url)
   where id = p_conversation;
  if p_title is not null and btrim(p_title) <> v_conv.title then perform public.say_event(p_conversation, 'titre', '{}', btrim(p_title)); end if;
  if p_about is not null and btrim(p_about) <> v_conv.about then perform public.say_event(p_conversation, 'description'); end if;
  if p_photo is not null and p_photo <> v_conv.photo_url then perform public.say_event(p_conversation, 'photo'); end if;
end;
$$;

create or replace function public.set_conversation_rules(p_conversation text, p_write boolean default null, p_edit boolean default null, p_add boolean default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.keeps_conversation(p_conversation) then raise exception 'réservé aux administrateurs du groupe' using errcode = '42501'; end if;
  update public.conversations
     set only_admins_write = coalesce(p_write, only_admins_write), only_admins_edit = coalesce(p_edit, only_admins_edit), only_admins_add = coalesce(p_add, only_admins_add)
   where id = p_conversation;
  if p_write is not null then perform public.say_event(p_conversation, 'regles', '{}', case when p_write then 'admins' else 'tous' end); end if;
end;
$$;

create or replace function public.set_conversation_duration(p_conversation text, p_seconds integer)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.may_edit_conversation(p_conversation) then raise exception 'réservé aux administrateurs du groupe' using errcode = '42501'; end if;
  update public.conversations set ttl_s = p_seconds where id = p_conversation and ttl_s <> p_seconds;
  if found then perform public.say_event(p_conversation, 'duree', '{}', p_seconds::text); end if;
end;
$$;

create or replace function public.conversation_invite(p_conversation text, p_new boolean default false)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.conversations c where c.id = p_conversation and c.kind = 'groupe' and auth.uid() = any (c.participants)
                    and (not (c.only_admins_add or p_new) or auth.uid() = any (c.admins))) then
    raise exception 'réservé aux administrateurs du groupe' using errcode = '42501';
  end if;
  return public.conversation_code(p_conversation, p_new);
end;
$$;

create or replace function public.conversation_preview(p_code text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'about', c.about, 'photo_url', c.photo_url, 'members', cardinality(c.participants),
                            'inside', auth.uid() = any (c.participants), 'full', cardinality(c.participants) >= 100,
                            'known', coalesce((select jsonb_agg(u.prenom order by u.prenom) from (
                                select u.prenom from public.users u join public.follows f on f.followee_id = u.id and f.follower_id = auth.uid()
                                 where u.id = any (c.participants) limit 3) u), '[]'::jsonb))
    from public.conversations c where c.invite_code = p_code and c.kind = 'groupe' and auth.uid() is not null;
$$;

create or replace function public.join_conversation(p_code text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); v_conv public.conversations;
begin
  if me is null then raise exception 'session requise' using errcode = '42501'; end if;
  select * into v_conv from public.conversations where invite_code = p_code and kind = 'groupe' for update;
  if v_conv.id is null then raise exception 'ce lien ne marche plus' using errcode = 'P0002'; end if;
  if me = any (v_conv.participants) then return v_conv.id; end if;
  if cardinality(v_conv.participants) >= 100 then raise exception 'ce groupe est complet' using errcode = 'P0001'; end if;
  insert into public.conversation_members (conversation_id, user_id, sees_from) values (v_conv.id, me, now()) on conflict do nothing;
  perform public.say_event(v_conv.id, 'rejoint');
  return v_conv.id;
end;
$$;

-- ── Ce qu'on fait d'un message ──
create or replace function public.delete_private_message(p_message uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_message public.direct_messages;
begin
  select * into v_message from public.direct_messages where id = p_message and event = '';
  if v_message.id is null or not public.in_conversation(v_message.conversation_id)
     or (v_message.author_id is distinct from auth.uid() and not public.keeps_conversation(v_message.conversation_id)) then
    raise exception 'suppression refusée' using errcode = '42501';
  end if;
  update public.direct_messages
     set deleted_at = now(), text = '', is_code = false, gif_url = '', gif_alt = '', sticker_id = null, media_url = '', media_type = '', media_waveform = '',
         media_duration_ms = 0, media_name = '', media_size = 0, story_id = null, reply_to_id = null, mentions = '{}', poll = '', poll_closed_at = null, edited_at = null
   where id = p_message;
  delete from public.message_reactions where target_type = 'direct_message' and target_id = p_message;
  delete from public.message_votes where target_type = 'direct_message' and target_id = p_message;
  delete from public.message_pins where target_type = 'direct_message' and target_id = p_message;
  delete from public.conversation_pins where message_id = p_message;
  update public.conversations set last_message = 'Message supprimé' where last_id = p_message;
end;
$$;

/** Vider la discussion chez soi, ou l'effacer de sa liste jusqu'au prochain message. */
create or replace function public.clear_conversation(p_conversation text, p_hide boolean default false)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.conversation_members
     set sees_from = clock_timestamp(), last_read_at = clock_timestamp(), marked_unread = false, hidden_at = case when p_hide then clock_timestamp() end
   where conversation_id = p_conversation and user_id = auth.uid();
  update public.notifications set read_at = now() where recipient_id = auth.uid() and conversation_id = p_conversation and read_at is null;
$$;

create or replace function public.vote_message(p_type text, p_message uuid, p_choice integer, p_on boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_poll text; v_closed timestamptz;
begin
  if p_type = 'direct_message' then
    select d.poll, d.poll_closed_at into v_poll, v_closed from public.direct_messages d where d.id = p_message and public.in_conversation(d.conversation_id);
  else
    select g.poll, g.poll_closed_at into v_poll, v_closed from public.group_messages g where g.id = p_message and public.is_group_member(g.group_id);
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
create or replace function public.close_message_poll(p_type text, p_message uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_type = 'direct_message' then
    update public.direct_messages set poll_closed_at = now() where id = p_message and author_id = auth.uid() and poll <> '' and poll_closed_at is null;
  else
    update public.group_messages set poll_closed_at = now() where id = p_message and author_id = auth.uid() and poll <> '' and poll_closed_at is null;
  end if;
  if not found then raise exception 'sondage introuvable' using errcode = 'P0002'; end if;
end;
$$;

-- Trois épingles par conversation : la quatrième remplace la plus ancienne.
create or replace function public.keep_conversation_pins()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_conversation text := coalesce(new.conversation_id, old.conversation_id);
begin
  if tg_op = 'INSERT' then
    delete from public.conversation_pins p where p.conversation_id = v_conversation and p.message_id in (
      select q.message_id from public.conversation_pins q where q.conversation_id = v_conversation order by q.created_at desc, q.message_id offset 3);
    if auth.uid() is not null then perform public.say_event(v_conversation, 'epingle'); end if;
  end if;
  insert into public.change_log (tbl, op, row_key, scopes)
    select 'conversations', 'U', jsonb_build_object('id', c.id), c.participants::text[] from public.conversations c where c.id = v_conversation;
  return null;
end;
$$;
drop trigger if exists keep_conversation_pins on public.conversation_pins;
create trigger keep_conversation_pins after insert or delete on public.conversation_pins for each row execute function public.keep_conversation_pins();

-- ── Ce que la liste et le fil ont besoin de savoir ──
create or replace function public.private_inbox()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.conversation_id, 'archived_at', m.archived_at, 'muted_until', m.muted_until, 'pinned_at', m.pinned_at,
           'marked_unread', m.marked_unread, 'notify_level', m.notify_level, 'hidden', m.hidden_at is not null,
           'unread', u.n, 'mentions', u.cited, 'read_at', m.last_read_at)), '[]'::jsonb)
    from public.conversation_members m
    left join lateral (
      select count(*)::int as n, count(*) filter (where auth.uid() = any (q.mentions))::int as cited from (
        select d.mentions from public.direct_messages d
         where d.conversation_id = m.conversation_id and d.created_at > greatest(coalesce(m.last_read_at, '-infinity'), m.sees_from)
           and d.author_id is distinct from auth.uid() and d.event = '' and d.deleted_at is null and (d.expires_at is null or d.expires_at > now())
         limit 100) q) u on true
   where m.user_id = auth.uid();
$$;

create or replace function public.quiet_places()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'conversations', (select coalesce(jsonb_agg(jsonb_build_object('id', conversation_id, 'archived_at', archived_at, 'muted_until', muted_until)), '[]'::jsonb)
                        from public.conversation_members where user_id = auth.uid() and (archived_at is not null or muted_until > now())),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', group_id, 'muted_until', muted_until)), '[]'::jsonb)
                 from public.group_members where user_id = auth.uid() and muted_until > now()));
$$;

/** Jusqu'où chacun a lu. Qui cache sa lecture ne voit pas celle des autres. */
create or replace function public.conversation_reads(p_conversation text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'at', m.last_read_at)), '[]'::jsonb)
    from public.conversation_members m
    left join public.user_safety_settings s on s.user_id = m.user_id
   where m.conversation_id = p_conversation and public.in_conversation(p_conversation)
     and (m.user_id = auth.uid() or (coalesce(s.read_receipts, true)
          and coalesce((select mine.read_receipts from public.user_safety_settings mine where mine.user_id = auth.uid()), true)));
$$;

/** En ligne ou vu à telle heure, pour qui veut bien le montrer. */
create or replace function public.people_seen(p_people uuid[])
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'seen_at', p.seen_at)), '[]'::jsonb)
    from public.user_presence p
    left join public.user_safety_settings s on s.user_id = p.user_id
   where p.user_id = any (p_people) and p.user_id <> auth.uid()
     and coalesce((select mine.show_seen from public.user_safety_settings mine where mine.user_id = auth.uid()), 'contacts') <> 'nobody'
     and case coalesce(s.show_seen, 'contacts')
           when 'everyone' then not exists (select 1 from public.user_blocks k where (k.blocker_id = p.user_id and k.blocked_id = auth.uid()) or (k.blocker_id = auth.uid() and k.blocked_id = p.user_id))
           when 'contacts' then public.are_contacts(auth.uid(), p.user_id)
           else false end;
$$;

create or replace function public.set_privacy_settings(p_read_receipts boolean default null, p_show_typing boolean default null, p_show_seen text default null,
  p_who_can_add text default null, p_who_can_call text default null, p_default_ttl integer default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'session requise' using errcode = '42501'; end if;
  insert into public.user_safety_settings (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.user_safety_settings
     set read_receipts = coalesce(p_read_receipts, read_receipts), show_typing = coalesce(p_show_typing, show_typing), show_seen = coalesce(p_show_seen, show_seen),
         who_can_add = coalesce(p_who_can_add, who_can_add), who_can_call = coalesce(p_who_can_call, who_can_call),
         default_ttl_s = coalesce(p_default_ttl, default_ttl_s), updated_at = now()
   where user_id = auth.uid();
end;
$$;

create or replace function public.purge_private_messages(p_limit integer default 5000)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_gone integer;
begin
  with gone as (
    delete from public.direct_messages where id in (
      select id from public.direct_messages where expires_at <= now() order by expires_at limit greatest(1, least(p_limit, 20000)))
    returning id, conversation_id
  ), last as (
    update public.conversations c set last_message = '' from gone where c.last_id = gone.id returning c.id
  ), votes as (
    delete from public.message_votes v using gone where v.target_type = 'direct_message' and v.target_id = gone.id returning 1
  ), reactions as (
    delete from public.message_reactions r using gone where r.target_type = 'direct_message' and r.target_id = gone.id returning 1
  )
  select count(*) into v_gone from gone;
  return v_gone;
end;
$$;
revoke all on function public.purge_private_messages(integer) from public, anon, authenticated;
grant execute on function public.purge_private_messages(integer) to service_role;

-- ── Prévenir ──
create or replace function public.notify_direct_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.event <> '' then return new; end if;
  insert into public.notifications as n
    (recipient_id, actor_id, kind, conversation_id, created_at)
  select m.user_id, new.author_id, 'message', new.conversation_id, new.created_at
    from public.conversation_members m
   where m.conversation_id = new.conversation_id and m.user_id <> new.author_id
     and (m.notify_level = 'tout' or (m.notify_level = 'mentions' and (m.user_id = any (new.mentions)
          or m.user_id = (select d.author_id from public.direct_messages d where d.id = new.reply_to_id))))
  on conflict (
    recipient_id, kind, coalesce(actor_id::text, ''), coalesce(post_id::text, ''), coalesce(comment_id::text, ''),
    coalesce(conversation_id, ''), coalesce(sanction_id::text, ''), coalesce(code_mention_id::text, ''),
    coalesce(live_id::text, ''), coalesce(link_path, ''),
    coalesce(case when kind in ('demande', 'reponse') then mention_message else null end, '')
  ) do update
    set read_at = null,
        created_at = greatest(n.created_at, excluded.created_at),
        push_sent_at = case when n.read_at is null then n.push_sent_at else null end;
  return new;
end;
$$;

create or replace function public.note_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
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
$$;
drop trigger if exists zz_note_read on public.conversation_members;
create trigger zz_note_read after update of last_read_at on public.conversation_members for each row
  when (old.last_read_at is distinct from new.last_read_at) execute function public.note_change();

/** Lire, c'est lire jusqu'à maintenant, à l'heure du serveur ; la cloche suit. */
create or replace function public.read_now()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.last_read_at := clock_timestamp();
  new.marked_unread := false;
  update public.notifications set read_at = now() where recipient_id = new.user_id and conversation_id = new.conversation_id and read_at is null;
  return new;
end;
$$;
drop trigger if exists read_now on public.conversation_members;
create trigger read_now before update of last_read_at on public.conversation_members for each row
  when (new.last_read_at is distinct from old.last_read_at) execute function public.read_now();

-- Une réaction ou un vote fait relire le message à qui l'a sous les yeux.
create or replace function public.note_message_touch()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_type text := coalesce(new.target_type, old.target_type); v_id uuid := coalesce(new.target_id, old.target_id);
begin
  if v_type = 'direct_message' then
    insert into public.change_log (tbl, op, row_key, scopes)
      select 'direct_messages', 'U', jsonb_build_object('id', d.id), array[d.conversation_id] from public.direct_messages d where d.id = v_id;
  else
    insert into public.change_log (tbl, op, row_key, scopes)
      select 'group_messages', 'U', jsonb_build_object('id', g.id), array_remove(array[g.group_id::text, g.channel_id::text], null) from public.group_messages g where g.id = v_id;
  end if;
  return null;
end;
$$;
drop trigger if exists zz_note_touch on public.message_reactions;
create trigger zz_note_touch after insert or delete on public.message_reactions for each row execute function public.note_message_touch();
drop trigger if exists zz_note_touch on public.message_votes;
create trigger zz_note_touch after insert or delete on public.message_votes for each row execute function public.note_message_touch();

-- ── Fichiers ──
/** On joint son propre fichier, ou celui qu'on a déjà le droit de lire dans un message : c'est un transfert. */
create or replace function public.enforce_media_owner()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target_path text;
begin
  if new.media_url is null or new.media_url = '' then
    return new;
  end if;
  target_path := public.media_path_of(new.media_url);
  if new.media_url like '/api/media/%' and target_path is null then
    raise exception 'chemin de média invalide' using errcode = '23514';
  end if;
  if target_path is not null and not exists (
    select 1 from public.media_files mf where mf.path = target_path
       and (mf.owner_id = new.author_id
            or (tg_table_name in ('direct_messages', 'group_messages') and new.author_id = auth.uid() and public.can_read_media_file(target_path)))
  ) then
    raise exception 'média non possédé par l''auteur' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Un fichier dont le message a disparu ne redevient pas public.
create or replace function public.retire_message_media()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.media_url <> '' and (tg_op = 'DELETE' or new.media_url is distinct from old.media_url) then
    update public.media_files set retired = true where path = public.media_path_of(old.media_url) and not retired;
  end if;
  return null;
end;
$$;
drop trigger if exists retire_message_media on public.direct_messages;
create trigger retire_message_media after delete or update of media_url on public.direct_messages for each row execute function public.retire_message_media();
drop trigger if exists retire_message_media on public.group_messages;
create trigger retire_message_media after delete or update of media_url on public.group_messages for each row execute function public.retire_message_media();

create or replace function public.media_file_is_private(target_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select (
           exists (select 1 from public.media_files f where f.path = target_path and f.retired)
        or exists (select 1 from public.direct_messages dm
                    where dm.media_url <> '' and public.media_path_of(dm.media_url) = target_path)
        or exists (select 1 from public.group_messages gm
                    where gm.media_url <> '' and public.media_path_of(gm.media_url) = target_path)
        or exists (select 1 from public.stories s
                    where s.media_url <> '' and public.media_path_of(s.media_url) = target_path)
        or exists (select 1 from public.posts p
                    where p.media_url <> '' and public.media_path_of(p.media_url) = target_path)
         )
     and not public.media_shown_openly(target_path);
$$;

-- ── Appels de groupe ──
alter table public.calls drop constraint if exists calls_scope_check;
alter table public.calls add constraint calls_scope_check check (scope in ('direct', 'group', 'prive'));

-- ── Qui peut appeler ces fonctions ──
do $$
declare f text;
begin
  foreach f in array array[
    'in_conversation(text)', 'keeps_conversation(text)', 'may_edit_conversation(text)', 'may_write_conversation(text)', 'conversation_seen_from(text)', 'hides_message(uuid)',
    'create_conversation_group(text, uuid[], text)', 'add_to_conversation(text, uuid[])', 'remove_from_conversation(text, uuid)',
    'set_conversation_admin(text, uuid, boolean)', 'save_conversation_group(text, text, text, text)', 'set_conversation_rules(text, boolean, boolean, boolean)',
    'set_conversation_duration(text, integer)', 'conversation_invite(text, boolean)', 'conversation_preview(text)', 'join_conversation(text)',
    'delete_private_message(uuid)', 'clear_conversation(text, boolean)', 'vote_message(text, uuid, integer, boolean)', 'close_message_poll(text, uuid)',
    'private_inbox()', 'quiet_places()', 'conversation_reads(text)', 'people_seen(uuid[])', 'set_privacy_settings(boolean, boolean, text, text, text, integer)'
  ] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  -- Les policies les évaluent aussi pour un visiteur, qui ne voit rien.
  foreach f in array array['in_conversation(text)', 'may_edit_conversation(text)', 'may_write_conversation(text)', 'conversation_seen_from(text)', 'hides_message(uuid)'] loop
    execute 'grant execute on function public.' || f || ' to anon';
  end loop;
end $$;

comment on column public.conversations.kind is 'duo : deux personnes ; groupe : jusqu''à cent.';
comment on column public.direct_messages.event is 'Ce qui s''est passé dans le groupe ; vide pour un message écrit.';
comment on column public.direct_messages.poll is 'un ou plusieurs choix. Le texte porte la question puis un choix par ligne.';
comment on table public.user_presence is 'Dernier passage, montré par people_seen selon le réglage de chacun.';
