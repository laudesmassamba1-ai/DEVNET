-- 115 · Supprimer un compte qui suit quelqu'un.
--
-- La migration 108 émet un événement quand un abonnement, une publication ou
-- un commentaire disparaît. Quand c'est le compte qui est supprimé, ces lignes
-- tombent en cascade : l'événement désignait alors un auteur déjà parti, la
-- clé étrangère de `event_outbox.actor` le refusait, et toute la suppression
-- échouait.
--
-- La colonne prévoit ce cas (`on delete set null`) : l'événement garde ses
-- identifiants dans `subject`, et son auteur devient nul.

create or replace function public.automation_emit_event(
  p_type        text,
  p_version     integer,
  p_actor       uuid,
  p_subject     jsonb,
  p_data        jsonb,
  p_correlation text default null
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.event_outbox
    (type, version, actor, subject, data, correlation_id)
  values
    (p_type, p_version,
     (select u.id from public.users u where u.id = p_actor),
     coalesce(p_subject, '{}'::jsonb),
     coalesce(p_data, '{}'::jsonb),
     p_correlation);
$$;
