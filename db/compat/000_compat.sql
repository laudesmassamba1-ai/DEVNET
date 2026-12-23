-- ============================================================
--  000_compat.sql — couche de compatibilité PostgreSQL direct
--
--  Les migrations 001…040 ont été écrites pour Supabase : elles
--  supposent des rôles (`anon`, `authenticated`, `service_role`),
--  un schéma `auth` avec `auth.uid()` / `auth.role()`, une
--  publication `supabase_realtime` et `digest()` dans `extensions`.
--
--  Ce fichier recrée **ces noms**, pas Supabase : aucune requête ne
--  sort de la base, aucune clé n'est nécessaire. Il est le seul
--  endroit où un nom propre à un hébergeur a le droit d'exister
--  (règle d'indépendance du projet).
--
--  Idempotent : peut être rejoué sur une base déjà préparée.
--  Exécuté par `npm run db:migrate`, avant les migrations, et suivi
--  dans `public.schema_migrations` comme n'importe quelle migration.
-- ============================================================

-- ── Rôles attendus par les politiques RLS ──────────────────
-- `nologin` : ces rôles ne servent qu'à porter des droits, la
-- connexion se fait par un autre rôle (voir ADR 0004 et §5.2).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

-- ── Extensions ─────────────────────────────────────────────
-- `pgcrypto` vit dans `extensions` : la migration 023 appelle
-- `extensions.digest(...)` en le qualifiant explicitement.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ── Schéma `auth` minimal ──────────────────────────────────
-- Sur une base PostgreSQL directe (Neon), ce fichier crée le schéma
-- `auth` attendu par les migrations. Sur Supabase, `auth` appartient à
-- l'authentification gérée : on ne touche ni à ses tables ni à ses
-- fonctions, et on laisse la plateforme à ses droits.
do $$
begin
  if not exists (
    select 1 from information_schema.tables
    where table_schema = 'auth' and table_name = 'users'
  ) then
    execute 'create schema if not exists auth';
    execute $ddl$
      create table if not exists auth.users (
        id                 uuid primary key default gen_random_uuid(),
        email              text not null default '',
        raw_user_meta_data jsonb not null default '{}'::jsonb,
        created_at         timestamptz not null default now()
      )
    $ddl$;
  end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'uid'
  ) then
    execute $ddl$
      create or replace function auth.uid()
      returns uuid language sql stable as $fn$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $fn$
    $ddl$;
  end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'role'
  ) then
    execute $ddl$
      create or replace function auth.role()
      returns text language sql stable as $fn$
        select nullif(current_setting('request.jwt.claim.role', true), '');
      $fn$
    $ddl$;
  end if;
end
$$;

-- ── Publication temps réel ─────────────────────────────────
-- Les migrations font `alter publication supabase_realtime add table`.
-- Sans cette publication, elles échouent dès la 001. Elle ne sert à
-- rien en PostgreSQL direct (le temps réel passera par du polling)
-- mais elle évite de réécrire l'historique.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'create publication supabase_realtime';
  end if;
end
$$;

-- ── Droits de base ─────────────────────────────────────────
-- Sur Supabase, le rôle applicatif n'est pas propriétaire du schéma
-- `auth` : ces GRANT sont alors laissés à la plateforme.
do $$
begin
  begin
    execute 'grant usage on schema auth to anon, authenticated, service_role';
    execute 'grant execute on function auth.uid() to anon, authenticated, service_role';
    execute 'grant execute on function auth.role() to anon, authenticated, service_role';
  exception when insufficient_privilege then
    raise notice 'droits sur auth laissés à la plateforme';
  end;

  begin
    execute 'grant usage on schema public to anon, authenticated, service_role';
    execute 'alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role';
    execute 'alter default privileges in schema public grant usage, select on sequences to anon, authenticated, service_role';
  exception when insufficient_privilege then
    raise notice 'droits par défaut sur public laissés à la plateforme';
  end;
end
$$;

-- ── `search_path` de la base ───────────────────────────────
-- Nouvelle sessions uniquement : `public` d'abord, puis `extensions`.
do $$
begin
  if current_setting('is_superuser') = 'on'
     or pg_has_role(current_user, 'pg_database_owner', 'member')
     or pg_has_role(
          current_user,
          (select datdba from pg_database where datname = current_database()),
          'member'
        )
  then
    execute format(
      'alter database %I set search_path = public, extensions',
      current_database()
    );
  else
    -- Rôle applicatif non propriétaire : le fournisseur peut interdire
    -- ALTER DATABASE. Le search_path du rôle suffit à la migration ; les
    -- appels à `extensions.digest(...)` restent qualifiés.
    begin
      execute format(
        'alter role %I set search_path = public, extensions',
        current_user
      );
    exception when insufficient_privilege then
      raise notice 'search_path non modifié : % n''a pas les droits nécessaires', current_user;
    end;
  end if;
end
$$;
