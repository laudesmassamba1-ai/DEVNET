-- 153 — Sérialiser l'entrée publique et le bannissement d'un membre.
--
-- La migration 152 centralise l'entrée publique. Cette version verrouille
-- aussi la ligne du salon ; ban_group_member prend le même verrou avant
-- d'inscrire une exclusion. Ainsi, si les deux gestes arrivent ensemble :
--   - le bannissement passe d'abord : l'entrée voit l'exclusion et échoue ;
--   - l'entrée passe d'abord : le bannissement retire ensuite l'adhésion.
-- Aucun état intermédiaire ne laisse un membre banni dans le salon.

create or replace function public.join_public_group(p_group uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_visibility text;
begin
  if v_me is null then
    raise exception 'session requise' using errcode = '42501';
  end if;

  -- Même verrou que ban_group_member : décision atomique entrée/exclusion.
  select g.visibility
    into v_visibility
    from public.groups g
   where g.id = p_group
   for update;

  if not found then
    raise exception 'salon introuvable' using errcode = 'P0002';
  end if;
  if v_visibility <> 'public' then
    raise exception 'ce salon n''est pas ouvert' using errcode = '42501';
  end if;
  if exists (
    select 1
      from public.group_bans b
     where b.group_id = p_group
       and b.user_id = v_me
  ) then
    raise exception 'ce salon t''a exclu' using errcode = '42501';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (p_group, v_me, 'member')
  on conflict (group_id, user_id) do nothing;

  return exists (
    select 1
      from public.group_members m
     where m.group_id = p_group
       and m.user_id = v_me
  );
end;
$$;

create or replace function public.ban_group_member(p_group uuid, p_user uuid, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_owner uuid;
begin
  -- Même ligne verrouillée que join_public_group avant de vérifier le membre.
  select g.created_by
    into v_owner
    from public.groups g
   where g.id = p_group
   for update;

  if v_owner is null
     or not public.group_can(p_group, 'exclure')
     or p_user = auth.uid() then
    raise exception 'exclusion refusée' using errcode = '42501';
  end if;

  select m.role
    into v_role
    from public.group_members m
   where m.group_id = p_group
     and m.user_id = p_user;

  -- Un modérateur n'exclut pas un autre modérateur ; personne n'exclut le créateur.
  -- Un rôle personnalisé ne peut exclure que les membres sans rôle attribué.
  if p_user = v_owner
     or (v_role in ('owner', 'moderator') and v_owner is distinct from auth.uid())
     or (
       not public.keeps_group(p_group)
       and exists (
         select 1 from public.group_members m
          where m.group_id = p_group
            and m.user_id = p_user
            and m.role_id is not null
       )
     ) then
    raise exception 'exclusion refusée' using errcode = '42501';
  end if;

  insert into public.group_bans (group_id, user_id, reason, banned_by)
  values (p_group, p_user, left(coalesce(p_reason, ''), 200), auth.uid())
  on conflict (group_id, user_id)
  do update set reason = excluded.reason, banned_by = excluded.banned_by;

  delete from public.group_members
   where group_id = p_group
     and user_id = p_user;

  delete from public.group_join_requests
   where group_id = p_group
     and user_id = p_user;

  update public.groups
     set members = array_remove(members, p_user)
   where id = p_group
     and p_user = any (members);

  insert into public.group_log (group_id, actor_id, target_id, action, detail)
  values (p_group, auth.uid(), p_user, 'banni', left(coalesce(p_reason, ''), 200));
end;
$$;

revoke all on function public.join_public_group(uuid) from public, anon;
grant execute on function public.join_public_group(uuid) to authenticated;
revoke all on function public.ban_group_member(uuid, uuid, text) from public, anon;
grant execute on function public.ban_group_member(uuid, uuid, text) to authenticated;
revoke all on function public.set_group_rules(uuid, text) from public, anon;
grant execute on function public.set_group_rules(uuid, text) to authenticated;

comment on function public.join_public_group(uuid) is
  'Adhésion publique idempotente ; sérialisée avec le bannissement du même salon.';
comment on function public.ban_group_member(uuid, uuid, text) is
  'Bannissement d’un membre ; sérialisé avec l’adhésion publique du même salon.';
