-- 152 — Entrée publique des salons, vérifiée et idempotente.
--
-- Les deux écrans d'adhésion doivent appliquer exactement la même règle :
-- une session authentifiée peut rejoindre un salon public, sauf si elle est
-- bannie. Les salons "sur demande" et secrets gardent leurs parcours dédiés.
-- La fonction renvoie true dès que l'appelant est membre après l'opération.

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

  select g.visibility
    into v_visibility
    from public.groups g
   where g.id = p_group;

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
  on conflict do nothing;

  return exists (
    select 1
      from public.group_members m
     where m.group_id = p_group
       and m.user_id = v_me
  );
end;
$$;

revoke all on function public.join_public_group(uuid) from public, anon;
grant execute on function public.join_public_group(uuid) to authenticated;
