-- 092 — Jetons d'API personnels
--
-- Un jeton est créé depuis les paramètres, affiché une seule fois, puis
-- stocké sous forme de SHA-256. La base ne contient donc jamais le secret
-- utilisable : une lecture de la table ne permet pas de rejouer un appel.
--
-- Les portées restent volontairement minimales (`read`). Un jeton d'écriture
-- demandera une décision produit et une limitation plus stricte ; l'ouvrir
-- maintenant créerait une surface d'attaque sans usage.

create table if not exists public.api_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  prefix       text not null,
  token_hash   text not null unique,
  scopes       text[] not null default array['read']::text[],
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at   timestamptz,
  revoked_at   timestamptz
);

create index if not exists api_tokens_user_idx
  on public.api_tokens (user_id, created_at desc);

alter table public.api_tokens enable row level security;

drop policy if exists "api_tokens_read" on public.api_tokens;
create policy "api_tokens_read" on public.api_tokens
  for select using (auth.uid() = user_id);

drop policy if exists "api_tokens_insert" on public.api_tokens;
create policy "api_tokens_insert" on public.api_tokens
  for insert with check (auth.uid() = user_id);

drop policy if exists "api_tokens_revoke" on public.api_tokens;
create policy "api_tokens_revoke" on public.api_tokens
  for delete using (auth.uid() = user_id);

comment on table public.api_tokens is
  'Jetons d''API personnels, stockés hachés et révocables.';
