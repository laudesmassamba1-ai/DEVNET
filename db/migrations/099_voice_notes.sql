-- ============================================================
--  DEVNET — migration 99 : notes vocales
--
--  Les messages acceptaient `image` et `video`. Une note vocale est
--  un troisième type de fichier, pas une vidéo sans image : le rendu
--  doit être un lecteur audio, et le plafond de taille n'a rien à voir
--  avec celui d'une vidéo.
--
--  Ce qui change :
--   - `media_files.kind` accepte `audio` ;
--   - `direct_messages.media_type` et `group_messages.media_type`
--     acceptent `audio`.
--
--  Ce qui ne change pas : les publications restent limitées aux
--  photos (`posts`), et une story n'accueille pas de note vocale.
-- ============================================================

alter table public.media_files drop constraint if exists media_files_kind_allowed;
alter table public.media_files
  add constraint media_files_kind_allowed
  check (kind in ('image', 'video', 'audio'));

alter table public.direct_messages drop constraint if exists direct_messages_media_type_allowed;
alter table public.direct_messages
  add constraint direct_messages_media_type_allowed
  check (media_type in ('', 'image', 'video', 'audio'));

alter table public.group_messages drop constraint if exists group_messages_media_type_allowed;
alter table public.group_messages
  add constraint group_messages_media_type_allowed
  check (media_type in ('', 'image', 'video', 'audio'));

comment on column public.direct_messages.media_type is
  'Type du média joint : image, video ou audio (note vocale).';
comment on column public.group_messages.media_type is
  'Type du média joint : image, video ou audio (note vocale).';
comment on table public.media_files is
  'Photos, vidéos et notes vocales des publications et messages, servies par /api/media.';
