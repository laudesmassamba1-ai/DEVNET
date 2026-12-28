-- ============================================================
--  DEVNET — migration 131 : la cloche se rallume
-- ============================================================
-- Une notification de message est unique par personne et par conversation.
-- L'insertion suivante était ignorée même quand l'ancienne était déjà lue : après
-- la première lecture, plus aucun message de cette personne n'allumait la cloche.
-- La même ligne redevient donc non lue, à la date du nouveau message.

create or replace function public.notify_direct_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications as n
    (recipient_id, actor_id, kind, conversation_id, created_at)
  select p, new.author_id, 'message', new.conversation_id, new.created_at
    from unnest(
      (select c.participants from public.conversations c
        where c.id = new.conversation_id)
    ) as p
   where p is not null and p <> new.author_id
  on conflict (
    recipient_id, kind, coalesce(actor_id::text, ''), coalesce(post_id::text, ''), coalesce(comment_id::text, ''),
    coalesce(conversation_id, ''), coalesce(sanction_id::text, ''), coalesce(code_mention_id::text, ''),
    coalesce(live_id::text, ''), coalesce(link_path, ''),
    coalesce(case when kind in ('demande', 'reponse') then mention_message else null end, '')
  ) do update
    set read_at = null,
        created_at = greatest(n.created_at, excluded.created_at),
        -- Une notification rouverte peut de nouveau être annoncée sur l'appareil.
        push_sent_at = case when n.read_at is null then n.push_sent_at else null end;
  return new;
end;
$$;
