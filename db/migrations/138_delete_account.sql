-- 138 — Un compte se supprime même s'il a écrit ou créé un salon.
--
-- Trois liens vers `users` bloquaient la suppression : la console et KICHUB HQ
-- répondaient « suppression impossible » pour tout membre ayant envoyé un seul
-- message. Ses messages partent avec lui, comme ses publications ; ses salons
-- restent à leurs membres, sans créateur.

alter table public.direct_messages drop constraint direct_messages_author_id_fkey;
alter table public.direct_messages add constraint direct_messages_author_id_fkey
  foreign key (author_id) references public.users(id) on delete cascade;

alter table public.group_messages drop constraint group_messages_author_id_fkey;
alter table public.group_messages add constraint group_messages_author_id_fkey
  foreign key (author_id) references public.users(id) on delete cascade;

alter table public.groups drop constraint groups_created_by_fkey;
alter table public.groups add constraint groups_created_by_fkey
  foreign key (created_by) references public.users(id) on delete set null;

-- « L'acteur disparaît, la notification reste » (migration 010). Mais deux
-- comptes effacés qui avaient fait la même chose à la même personne laissaient
-- deux lignes identiques : `notifications_event_uidx` refusait la seconde, et
-- le compte ne partait pas. Il ne reste alors qu'une ligne.
create or replace function public.merge_orphan_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.notifications n
   where n.id <> new.id
     and n.recipient_id = new.recipient_id
     and n.kind = new.kind
     and n.actor_id is null
     and n.post_id is not distinct from new.post_id
     and n.comment_id is not distinct from new.comment_id
     and coalesce(n.conversation_id, '') = coalesce(new.conversation_id, '')
     and n.sanction_id is not distinct from new.sanction_id
     and n.code_mention_id is not distinct from new.code_mention_id
     and n.live_id is not distinct from new.live_id
     and coalesce(n.link_path, '') = coalesce(new.link_path, '')
     and (new.kind not in ('demande', 'reponse')
          or coalesce(n.mention_message, '') = coalesce(new.mention_message, ''));
  return new;
end;
$$;
revoke all on function public.merge_orphan_notification() from public, anon, authenticated;

drop trigger if exists notifications_merge_orphan on public.notifications;
create trigger notifications_merge_orphan
  before update of actor_id on public.notifications
  for each row when (old.actor_id is not null and new.actor_id is null)
  execute function public.merge_orphan_notification();
