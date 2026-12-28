-- ============================================================
--  DEVNET — migration 134 : rôles du salon et mode lent
--
--  Un salon ne connaissait que créateur, modérateur et membre. Son créateur
--  peut maintenant créer des rôles à son nom, chacun avec les droits choisis :
--    epingler  épingler un message pour tous
--    effacer   effacer le message de quelqu'un d'autre
--    canaux    renommer un canal et régler son mode lent
--    inviter   inviter et répondre aux demandes d'entrée
--    exclure   exclure un simple membre
--  Créateur et modérateurs gardent tous ces droits.
--
--  Mode lent : un canal peut imposer une attente entre deux messages d'une
--  même personne. L'attente est tenue par la base, pas par l'écran, et ne
--  concerne ni l'équipe ni les rôles qui effacent.
--
--  Corrigé au passage :
--   · n'importe quel membre pouvait renommer n'importe quel canal en passant
--     par l'API ;
--   · un message pouvait se dire d'un autre salon que son canal.
--
--  Retour arrière : reprendre les fonctions de la migration 127 et les
--  policies ci-dessous avec `keeps_group`, puis supprimer les deux tables et
--  les colonnes `group_members.role_id` et `channels.slow_s`.
-- ============================================================

create table if not exists public.group_roles (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 24),
  rights text[] not null default '{}' check (rights <@ array['epingler', 'effacer', 'canaux', 'inviter', 'exclure']),
  created_at timestamptz not null default now(),
  constraint group_roles_in_group unique (group_id, id)
);
create unique index if not exists group_roles_name_uidx on public.group_roles (group_id, lower(btrim(name)));

alter table public.group_members add column if not exists role_id uuid;
alter table public.group_members drop constraint if exists group_members_role_id_fkey;
alter table public.group_members add constraint group_members_role_id_fkey
  foreign key (group_id, role_id) references public.group_roles (group_id, id) on delete set null (role_id);
create index if not exists group_members_role_id_idx on public.group_members (role_id) where role_id is not null;
-- La table n'ouvre ses colonnes qu'une par une depuis 127 : sans ceci, la liste
-- des membres est refusée en entier.
grant select (role_id) on public.group_members to authenticated;

alter table public.channels add column if not exists slow_s integer not null default 0;
alter table public.channels drop constraint if exists channels_slow_s_check;
alter table public.channels add constraint channels_slow_s_check check (slow_s in (0, 5, 15, 30, 60, 300, 900, 3600));

/** L'appelant a-t-il ce droit dans ce salon ? */
create or replace function public.group_can(gid uuid, p_right text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.keeps_group(gid)
      or exists (
           select 1 from public.group_members m
             join public.group_roles r on r.id = m.role_id and r.group_id = m.group_id
            where m.group_id = gid and m.user_id = auth.uid() and p_right = any (r.rights)
         );
$$;
revoke all on function public.group_can(uuid, text) from public;
grant execute on function public.group_can(uuid, text) to anon, authenticated, service_role;

-- Dix rôles par salon : au-delà, plus personne ne sait qui peut quoi.
create or replace function public.cap_group_roles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('group_roles'), hashtext(new.group_id::text));
  if (select count(*) from public.group_roles where group_id = new.group_id) >= 10 then
    raise exception 'dix rôles au plus' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists cap_group_roles on public.group_roles;
create trigger cap_group_roles before insert on public.group_roles for each row execute function public.cap_group_roles();

alter table public.group_roles enable row level security;
revoke all on public.group_roles from anon, authenticated;
grant select, insert, update, delete on public.group_roles to authenticated;
grant all on public.group_roles to service_role;

drop policy if exists group_roles_read on public.group_roles;
create policy group_roles_read on public.group_roles for select
  using (public.is_group_member(group_id) or exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid())));
drop policy if exists group_roles_insert on public.group_roles;
create policy group_roles_insert on public.group_roles for insert
  with check (exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid())));
drop policy if exists group_roles_update on public.group_roles;
create policy group_roles_update on public.group_roles for update
  using (exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid())))
  with check (exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid())));
drop policy if exists group_roles_delete on public.group_roles;
create policy group_roles_delete on public.group_roles for delete
  using (exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid())));

-- Entrer dans un salon ne donne jamais de rôle.
drop policy if exists group_members_insert on public.group_members;
create policy group_members_insert on public.group_members for insert
  with check (
    user_id = (select auth.uid())
    and role_id is null
    and (
      exists (select 1 from public.groups g where g.id = group_members.group_id and g.created_by = (select auth.uid()))
      or (
        role = 'member'
        and exists (select 1 from public.groups g where g.id = group_members.group_id and g.visibility = 'public')
        and not exists (select 1 from public.group_bans b where b.group_id = group_members.group_id and b.user_id = (select auth.uid()))
      )
    )
  );

drop policy if exists group_members_delete on public.group_members;
create policy group_members_delete on public.group_members for delete
  using (
    (select auth.uid()) = user_id
    or exists (select 1 from public.groups g where g.id = group_members.group_id and g.created_by = (select auth.uid()))
    or (public.group_role(group_id) in ('owner', 'moderator') and role = 'member')
    or (role = 'member' and role_id is null and public.group_can(group_id, 'exclure'))
  );

drop policy if exists gm_delete on public.group_messages;
create policy gm_delete on public.group_messages for delete
  using ((select auth.uid()) = author_id or public.group_can(group_id, 'effacer'));

drop policy if exists group_message_pins_insert on public.group_message_pins;
create policy group_message_pins_insert on public.group_message_pins for insert
  with check (
    public.group_can(group_id, 'epingler')
    and pinned_by = auth.uid()
    and exists (
      select 1 from public.group_messages gm
       where gm.id = group_message_pins.message_id and gm.group_id = group_message_pins.group_id and gm.channel_id = group_message_pins.channel_id
    )
  );
drop policy if exists group_message_pins_delete on public.group_message_pins;
create policy group_message_pins_delete on public.group_message_pins for delete using (public.group_can(group_id, 'epingler'));

drop policy if exists channels_update on public.channels;
create policy channels_update on public.channels for update
  using ((created_by = (select auth.uid()) and public.is_group_member(group_id)) or public.group_can(group_id, 'canaux'))
  with check ((created_by = (select auth.uid()) and public.is_group_member(group_id)) or public.group_can(group_id, 'canaux'));

drop policy if exists group_invites_read on public.group_invites;
create policy group_invites_read on public.group_invites for select using (public.group_can(group_id, 'inviter'));
drop policy if exists group_invites_insert on public.group_invites;
create policy group_invites_insert on public.group_invites for insert
  with check (created_by = (select auth.uid()) and public.group_can(group_id, 'inviter'));
drop policy if exists group_invites_delete on public.group_invites;
create policy group_invites_delete on public.group_invites for delete using (public.group_can(group_id, 'inviter'));
drop policy if exists group_join_requests_read on public.group_join_requests;
create policy group_join_requests_read on public.group_join_requests for select
  using (user_id = (select auth.uid()) or public.group_can(group_id, 'inviter'));
drop policy if exists group_bans_read on public.group_bans;
create policy group_bans_read on public.group_bans for select
  using (user_id = (select auth.uid()) or public.group_can(group_id, 'exclure'));

CREATE OR REPLACE FUNCTION public.notify_group_keepers(p_group uuid, p_actor uuid, p_note text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select public.notify_member(k.id, p_actor, 'demande', p_note, '/groups/' || p_group || '?panneau=demandes')
    from (select g.created_by as id from public.groups g where g.id = p_group
          union select m.user_id from public.group_members m where m.group_id = p_group and m.role in ('owner','moderator')
          union select m.user_id from public.group_members m join public.group_roles r on r.id = m.role_id
                 where m.group_id = p_group and 'inviter' = any (r.rights)) k;
$function$
;

CREATE OR REPLACE FUNCTION public.answer_group_request(p_group uuid, p_user uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_name text;
begin
  if not public.group_can(p_group, 'inviter') then raise exception 'réservé à l''équipe du groupe' using errcode = '42501'; end if;
  delete from public.group_join_requests where group_id = p_group and user_id = p_user;
  if not found then raise exception 'demande introuvable' using errcode = 'P0002'; end if;
  if p_accept then
    insert into public.group_members (group_id, user_id, role) values (p_group, p_user, 'member') on conflict do nothing;
    select name into v_name from public.groups where id = p_group;
    perform public.notify_member(p_user, auth.uid(), 'reponse', 't''a accepté dans ' || v_name, '/groups/' || p_group);
  end if;
  insert into public.group_log (group_id, actor_id, target_id, action) values (p_group, auth.uid(), p_user, case when p_accept then 'accepte' else 'refuse' end);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.invite_to_group(p_group uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_code text; v_name text;
begin
  if not public.group_can(p_group, 'inviter') then raise exception 'réservé à l''équipe du groupe' using errcode = '42501'; end if;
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
$function$
;

CREATE OR REPLACE FUNCTION public.ban_group_member(p_group uuid, p_user uuid, p_reason text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_role text; v_owner uuid;
begin
  if not public.group_can(p_group, 'exclure') or p_user = auth.uid() then raise exception 'exclusion refusée' using errcode = '42501'; end if;
  select created_by into v_owner from public.groups where id = p_group;
  select role into v_role from public.group_members where group_id = p_group and user_id = p_user;
  -- Un modérateur n'exclut pas un autre modérateur ; personne n'exclut le créateur.
  -- Un rôle créé par le salon n'exclut que les simples membres.
  if p_user = v_owner or (v_role in ('owner','moderator') and v_owner is distinct from auth.uid())
     or (not public.keeps_group(p_group) and exists (select 1 from public.group_members where group_id = p_group and user_id = p_user and role_id is not null)) then
    raise exception 'exclusion refusée' using errcode = '42501';
  end if;
  insert into public.group_bans (group_id, user_id, reason, banned_by) values (p_group, p_user, left(coalesce(p_reason, ''), 200), auth.uid())
    on conflict (group_id, user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  delete from public.group_join_requests where group_id = p_group and user_id = p_user;
  update public.groups set members = array_remove(members, p_user) where id = p_group and p_user = any (members);
  insert into public.group_log (group_id, actor_id, target_id, action, detail) values (p_group, auth.uid(), p_user, 'banni', left(coalesce(p_reason, ''), 200));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.unban_group_member(p_group uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not public.group_can(p_group, 'exclure') then raise exception 'réservé à l''équipe du groupe' using errcode = '42501'; end if;
  delete from public.group_bans where group_id = p_group and user_id = p_user;
  if found then insert into public.group_log (group_id, actor_id, target_id, action) values (p_group, auth.uid(), p_user, 'debanni'); end if;
end;
$function$
;

-- Donner ou retirer un rôle s'écrit dans le journal du salon.
create or replace function public.log_group_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.role_id is distinct from new.role_id then
    insert into public.group_log (group_id, actor_id, target_id, action, detail)
      values (new.group_id, auth.uid(), new.user_id, 'role', coalesce((select name from public.group_roles where id = new.role_id), new.role));
  end if;
  return null;
end;
$$;
drop trigger if exists log_group_role on public.group_members;
create trigger log_group_role after update of role_id on public.group_members for each row execute function public.log_group_role();

-- ── Mode lent ──
-- Le dernier envoi de chacun, tenu à part : effacer son message ou l'antidater
-- ne raccourcit pas l'attente.
create table if not exists public.channel_pace (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  last_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);
create index if not exists channel_pace_user_idx on public.channel_pace (user_id);
alter table public.channel_pace enable row level security;
revoke all on public.channel_pace from anon, authenticated;
grant all on public.channel_pace to service_role;

create or replace function public.keep_channel_pace()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_slow integer; v_group uuid; v_last timestamptz;
begin
  if new.channel_id is null then return new; end if;
  select slow_s, group_id into v_slow, v_group from public.channels where id = new.channel_id;
  if v_group is distinct from new.group_id then
    raise exception 'ce canal est dans un autre salon' using errcode = '42501';
  end if;
  if coalesce(v_slow, 0) = 0 or auth.uid() is null or public.group_can(v_group, 'effacer') then return new; end if;

  -- Une seule écriture dit oui ou non : deux envois au même instant n'en
  -- laissent passer qu'un.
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
drop trigger if exists keep_channel_pace on public.group_messages;
create trigger keep_channel_pace before insert on public.group_messages for each row execute function public.keep_channel_pace();

comment on column public.channels.slow_s is 'Secondes d''attente entre deux messages d''une même personne ; 0 : aucune.';
comment on table public.group_roles is 'Rôles créés par un salon, avec leurs droits. Posés par le créateur du salon.';
comment on table public.channel_pace is 'Dernier envoi de chacun dans un canal lent. Tenu par la base seule.';
