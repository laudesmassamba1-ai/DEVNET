-- 150 — Adhésions publiques et délégation explicite de la gestion des règles.
--
-- Les opérations privilégiées passent par des fonctions étroites : rejoindre
-- un salon public, ou modifier uniquement son règlement. Les droits de
-- modération restent distincts des droits de configuration.
 
-- Un visiteur connecté rejoint un salon public sans écrire directement la
-- table d'adhésion. L'opération est idempotente et vérifie les exclusions.
create or replace function public.join_public_group(p_group uuid)
returns uuid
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

  select visibility into v_visibility
    from public.groups
   where id = p_group
   for update;

  if not found then
    raise exception 'salon introuvable' using errcode = 'P0002';
  end if;
  if v_visibility <> 'public' then
    raise exception 'ce salon n''est pas ouvert à tous' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.group_bans
     where group_id = p_group and user_id = v_me
  ) then
    raise exception 'ce salon t''a exclu' using errcode = '42501';
  end if;

  insert into public.group_members (group_id, user_id, role, role_id)
  values (p_group, v_me, 'member', null)
  on conflict (group_id, user_id) do nothing;

  return p_group;
end;
$$;
revoke all on function public.join_public_group(uuid) from public, anon;
grant execute on function public.join_public_group(uuid) to authenticated;

-- Le créateur décide qui peut gérer le contenu communautaire. La modération
-- (file, signalements, exclusions) demeure un droit distinct.
alter table public.community_members
  add column if not exists can_manage_content boolean not null default false;

create or replace function public.community_can_manage_content(p_community uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.communities c
     where c.id = p_community and c.created_by = auth.uid()
  ) or exists (
    select 1 from public.community_members m
     where m.community_id = p_community
       and m.user_id = auth.uid()
       and m.can_manage_content
  );
$$;
revoke all on function public.community_can_manage_content(uuid) from public;
grant execute on function public.community_can_manage_content(uuid) to authenticated, service_role;

-- Ni l'adhésion ni le rôle ne permettent de s'accorder soi-même cette
-- permission : seul le créateur de la communauté peut la modifier.
create or replace function public.guard_community_content_permission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.can_manage_content := false;
    return new;
  end if;

  if new.can_manage_content is distinct from old.can_manage_content
     and not exists (
       select 1 from public.communities c
        where c.id = old.community_id and c.created_by = auth.uid()
     ) then
    raise exception 'seul le créateur peut déléguer la gestion du contenu'
      using errcode = '42501';
  end if;

  return new;
end;
$$;
revoke all on function public.guard_community_content_permission() from public, anon, authenticated;
drop trigger if exists guard_community_content_permission on public.community_members;
create trigger guard_community_content_permission
before insert or update of can_manage_content on public.community_members
for each row execute function public.guard_community_content_permission();

-- Règles, étiquettes et guides : créateur ou personne explicitement déléguée.
do $$
declare t text;
begin
  foreach t in array array['community_rules', 'community_flairs', 'community_pages'] loop
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format(
      'create policy %1$s_write on public.%1$s for insert with check (public.community_can_manage_content(community_id))',
      t
    );

    execute format('drop policy if exists %1$s_change on public.%1$s', t);
    execute format(
      'create policy %1$s_change on public.%1$s for update using (public.community_can_manage_content(community_id)) with check (public.community_can_manage_content(community_id))',
      t
    );

    execute format('drop policy if exists %1$s_drop on public.%1$s', t);
    execute format(
      'create policy %1$s_drop on public.%1$s for delete using (public.community_can_manage_content(community_id))',
      t
    );
  end loop;
end $$;

-- my_communities expose le droit courant à l'interface sans inférer celui-ci
-- du rôle de modération.
create or replace function public.my_communities()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.community_id,
    'role', m.role,
    'notify', m.notify,
    'flair_id', m.flair_id,
    'can_manage_content', public.community_can_manage_content(m.community_id),
    'fresh', (
      select count(*) from (
        select 1 from public.posts p
         where p.community_id = m.community_id
           and p.state = ''
           and p.created_at > m.seen_at
           and p.author_id <> m.user_id
         limit 99
      ) seen
    ),
    'waiting', case when m.role = 'member' then 0 else
      (select count(*) from public.posts p where p.community_id = m.community_id and p.state = 'attente')
      + (select count(distinct coalesce(r.post_id, r.comment_id)) from public.community_reports r where r.community_id = m.community_id and r.handled_at is null)
      + (select count(*) from public.community_requests r where r.community_id = m.community_id)
    end
  )), '[]'::jsonb)
  from public.community_members m
  where m.user_id = auth.uid();
$$;
revoke all on function public.my_communities() from public, anon;
grant execute on function public.my_communities() to authenticated;

-- Le droit "regles" est délégué par rôle personnalisé. Un modérateur ne
-- reçoit pas ce droit implicitement ; tous les autres droits gardent leur
-- comportement existant.
alter table public.group_roles drop constraint if exists group_roles_rights_check;
alter table public.group_roles add constraint group_roles_rights_check
  check (rights <@ array['epingler', 'effacer', 'canaux', 'inviter', 'exclure', 'annoncer', 'emojis', 'regles']);

create or replace function public.group_can(gid uuid, p_right text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_right = 'regles' then
      exists (select 1 from public.groups g where g.id = gid and g.created_by = auth.uid())
      or exists (
        select 1
          from public.group_members m
          join public.group_roles r on r.id = m.role_id and r.group_id = m.group_id
         where m.group_id = gid
           and m.user_id = auth.uid()
           and p_right = any(r.rights)
      )
    else
      public.keeps_group(gid)
      or exists (
        select 1
          from public.group_members m
          join public.group_roles r on r.id = m.role_id and r.group_id = m.group_id
         where m.group_id = gid
           and m.user_id = auth.uid()
           and p_right = any(r.rights)
      )
  end;
$$;
revoke all on function public.group_can(uuid, text) from public;
grant execute on function public.group_can(uuid, text) to anon, authenticated, service_role;

-- Les rôles délégués peuvent modifier le texte des règles via cette seule
-- fonction. Ils ne peuvent pas changer le nom, la visibilité ou les membres.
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
  if char_length(coalesce(p_rules, '')) > 2000 then
    raise exception 'les règles font 2 000 caractères au plus' using errcode = '22001';
  end if;
  if not public.group_can(p_group, 'regles') then
    raise exception 'réservé au créateur ou aux rôles autorisés' using errcode = '42501';
  end if;

  update public.groups
     set rules = btrim(coalesce(p_rules, ''))
   where id = p_group;
  if not found then
    raise exception 'salon introuvable' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_group_rules(uuid, text) from public, anon;
grant execute on function public.set_group_rules(uuid, text) to authenticated;
