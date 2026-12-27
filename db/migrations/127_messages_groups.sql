-- ============================================================
--  DEVNET — migration 127 : messages rangés, groupes tenus
--
--   1. Archiver une conversation, la rendre silencieuse.
--   2. Groupe ouvert, sur demande ou secret ; invitations par lien,
--      demandes, exclusions, journal de modération, chiffres.
-- ============================================================
alter table public.conversation_members add column if not exists archived_at timestamptz;
alter table public.conversation_members add column if not exists muted_until timestamptz;
grant update (archived_at, muted_until) on public.conversation_members to authenticated;
alter table public.group_members add column if not exists muted_until timestamptz;

create or replace function public.mute_group(p_group uuid, p_until timestamptz default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.group_members set muted_until = p_until where group_id = p_group and user_id = auth.uid();
$$;
revoke all on function public.mute_group(uuid, timestamptz) from public, anon;
grant execute on function public.mute_group(uuid, timestamptz) to authenticated;

-- Couper le son ou archiver ne regarde que soi : l'autre personne lit la
-- ligne (accusés de lecture, rôles), pas ces deux colonnes.
revoke select on public.conversation_members from anon, authenticated;
grant select (conversation_id, user_id, last_read_at) on public.conversation_members to authenticated;
revoke select on public.group_members from anon, authenticated;
grant select (group_id, user_id, role, joined_at) on public.group_members to authenticated;
create or replace function public.quiet_places()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'conversations', (select coalesce(jsonb_agg(jsonb_build_object('id', conversation_id, 'archived_at', archived_at, 'muted_until', muted_until)), '[]'::jsonb)
                        from public.conversation_members where user_id = auth.uid() and (archived_at is not null or muted_until > now())),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', group_id, 'muted_until', muted_until)), '[]'::jsonb)
                 from public.group_members where user_id = auth.uid() and muted_until > now()));
$$;
revoke all on function public.quiet_places() from public, anon;
grant execute on function public.quiet_places() to authenticated;

-- ── Qui voit le groupe, qui y entre ──
alter table public.groups add column if not exists visibility text not null default 'public';
alter table public.groups drop constraint if exists groups_visibility_check;
alter table public.groups add constraint groups_visibility_check check (visibility in ('public','demande','secret'));
alter table public.groups add column if not exists rules text not null default '';
alter table public.groups drop constraint if exists groups_rules_check;
alter table public.groups add constraint groups_rules_check check (char_length(rules) <= 2000);

create table if not exists public.group_bans (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  reason     text not null default '' check (char_length(reason) <= 200),
  banned_by  uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.group_join_requests (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  note       text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.group_invites (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  code       text not null unique default substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 20),
  created_by uuid references public.users(id) on delete set null,
  max_uses   integer check (max_uses between 1 and 1000),
  uses       integer not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.group_log (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  actor_id   uuid references public.users(id) on delete set null,
  target_id  uuid references public.users(id) on delete set null,
  action     text not null check (action in ('entree','accepte','refuse','exclu','banni','debanni','role','message_supprime','reglages')),
  detail     text not null default '' check (char_length(detail) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists group_log_group_idx on public.group_log (group_id, created_at desc);

create or replace function public.keeps_group(gid uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.groups g where g.id = gid and g.created_by = auth.uid())
      or coalesce(public.group_role(gid) in ('owner','moderator'), false);
$$;
revoke all on function public.keeps_group(uuid) from public;
grant execute on function public.keeps_group(uuid) to anon, authenticated;

alter table public.group_bans enable row level security;
alter table public.group_join_requests enable row level security;
alter table public.group_invites enable row level security;
alter table public.group_log enable row level security;
drop policy if exists group_bans_read on public.group_bans;
create policy group_bans_read on public.group_bans for select to authenticated using (user_id = (select auth.uid()) or public.keeps_group(group_id));
drop policy if exists group_join_requests_read on public.group_join_requests;
create policy group_join_requests_read on public.group_join_requests for select to authenticated using (user_id = (select auth.uid()) or public.keeps_group(group_id));
drop policy if exists group_join_requests_delete on public.group_join_requests;
create policy group_join_requests_delete on public.group_join_requests for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists group_invites_read on public.group_invites;
create policy group_invites_read on public.group_invites for select to authenticated using (public.keeps_group(group_id));
drop policy if exists group_invites_insert on public.group_invites;
create policy group_invites_insert on public.group_invites for insert to authenticated with check (created_by = (select auth.uid()) and public.keeps_group(group_id));
drop policy if exists group_invites_delete on public.group_invites;
create policy group_invites_delete on public.group_invites for delete to authenticated using (public.keeps_group(group_id));
drop policy if exists group_log_read on public.group_log;
create policy group_log_read on public.group_log for select to authenticated using (public.keeps_group(group_id));
revoke insert, update, delete on public.group_bans, public.group_log from anon, authenticated;
revoke insert, update on public.group_join_requests from anon, authenticated;
revoke update on public.group_invites from anon, authenticated;

-- Un groupe secret n'existe que pour ses membres ; ses salons non plus.
drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select using (
  (select auth.role()) = 'authenticated'
  and (visibility <> 'secret' or created_by = (select auth.uid()) or public.is_group_member(id))
);
drop policy if exists group_members_read on public.group_members;
create policy group_members_read on public.group_members for select using (
  (select auth.role()) = 'authenticated'
  and (user_id = (select auth.uid()) or exists (select 1 from public.groups g where g.id = group_id))
);
drop policy if exists channels_read on public.channels;
create policy channels_read on public.channels for select using (
  public.is_group_member(group_id)
  or (not is_private and exists (select 1 from public.groups g where g.id = group_id and g.visibility = 'public'))
);
-- On entre seul dans un groupe ouvert, jamais dans les autres, jamais après une exclusion.
drop policy if exists group_members_insert on public.group_members;
create policy group_members_insert on public.group_members for insert to authenticated with check (
  user_id = (select auth.uid())
  and (
    exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
    or (role = 'member'
        and exists (select 1 from public.groups g where g.id = group_id and g.visibility = 'public')
        and not exists (select 1 from public.group_bans b where b.group_id = group_members.group_id and b.user_id = (select auth.uid())))
  )
);

create or replace function public.notify_group_keepers(p_group uuid, p_actor uuid, p_note text)
returns void language sql security definer set search_path = public, pg_temp as $$
  select public.notify_member(k.id, p_actor, 'demande', p_note, '/groups/' || p_group || '?panneau=demandes')
    from (select g.created_by as id from public.groups g where g.id = p_group
          union select m.user_id from public.group_members m where m.group_id = p_group and m.role in ('owner','moderator')) k;
$$;
revoke all on function public.notify_group_keepers(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.request_group(p_group uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_group public.groups;
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  select * into v_group from public.groups where id = p_group and visibility = 'demande';
  if not found then raise exception 'groupe introuvable' using errcode = 'P0002'; end if;
  if exists (select 1 from public.group_bans where group_id = p_group and user_id = v_me) then
    raise exception 'ce groupe t''a exclu' using errcode = '42501';
  end if;
  if exists (select 1 from public.group_members where group_id = p_group and user_id = v_me) then return; end if;
  insert into public.group_join_requests (group_id, user_id, note) values (p_group, v_me, left(coalesce(p_note, ''), 300))
    on conflict (group_id, user_id) do update set note = excluded.note;
  perform public.notify_group_keepers(p_group, v_me, 'demande à rejoindre ' || v_group.name);
end;
$$;

create or replace function public.answer_group_request(p_group uuid, p_user uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_name text;
begin
  if not public.keeps_group(p_group) then raise exception 'réservé à l''équipe du groupe' using errcode = '42501'; end if;
  delete from public.group_join_requests where group_id = p_group and user_id = p_user;
  if not found then raise exception 'demande introuvable' using errcode = 'P0002'; end if;
  if p_accept then
    insert into public.group_members (group_id, user_id, role) values (p_group, p_user, 'member') on conflict do nothing;
    select name into v_name from public.groups where id = p_group;
    perform public.notify_member(p_user, auth.uid(), 'reponse', 't''a accepté dans ' || v_name, '/groups/' || p_group);
  end if;
  insert into public.group_log (group_id, actor_id, target_id, action) values (p_group, auth.uid(), p_user, case when p_accept then 'accepte' else 'refuse' end);
end;
$$;

-- Ce que montre un lien d'invitation avant d'entrer, même pour un groupe secret.
create or replace function public.group_invite_preview(p_code text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'description', g.description, 'emoji', g.emoji, 'member_count', g.member_count,
                            'rules', g.rules, 'member', exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid()))
    from public.group_invites i join public.groups g on g.id = i.group_id
   where i.code = p_code and auth.uid() is not null
     and (i.expires_at is null or i.expires_at > now()) and (i.max_uses is null or i.uses < i.max_uses);
$$;

create or replace function public.join_group_by_code(p_code text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_invite public.group_invites;
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  select * into v_invite from public.group_invites where code = p_code for update;
  if v_invite.id is null or v_invite.expires_at <= now() or v_invite.uses >= v_invite.max_uses then
    raise exception 'cette invitation n''est plus valable' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.group_bans where group_id = v_invite.group_id and user_id = v_me) then
    raise exception 'ce groupe t''a exclu' using errcode = '42501';
  end if;
  insert into public.group_members (group_id, user_id, role) values (v_invite.group_id, v_me, 'member') on conflict do nothing;
  if found then
    update public.group_invites set uses = uses + 1 where id = v_invite.id;
    delete from public.group_join_requests where group_id = v_invite.group_id and user_id = v_me;
    insert into public.group_log (group_id, actor_id, target_id, action, detail) values (v_invite.group_id, v_invite.created_by, v_me, 'entree', 'par invitation');
  end if;
  return v_invite.group_id;
end;
$$;

-- Inviter une personne : elle reçoit le lien dans ses notifications.
create or replace function public.invite_to_group(p_group uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text; v_name text;
begin
  if not public.keeps_group(p_group) then raise exception 'réservé à l''équipe du groupe' using errcode = '42501'; end if;
  if exists (select 1 from public.group_members where group_id = p_group and user_id = p_user) then
    raise exception 'déjà membre' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.group_bans where group_id = p_group and user_id = p_user) then
    raise exception 'cette personne est exclue du groupe' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.user_blocks where (blocker_id = p_user and blocked_id = auth.uid()) or (blocker_id = auth.uid() and blocked_id = p_user)) then
    raise exception 'invitation impossible' using errcode = '42501';
  end if;
  insert into public.group_invites (group_id, created_by, max_uses, expires_at)
    values (p_group, auth.uid(), 1, now() + interval '14 days') returning code into v_code;
  select name into v_name from public.groups where id = p_group;
  perform public.notify_member(p_user, auth.uid(), 'demande', 't''invite dans ' || v_name, '/groups/rejoindre/' || v_code);
end;
$$;

create or replace function public.ban_group_member(p_group uuid, p_user uuid, p_reason text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role text; v_owner uuid;
begin
  if not public.keeps_group(p_group) or p_user = auth.uid() then raise exception 'exclusion refusée' using errcode = '42501'; end if;
  select created_by into v_owner from public.groups where id = p_group;
  select role into v_role from public.group_members where group_id = p_group and user_id = p_user;
  -- Un modérateur n'exclut pas un autre modérateur ; personne n'exclut le créateur.
  if p_user = v_owner or (v_role in ('owner','moderator') and v_owner is distinct from auth.uid()) then
    raise exception 'exclusion refusée' using errcode = '42501';
  end if;
  insert into public.group_bans (group_id, user_id, reason, banned_by) values (p_group, p_user, left(coalesce(p_reason, ''), 200), auth.uid())
    on conflict (group_id, user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  delete from public.group_join_requests where group_id = p_group and user_id = p_user;
  update public.groups set members = array_remove(members, p_user) where id = p_group and p_user = any (members);
  insert into public.group_log (group_id, actor_id, target_id, action, detail) values (p_group, auth.uid(), p_user, 'banni', left(coalesce(p_reason, ''), 200));
end;
$$;

create or replace function public.unban_group_member(p_group uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.keeps_group(p_group) then raise exception 'réservé à l''équipe du groupe' using errcode = '42501'; end if;
  delete from public.group_bans where group_id = p_group and user_id = p_user;
  if found then insert into public.group_log (group_id, actor_id, target_id, action) values (p_group, auth.uid(), p_user, 'debanni'); end if;
end;
$$;

-- Le journal s'écrit seul : un rôle changé, un membre retiré, un message supprimé par l'équipe.
create or replace function public.log_group_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then return coalesce(new, old); end if;
  if tg_table_name = 'group_members' then
    if tg_op = 'UPDATE' and old.role is distinct from new.role then
      insert into public.group_log (group_id, actor_id, target_id, action, detail) values (new.group_id, v_me, new.user_id, 'role', new.role);
    elsif tg_op = 'DELETE' and old.user_id <> v_me and exists (select 1 from public.groups where id = old.group_id)
      and not exists (select 1 from public.group_bans where group_id = old.group_id and user_id = old.user_id) then
      insert into public.group_log (group_id, actor_id, target_id, action) values (old.group_id, v_me, old.user_id, 'exclu');
    end if;
  elsif tg_table_name = 'group_messages' then
    if old.author_id <> v_me and exists (select 1 from public.groups where id = old.group_id) then
      insert into public.group_log (group_id, actor_id, target_id, action) values (old.group_id, v_me, old.author_id, 'message_supprime');
    end if;
  elsif tg_table_name = 'groups' then
    if (old.visibility, old.rules, old.name) is distinct from (new.visibility, new.rules, new.name) then
      insert into public.group_log (group_id, actor_id, action, detail) values (new.id, v_me, 'reglages', new.visibility);
    end if;
    -- Un groupe ouvert n'a plus de file d'attente.
    if old.visibility <> 'public' and new.visibility = 'public' then
      insert into public.group_members (group_id, user_id, role) select group_id, user_id, 'member' from public.group_join_requests where group_id = new.id on conflict do nothing;
      delete from public.group_join_requests where group_id = new.id;
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function public.log_group_change() from public, anon, authenticated;
drop trigger if exists log_group_members on public.group_members;
create trigger log_group_members after update or delete on public.group_members for each row execute function public.log_group_change();
drop trigger if exists log_group_messages on public.group_messages;
create trigger log_group_messages after delete on public.group_messages for each row execute function public.log_group_change();
drop trigger if exists log_group_settings on public.groups;
create trigger log_group_settings after update on public.groups for each row execute function public.log_group_change();

create or replace function public.group_stats(p_group uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when not public.is_group_member(p_group) then null else jsonb_build_object(
    'members', (select count(*) from public.group_members where group_id = p_group),
    'joined', (select count(*) from public.group_members where group_id = p_group and joined_at > now() - interval '30 days'),
    'messages', (select count(*) from public.group_messages where group_id = p_group and created_at > now() - interval '30 days'),
    'writers', (select count(distinct author_id) from public.group_messages where group_id = p_group and created_at > now() - interval '30 days'),
    'days', (select jsonb_agg(coalesce(n.c, 0) order by d.day) from generate_series(current_date - 29, current_date, interval '1 day') d(day)
              left join (select created_at::date as day, count(*) as c from public.group_messages where group_id = p_group and created_at > current_date - 30 group by 1) n on n.day = d.day::date),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'messages', c.n) order by c.n desc), '[]'::jsonb)
                   from (select ch.name, count(m.id) as n from public.channels ch join public.group_messages m on m.channel_id = ch.id and m.created_at > now() - interval '30 days'
                          where ch.group_id = p_group group by ch.id, ch.name order by n desc limit 5) c),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url, 'messages', t.n) order by t.n desc), '[]'::jsonb)
              from (select author_id, count(*) as n from public.group_messages where group_id = p_group and created_at > now() - interval '30 days' group by 1 order by n desc limit 5) t
              join public.users u on u.id = t.author_id)
  ) end;
$$;

revoke all on function public.request_group(uuid, text), public.answer_group_request(uuid, uuid, boolean), public.group_invite_preview(text),
  public.join_group_by_code(text), public.invite_to_group(uuid, uuid), public.ban_group_member(uuid, uuid, text),
  public.unban_group_member(uuid, uuid), public.group_stats(uuid) from public, anon;
grant execute on function public.request_group(uuid, text), public.answer_group_request(uuid, uuid, boolean), public.group_invite_preview(text),
  public.join_group_by_code(text), public.invite_to_group(uuid, uuid), public.ban_group_member(uuid, uuid, text),
  public.unban_group_member(uuid, uuid), public.group_stats(uuid) to authenticated;
