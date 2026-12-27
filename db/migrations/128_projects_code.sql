-- ============================================================
--  DEVNET — migration 128 : projets — licence, archive, recherche
-- ============================================================
alter table public.projects add column if not exists license text not null default '';
alter table public.projects drop constraint if exists projects_license_check;
alter table public.projects add constraint projects_license_check
  check (license in ('','MIT','Apache-2.0','GPL-3.0','AGPL-3.0','LGPL-3.0','BSD-3-Clause','MPL-2.0','Unlicense','CC-BY-4.0','proprietaire'));
alter table public.projects add column if not exists archived_at timestamptz;

-- Archivé : on lit, on n'écrit plus. Seul le créateur rouvre.
create or replace function public.can_write_project(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects pr
    where pr.id = p
      and pr.archived_at is null
      and (
        pr.created_by = auth.uid()
        or public.is_group_member(pr.group_id)
        or exists (select 1 from public.project_members m
                   where m.project_id = p and m.user_id = auth.uid()
                     and m.role in ('owner', 'maintainer', 'editor'))
      )
  );
$$;
drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update
  using (created_by = (select auth.uid()) or public.can_write_project(id));

create or replace function public.guard_project_archive()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.archived_at is distinct from old.archived_at and auth.uid() is not null and old.created_by <> auth.uid() then
    raise exception 'seul le créateur archive un projet' using errcode = '42501';
  end if;
  if new.archived_at is not null and old.archived_at is null then new.archived_at := now(); new.seeking := false; end if;
  return new;
end;
$$;
revoke all on function public.guard_project_archive() from public, anon, authenticated;
drop trigger if exists guard_project_archive on public.projects;
create trigger guard_project_archive before update on public.projects for each row execute function public.guard_project_archive();

-- Chercher dans le code : un projet, ou tous ceux qu'on peut lire.
-- Les droits se vérifient une fois par projet, pas une fois par fichier.
create or replace function public.search_code(p_query text, p_project uuid default null, p_limit integer default 40)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select lower(trim(p_query)) as needle),
  readable as materialized (
    select pr.id, pr.name, pr.default_branch from public.projects pr
     where auth.uid() is not null and (p_project is null or pr.id = p_project)
       and (p_project is not null or pr.visibility = 'public') and public.can_read_project(pr.id)
  ),
  files as (
    select r.id as project_id, r.name as project, f.path, f.content
      from readable r join public.git_files f on f.project_id = r.id and f.branch = r.default_branch, q
     where char_length(q.needle) >= 2 and char_length(f.content) < 400000 and position(q.needle in lower(f.content)) > 0
     limit 200
  ),
  hits as (
    select f.project_id, f.project, f.path, l.n::int as line, left(l.text, 240) as text,
           row_number() over (partition by f.project_id, f.path order by l.n) as k
      from files f, q, lateral regexp_split_to_table(f.content, E'\n') with ordinality as l(text, n)
     where position(q.needle in lower(l.text)) > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object('project_id', project_id, 'project', project, 'path', path, 'line', line, 'text', text)), '[]'::jsonb)
    from (select * from hits where k <= 4 order by project, path, line limit least(greatest(p_limit, 1), 100)) h;
$$;
revoke all on function public.search_code(text, uuid, integer) from public, anon;
grant execute on function public.search_code(text, uuid, integer) to authenticated;
