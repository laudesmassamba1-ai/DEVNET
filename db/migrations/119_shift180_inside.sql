-- 119 — Shift180 se suit entièrement dans DevNet.
--
-- Les leçons sont dans DevNet (`public/cours/shift180/`). Deux tables de plus :
--
--   shift180_chapters  les chapitres lus du cours facultatif, sans ordre imposé ;
--   shift180_accounts  le membre a relié son compte Shift180 avec un code.
--
-- Aucun code ni jeton ici : Shift180 tient le lien, on garde seulement le fait
-- qu'il existe, pour ne pas le lui redemander à chaque visite.

create table if not exists public.shift180_chapters (
  user_id        uuid not null references public.users(id) on delete cascade,
  chapter_number smallint not null check (chapter_number between 1 and 99),
  done_at        timestamptz not null default now(),
  primary key (user_id, chapter_number)
);

create table if not exists public.shift180_accounts (
  user_id   uuid primary key references public.users(id) on delete cascade,
  linked_at timestamptz not null default now()
);

comment on table public.shift180_chapters is
  'Chapitres du cours facultatif « Architecture des ordinateurs » lus par un membre.';
comment on table public.shift180_accounts is
  'Le membre a relié son compte Shift180. Le lien lui-même est tenu par Shift180.';

alter table public.shift180_chapters enable row level security;
alter table public.shift180_accounts enable row level security;

drop policy if exists "shift180_chapters_self" on public.shift180_chapters;
create policy "shift180_chapters_self" on public.shift180_chapters
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "shift180_accounts_self" on public.shift180_accounts;
create policy "shift180_accounts_self" on public.shift180_accounts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
