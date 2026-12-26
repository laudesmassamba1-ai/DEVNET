-- 114 · Changer un vote de sens.
--
-- La migration 111 a donné deux sens à `post_likes`, mais la table n'avait
-- de règle que pour lire, poser et retirer. Passer de ▲ à ▼ est une
-- modification : sans règle, la base n'y touchait aucune ligne et répondait
-- « réussi ». Le vote revenait à son ancien sens au rechargement.

drop policy if exists "post_likes_update" on public.post_likes;
create policy "post_likes_update" on public.post_likes
  for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Seul le sens se modifie. Déplacer un vote vers une autre publication
-- laisserait un score faux sur la première.
revoke update on public.post_likes from anon, authenticated;
grant update (vote) on public.post_likes to authenticated;

-- Un ▼ n'est pas un « j'aime » : il n'annonce plus rien à l'auteur.
create or replace function public.notify_post_like()
returns trigger
language plpgsql
security definer
set search_path = public as $$
declare
  v_author uuid;
begin
  if new.vote <> 1 then
    return new;
  end if;
  select author_id into v_author from public.posts where id = new.post_id;
  perform public.raise_notification(v_author, new.user_id, 'like', new.post_id);
  return new;
end;
$$;
