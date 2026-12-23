-- ============================================================
--  055 — Une adresse email ne désigne qu'un compte
--
--  Sur une base PostgreSQL directe (Neon), `auth.users` est la table
--  d'identité créée par 000_compat.sql. Sur Supabase, `auth.users`
--  appartient à l'authentification gérée : son index unique d'adresse
--  est déjà tenu par la plateforme et le rôle applicatif n'en est pas
--  propriétaire. On ne pose l'index local que lorsque c'est possible.
-- ============================================================

do $$
begin
  if exists (
    select 1 from pg_tables
    where schemaname = 'auth' and tablename = 'users' and tableowner = current_user
  ) then
    execute 'create unique index if not exists auth_users_email_lower_uidx on auth.users (lower(email)) where email <> ''''';
  else
    raise notice 'auth.users appartient à l''hébergeur : index unique laissé à la plateforme';
  end if;
end
$$;
