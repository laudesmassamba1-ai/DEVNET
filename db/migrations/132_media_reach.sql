-- ============================================================
--  DEVNET — migration 132 : l'image suit la publication
--
--  `media_file_is_private` regardait les messages, les salons et les
--  stories, jamais les publications. L'image d'une publication « abonnés »
--  ou « privée », ou celle d'un compte privé, était donc servie comme
--  publique à quiconque avait son adresse.
--
--  Désormais un fichier est privé dès qu'une publication restreinte s'en
--  sert, sauf si une publication ouverte à tous montre le même fichier.
--  La lecture suit exactement la règle de `posts_read`.
--
--  Les index servent aussi à la vitesse : chaque image affichée parcourait
--  jusqu'ici tous les messages, tous les messages de salon et toutes les
--  stories pour savoir si elle était privée.
--
--  Retour arrière : reprendre les deux fonctions de la migration 081.
-- ============================================================

create index if not exists posts_media_path_idx on public.posts (public.media_path_of(media_url)) where media_url <> '';
create index if not exists direct_messages_media_path_idx on public.direct_messages (public.media_path_of(media_url)) where media_url <> '';
create index if not exists group_messages_media_path_idx on public.group_messages (public.media_path_of(media_url)) where media_url <> '';
create index if not exists stories_media_path_idx on public.stories (public.media_path_of(media_url)) where media_url <> '';

/** Une publication que tout le monde peut voir montre-t-elle ce fichier ? */
create or replace function public.media_shown_openly(target_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts p
      left join public.users u on u.id = p.author_id
     where p.media_url <> ''
       and public.media_path_of(p.media_url) = target_path
       and p.visibility = 'public'
       and not coalesce(u.is_private, false)
  );
$$;

create or replace function public.media_file_is_private(target_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
           exists (select 1 from public.direct_messages dm
                    where dm.media_url <> '' and public.media_path_of(dm.media_url) = target_path)
        or exists (select 1 from public.group_messages gm
                    where gm.media_url <> '' and public.media_path_of(gm.media_url) = target_path)
        or exists (select 1 from public.stories s
                    where s.media_url <> '' and public.media_path_of(s.media_url) = target_path)
        or exists (select 1 from public.posts p
                    where p.media_url <> '' and public.media_path_of(p.media_url) = target_path)
         )
     and not public.media_shown_openly(target_path);
$$;

create or replace function public.can_read_media_file(target_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not public.media_file_is_private(target_path)
      or exists (
           select 1 from public.media_files mf
            where mf.path = target_path
              and mf.owner_id = auth.uid()
         )
      or exists (
           select 1
             from public.stories s
             join public.media_files mf
               on mf.path = target_path
              and mf.owner_id = s.author_id
            where s.media_url <> ''
              and public.media_path_of(s.media_url) = target_path
              and s.expires_at > now()
              and (
                s.audience = 'public'
                or s.author_id = auth.uid()
                or (
                  s.audience = 'followers'
                  and exists (
                    select 1
                      from public.follows f
                     where f.followee_id = s.author_id
                       and f.follower_id = auth.uid()
                  )
                )
              )
         )
      or exists (
           select 1
             from public.posts p
             join public.follows f
               on f.followee_id = p.author_id
              and f.follower_id = auth.uid()
            where p.media_url <> ''
              and public.media_path_of(p.media_url) = target_path
              and p.visibility <> 'prive'
         )
      or exists (
           select 1
             from public.direct_messages dm
             join public.conversations c on c.id = dm.conversation_id
            where dm.media_url <> ''
              and public.media_path_of(dm.media_url) = target_path
              and auth.uid() = any(c.participants)
         )
      or exists (
           select 1
             from public.group_messages gm
             join public.group_members m on m.group_id = gm.group_id
            where gm.media_url <> ''
              and public.media_path_of(gm.media_url) = target_path
              and m.user_id = auth.uid()
         );
$$;

revoke all on function public.media_shown_openly(text) from public;
revoke all on function public.media_file_is_private(text) from public;
revoke all on function public.can_read_media_file(text) from public;
grant execute on function public.media_shown_openly(text) to service_role;
grant execute on function public.media_file_is_private(text) to anon, authenticated, service_role;
grant execute on function public.can_read_media_file(text) to anon, authenticated, service_role;

comment on function public.media_file_is_private(text) is
  'Le fichier appartient-il à un message, un salon, une story ou une publication restreinte, sans être montré par une publication ouverte ?';
