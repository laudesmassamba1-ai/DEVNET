-- 120 — Exercices corrigés, examens et certificats.
--
--   shift180_exercises     l'exercice d'un jour est réussi, avec le code gardé ;
--   shift180_exams         une tentative d'examen : son tirage et sa note ;
--   shift180_certificates  un certificat de mois (1 à 6) ou le diplôme (7).
--
-- Un membre écrit ses exercices lui-même. Il lit ses examens et ses certificats
-- mais ne les écrit jamais : seul le serveur note et délivre. La page publique
-- d'un certificat est servie par le serveur, d'après son code.

create table if not exists public.shift180_exercises (
  user_id    uuid not null references public.users(id) on delete cascade,
  day_number smallint not null check (day_number between 1 and 180),
  passed_at  timestamptz not null default now(),
  code       text not null default '' check (char_length(code) <= 40000),
  primary key (user_id, day_number)
);

create table if not exists public.shift180_exams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  exam        smallint not null check (exam between 1 and 7),
  picks       jsonb not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       smallint,
  total       smallint not null check (total > 0),
  passed      boolean not null default false,
  check (score is null or score between 0 and total)
);
create index if not exists shift180_exams_user_idx on public.shift180_exams (user_id, exam, started_at desc);

create table if not exists public.shift180_certificates (
  code      text primary key check (code ~ '^DN-[A-Z0-9]{5}-[A-Z0-9]{5}$'),
  user_id   uuid not null references public.users(id) on delete cascade,
  exam      smallint not null check (exam between 1 and 7),
  name      text not null check (char_length(name) between 2 and 80),
  score     smallint not null check (score between 0 and 100),
  issued_at timestamptz not null default now(),
  unique (user_id, exam)
);

comment on table public.shift180_exercises is 'Exercices réussis par un membre, avec le code qui a réussi.';
comment on table public.shift180_exams is 'Tentatives d''examen. L''ordre des choix (picks) trahit les réponses : le membre ne le lit pas.';
comment on table public.shift180_certificates is 'Certificats délivrés par DevNet. `score` est un pourcentage.';

alter table public.shift180_exercises enable row level security;
alter table public.shift180_exams enable row level security;
alter table public.shift180_certificates enable row level security;

drop policy if exists "shift180_exercises_self" on public.shift180_exercises;
create policy "shift180_exercises_self" on public.shift180_exercises
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "shift180_exams_read" on public.shift180_exams;
create policy "shift180_exams_read" on public.shift180_exams
  for select using (user_id = auth.uid());

drop policy if exists "shift180_certificates_read" on public.shift180_certificates;
create policy "shift180_certificates_read" on public.shift180_certificates
  for select using (user_id = auth.uid());

revoke insert, update, delete on public.shift180_exams, public.shift180_certificates from authenticated, anon;

-- `picks` garde l'ordre des choix, donc la place des bonnes réponses.
revoke select on public.shift180_exams from authenticated, anon;
grant select (id, user_id, exam, started_at, finished_at, score, total, passed) on public.shift180_exams to authenticated;
