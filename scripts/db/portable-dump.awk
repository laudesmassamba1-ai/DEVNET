# Rend le SQL d'un dump rejouable chez un autre hébergeur.
#
#  - les options `pg_attver` n'existent que chez Neon : PostgreSQL les refuse ;
#  - parmi les droits, seuls ceux des rôles de DevNet sont gardés. Les autres
#    nomment des rôles de l'hébergeur d'origine (neon_superuser, supabase_admin).
#
# Les blocs COPY sont recopiés tels quels : une donnée n'est jamais filtrée.
copying { print; if ($0 == "\\.") copying = 0; next }
/^COPY .* FROM stdin;$/ { copying = 1; print; next }
/^ALTER TABLE .* SET \(pg_attver=[^)]*\);$/ { next }
/^ALTER DEFAULT PRIVILEGES .*;$/ { next }
/^(GRANT|REVOKE) .*;$/ {
  if ($0 ~ / (TO|FROM) (anon|authenticated|service_role|PUBLIC)( WITH GRANT OPTION)?;$/) print
  next
}
/^SET SESSION AUTHORIZATION / { next }
{ print }
