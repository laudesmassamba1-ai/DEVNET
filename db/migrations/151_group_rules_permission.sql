-- 151 — Déléguer l'édition des règles d'un salon sans déléguer sa configuration.
--
-- Le créateur reste seul à gérer le nom, la présentation, l'accès et les rôles.
-- Il peut attribuer le droit "regles" à un rôle personnalisé ; ce rôle peut
-- alors modifier uniquement le texte des règles via set_group_rules().
alter table public.group_roles drop constraint if exists group_roles_rights_check;
alter table public.group_roles add constraint group_roles_rights_check
  check (rights <@ array['epingler', 'effacer', 'canaux', 'inviter', 'exclure', 'annoncer', 'emojis', 'regles']);

create or replace function public.set_group_rules(p_group uuid, p_rules text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'session requise' using errcode = '42501';
  end if;
  if not public.group_can(p_group, 'regles') then
    raise exception 'réservé au créateur ou à un rôle autorisé' using errcode = '42501';
  end if;
  if char_length(coalesce(p_rules, '')) > 2000 then
    raise exception 'les règles ne peuvent pas dépasser 2000 caractères' using errcode = '22001';
  end if;

  update public.groups
     set rules = coalesce(p_rules, '')
   where id = p_group;
  if not found then
    raise exception 'salon introuvable' using errcode = 'P0002';
  end if;

  insert into public.group_log (group_id, actor_id, action, detail)
  values (p_group, auth.uid(), 'reglages', 'règles du salon modifiées');
end;
$$;

revoke all on function public.set_group_rules(uuid, text) from public, anon;
grant execute on function public.set_group_rules(uuid, text) to authenticated;
