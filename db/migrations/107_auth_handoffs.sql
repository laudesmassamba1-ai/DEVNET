-- ============================================================
--  DEVNET — migration 107 : le dépôt de session vers le bureau
--
--  La coquille Linux/Windows charge le site déployé. Le bouton
--  « Continuer avec Google » doit ouvrir le **navigateur du système**
--  (Google refuse un OAuth dans une WebView embarquée), et le
--  navigateur ne partage pas ses cookies : la session naissait dans
--  le navigateur, jamais dans l'application.
--
--  Le callback dépose donc la session derrière un billet, que la
--  coquille échange contre un cookie. La table ne garde que des
--  empreintes SHA-256 et le jeton **scellé** (AES-GCM) : la lire ne
--  donne ni billet utilisable, ni session.
--
--  Rollback : drop table public.auth_handoffs.
-- ============================================================

create table if not exists public.auth_handoffs (
  -- SHA-256 du billet : l'identifiant en clair ne vit que dans l'URL.
  ticket_hash text primary key,
  -- SHA-256 du verifier : le secret du retrait ne quitte pas la page.
  verifier_hash text not null,
  -- Jeton de session scellé ; null tant que le callback n'a rien déposé.
  sealed_token text,
  expires_at timestamptz not null
);

create index if not exists auth_handoffs_expires_idx
  on public.auth_handoffs (expires_at);
