-- 139 — La racine d'un fork se remplit toute seule.
--
-- `project_forks.root_project_id` est NOT NULL (025), mais l'insertion côté
-- client ne l'envoyait pas : chaque fork échouait avec « null value in column
-- "root_project_id" of relation "project_forks" violates not-null constraint »,
-- après que le dépôt avait déjà été copié. La migration 025 annonçait qu'elle
-- serait « déduite à l'insertion » : c'est ce trigger qui tient la promesse,
-- pour tout chemin d'écriture (client, script, outil d'admin).
--
-- Règle : si la source est elle-même un fork, la racine est la racine de la
-- source ; sinon la racine est la source.

create or replace function public.project_forks_fill_root()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.root_project_id is null then
    select pf.root_project_id into new.root_project_id
      from public.project_forks pf
     where pf.fork_id = new.source_id;
    new.root_project_id := coalesce(new.root_project_id, new.source_id);
  end if;
  return new;
end;
$$;
revoke all on function public.project_forks_fill_root() from public, anon, authenticated;

drop trigger if exists project_forks_fill_root on public.project_forks;
create trigger project_forks_fill_root
  before insert on public.project_forks
  for each row execute function public.project_forks_fill_root();

-- Les lignes déjà écrites sans racine (s'il y en a) prennent la règle.
update public.project_forks pf
   set root_project_id = coalesce(
         (select parent.root_project_id from public.project_forks parent where parent.fork_id = pf.source_id),
         pf.source_id)
 where pf.root_project_id is null;
