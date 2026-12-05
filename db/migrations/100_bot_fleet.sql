-- 100 — Flotte de bots : exécutions et constats
--
-- Les sentinelles existantes rendent un rapport en mémoire. La tour a besoin
-- de savoir **quand** elles ont tourné, ce qu'elles ont vu et ce qu'elles ont
-- fait. On conserve donc un historique borné, lisible par les seuls profils
-- de confiance.
--
-- Ce que la table ne contient pas : aucun texte de message, aucune adresse,
-- aucun contenu copié. Un constat porte un titre, une preuve agrégée et
-- l'action éventuelle — jamais la donnée personnelle qui l'a déclenché.
--
-- Les bots n'écrivent que par le pool serveur ; `authenticated` ne peut que
-- lire, et seulement avec `can_view_trust_safety()`.

create table if not exists public.bot_runs (
  id          uuid primary key default gen_random_uuid(),
  trigger_kind text not null default 'manual'
                check (trigger_kind in ('manual', 'cron')),
  actor_id    uuid references public.users(id) on delete set null,
  status      text not null default 'ok'
                check (status in ('ok', 'warning', 'critical', 'failed')),
  findings    integer not null default 0 check (findings >= 0),
  critical    integer not null default 0 check (critical >= 0),
  duration_ms integer not null default 0 check (duration_ms >= 0),
  summary     jsonb not null default '{}'::jsonb,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists bot_runs_recent_idx
  on public.bot_runs (started_at desc);

create table if not exists public.bot_findings (
  id         uuid primary key default gen_random_uuid(),
  run_id     uuid not null references public.bot_runs(id) on delete cascade,
  bot        text not null check (char_length(bot) between 1 and 40),
  severity   text not null check (severity in ('info', 'warning', 'critical')),
  title      text not null check (char_length(title) between 1 and 160),
  detail     text not null default '' check (char_length(detail) <= 2000),
  evidence   jsonb not null default '{}'::jsonb,
  action     text not null default '' check (char_length(action) <= 240),
  created_at timestamptz not null default now()
);

create index if not exists bot_findings_run_idx
  on public.bot_findings (run_id, created_at desc);

alter table public.bot_runs enable row level security;
alter table public.bot_findings enable row level security;

drop policy if exists bot_runs_read on public.bot_runs;
create policy bot_runs_read
  on public.bot_runs for select to authenticated
  using (public.can_view_trust_safety());

drop policy if exists bot_findings_read on public.bot_findings;
create policy bot_findings_read
  on public.bot_findings for select to authenticated
  using (public.can_view_trust_safety());

revoke insert, update, delete on public.bot_runs from anon, authenticated;
revoke insert, update, delete on public.bot_findings from anon, authenticated;
grant select on public.bot_runs to authenticated;
grant select on public.bot_findings to authenticated;

comment on table public.bot_runs is
  'Exécutions de la flotte de bots : déclencheur, verdict, durée, résumé agrégé.';
comment on table public.bot_findings is
  'Constats des bots : preuve agrégée et action, jamais le contenu source.';
