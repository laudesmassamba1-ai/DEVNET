-- ============================================================
--  DEVNET — migration 125 : sécurité du compte
--
--  Second facteur (application de codes), codes de secours, clés
--  d'accès, et date de naissance. Ces cinq tables ne parlent qu'au
--  serveur : aucun droit pour `anon` ni `authenticated`, donc rien
--  n'en sort par la passerelle REST.
-- ============================================================
create table if not exists public.user_second_factor (
  user_id      uuid primary key references public.users(id) on delete cascade,
  -- Secret chiffré par l'enveloppe applicative, jamais en clair.
  secret_enc   text not null,
  confirmed_at timestamptz,
  -- Dernier pas de temps accepté : un code ne sert qu'une fois.
  last_step    bigint not null default 0,
  created_at   timestamptz not null default now()
);

create table if not exists public.user_recovery_codes (
  user_id   uuid not null references public.users(id) on delete cascade,
  code_hash text not null,
  used_at   timestamptz,
  primary key (user_id, code_hash)
);

create table if not exists public.user_passkeys (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users(id) on delete cascade,
  credential_id text not null unique check (char_length(credential_id) between 16 and 1400),
  -- Clé publique SPKI en base64, et son algorithme COSE (-7 ou -257).
  public_key    text not null check (char_length(public_key) <= 4000),
  algorithm     integer not null check (algorithm in (-7, -257)),
  counter       bigint not null default 0,
  label         text not null default 'Clé d''accès' check (char_length(label) between 1 and 60),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists user_passkeys_user_idx on public.user_passkeys (user_id);

create table if not exists public.auth_challenges (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.users(id) on delete cascade,
  kind       text not null check (kind in ('second_facteur','passkey_ajout','passkey_connexion')),
  token_hash text not null unique,
  challenge  text not null default '',
  attempts   smallint not null default 0,
  expires_at timestamptz not null
);
create index if not exists auth_challenges_expiry_idx on public.auth_challenges (expires_at);

create table if not exists public.user_birth (
  user_id    uuid primary key references public.users(id) on delete cascade,
  birth_date date not null,
  created_at timestamptz not null default now()
);

alter table public.user_second_factor enable row level security;
alter table public.user_recovery_codes enable row level security;
alter table public.user_passkeys enable row level security;
alter table public.auth_challenges enable row level security;
alter table public.user_birth enable row level security;
revoke all on public.user_second_factor, public.user_recovery_codes, public.user_passkeys, public.auth_challenges, public.user_birth
  from public, anon, authenticated;
