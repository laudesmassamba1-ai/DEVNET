-- 117 — Suivre Shift180 dans DevNet.
--
-- Shift180 est un parcours de 180 jours, en six mois. Le membre choisit les
-- mois qui l'intéressent et avance jour après jour. Il ne configure rien : le
-- catalogue (titres, résumés, points à valider) est lu par le serveur avec la
-- clé de DevNet ; seules les étapes de chacun sont écrites ici.
--
-- Deux tables :
--
--   shift180_courses  les mois suivis, une ligne par membre et par mois ;
--   shift180_days     l'avancement d'un jour : points cochés, date de fin.
--
-- Quitter un cours n'efface pas ce qui a été fait : `shift180_days` ne dépend
-- pas de `shift180_courses`. Le catalogue n'est pas copié : un titre corrigé
-- dans Shift180 l'est aussi ici.

create table if not exists public.shift180_courses (
  user_id      uuid not null references public.users(id) on delete cascade,
  month_number smallint not null check (month_number between 1 and 6),
  started_at   timestamptz not null default now(),
  primary key (user_id, month_number)
);

create table if not exists public.shift180_days (
  user_id    uuid not null references public.users(id) on delete cascade,
  day_number smallint not null check (day_number between 1 and 180),
  checks     smallint[] not null default '{}' check (cardinality(checks) <= 40),
  done_at    timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, day_number)
);

comment on table public.shift180_courses is
  'Les mois Shift180 qu''un membre suit dans DevNet.';
comment on table public.shift180_days is
  'Avancement d''un membre, jour par jour. `done_at` est nul tant que le jour n''est pas validé.';

alter table public.shift180_courses enable row level security;
alter table public.shift180_days enable row level security;

-- Personnel, en lecture comme en écriture : un apprentissage ne se montre que
-- si son auteur le publie lui-même sur le fil.
drop policy if exists "shift180_courses_self" on public.shift180_courses;
create policy "shift180_courses_self" on public.shift180_courses
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "shift180_days_self" on public.shift180_days;
create policy "shift180_days_self" on public.shift180_days
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
