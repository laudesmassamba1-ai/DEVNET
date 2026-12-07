-- Base technique de l'automatisation (D1).
--
-- Elle ne reçoit jamais de contenu métier : uniquement du suivi. La base de
-- vérité reste Neon. Tout est conçu pour être reconstruit à vide sans perte
-- métier — au pire, les événements sont redemandés à la boîte d'envoi.

-- Idempotence : une clé déjà vue ne sera jamais traitée deux fois.
create table if not exists idempotency (
  key         text primary key,
  created_at  integer not null
);

-- Suivi des événements reçus par le Worker (que le traitement soit immédiat
-- ou confié à un workflow).
create table if not exists events (
  id             text primary key,
  type           text not null,
  version        integer not null,
  status         text not null default 'received',
    -- received | processing | completed | retrying | failed | dead_letter
  attempts       integer not null default 0,
  correlation_id text,
  payload_hash   text not null,
  received_at    integer not null,
  updated_at     integer not null,
  workflow_id    text,
  last_error     text
);
create index if not exists events_status_idx on events (status, updated_at);
create index if not exists events_correlation_idx on events (correlation_id);

-- Historique des tentatives : comprendre une erreur sans deviner.
create table if not exists attempts (
  id          integer primary key autoincrement,
  event_id    text not null references events (id),
  attempted_at integer not null,
  outcome     text not null,   -- ok | retry | error | dead_letter
  detail      text
);
create index if not exists attempts_event_idx on attempts (event_id, attempted_at);

-- Quarantaine : ce que plus aucune reprise ne sauvera, et qu'un
-- administrateur peut rejouer depuis /internal/replay.
create table if not exists dead_letter (
  event_id    text primary key references events (id),
  quarantined_at integer not null,
  reason      text not null
);

-- Consommation : la donnée affichée par /internal/usage est comptée ici,
-- jamais inventée à l'écran.
create table if not exists usage (
  day        text not null,
  metric     text not null,
  count      integer not null default 0,
  primary key (day, metric)
);

-- Dernières opérations : le journal administratif, sans secret ni contenu
-- privé — uniquement des identifiants et des résultats.
create table if not exists activity (
  id        integer primary key autoincrement,
  at        integer not null,
  kind      text not null,
  summary   text not null
);
create index if not exists activity_at_idx on activity (at desc);
