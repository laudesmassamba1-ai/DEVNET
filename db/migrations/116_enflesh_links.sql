-- 116 — Liaison Enflesh / Shift180, par personne.
--
-- Un membre DevNet peut relier son compte Enflesh Account (OAuth 2.1,
-- Enflesh API Standard v1) pour voir sa progression Shift180 (180 jours)
-- dans DevNet. Le lien est **par personne** : une seule ligne par
-- `user_id`, comme `github_connections` (004) et sa généralisation
-- (030). La liaison est consentie par l'utilisateur, révocable à tout
-- moment depuis Enflesh Account et depuis DevNet.
--
-- ## Ce qui n'est pas dans la table
--
-- Aucun jeton. Ni access_token (5 à 15 minutes), ni refresh_token : ils
-- vivent chiffrés dans un cookie `httpOnly` `devnet_enflesh`, path
-- `/api/enflesh`, comme le jeton GitHub (`lib/github/crypto.ts`). Une
-- fuite de RLS ne donne donc qu'un identifiant Enflesh (`usr_…`) et un
-- état, pas d'accès. La ligne décrit la liaison, pas le secret.
--
-- `enflesh_user_id` est l'identifiant stable Enflesh (`sub`, préfixé
-- `usr_…`) lu depuis le jeton d'accès vérifié côté serveur — jamais
-- fourni par le navigateur, jamais un UUID interne Shift180.
-- `scopes` sont ceux accordés au moment de la connexion (openid,
-- profile, shift180.progress.read, …). `status` est fermé :
-- active | revoked | error — l'état affiché, jamais le secret.

create table if not exists public.enflesh_links (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.users(id) on delete cascade,
  enflesh_user_id  text not null check (char_length(enflesh_user_id) between 3 and 128),
  scopes           text[] not null default '{}',
  status           text not null default 'active',
  connected_at     timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id)
);

-- L'état est fermé : un état libre rendrait tout affichage possible,
-- donc aucun fiable. Idempotent, comme la 030.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'enflesh_links_status_check'
       and conrelid = 'public.enflesh_links'::regclass
  ) then
    alter table public.enflesh_links
      add constraint enflesh_links_status_check
      check (status in ('active', 'revoked', 'error'));
  end if;
end $$;

comment on table public.enflesh_links is
  'Liaison consentie entre un compte DevNet et un compte Enflesh Account (OAuth 2.1). Aucun jeton en table : les jetons vivent chiffrés dans un cookie httpOnly.';
comment on column public.enflesh_links.enflesh_user_id is
  'Identifiant stable Enflesh (sub, préfixé usr_…), lu depuis le jeton vérifié côté serveur.';
comment on column public.enflesh_links.status is
  'active | revoked | error — l''état affiché, jamais le secret.';

-- RLS : strictement personnelle, comme les connexions GitHub. Ni lisible
-- ni modifiable par un autre, même membre du même projet.
alter table public.enflesh_links enable row level security;

drop policy if exists "enflesh_self_read" on public.enflesh_links;
create policy "enflesh_self_read" on public.enflesh_links for select
  using (user_id = auth.uid());

drop policy if exists "enflesh_self_write" on public.enflesh_links;
create policy "enflesh_self_write" on public.enflesh_links for insert
  with check (user_id = auth.uid());

drop policy if exists "enflesh_self_update" on public.enflesh_links;
create policy "enflesh_self_update" on public.enflesh_links for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "enflesh_self_delete" on public.enflesh_links;
create policy "enflesh_self_delete" on public.enflesh_links for delete
  using (user_id = auth.uid());

-- L'identité ne se réécrit pas : on peut faire évoluer l'état d'une
-- liaison, pas la réattribuer à quelqu'un d'autre. Changer de compte
-- Enflesh se fait en déconnectant puis reconnectant — deux gestes
-- explicites, pas une réécriture silencieuse.
revoke update (user_id, enflesh_user_id, connected_at)
  on public.enflesh_links from authenticated, anon;
