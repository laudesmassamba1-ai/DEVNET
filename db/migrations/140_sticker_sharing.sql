-- ============================================================
--  DEVNET — migration 140 : stickers partagés dans les messages
--
--  Un sticker créé par un utilisateur est privé par défaut, et la
--  politique `stickers_read` (048) ne le rend qu'à son propriétaire.
--  Envoyer ce sticker dans un message ou le poser sur une story ne
--  changeait pas la règle : le destinataire ne voyait ni les
--  métadonnées du sticker ni son image (404). Un sticker envoyé
--  existe pourtant bien pour la personne qui le reçoit.
--
--  On ouvre donc la lecture aux seules personnes qui peuvent déjà
--  voir l'objet où le sticker est utilisé :
--   - les participants d'une conversation contenant ce sticker ;
--   - les membres d'un groupe dont un message contient ce sticker ;
--   - les spectateurs d'une story vivante sur laquelle il est posé.
--
--  Un sticker privé jamais envoyé reste privé : aucune autre ligne
--  de la politique ne l'expose.
-- ============================================================

drop policy if exists "stickers_read" on public.stickers;
create policy "stickers_read" on public.stickers
  for select using (
    owner_id = auth.uid()
    or (
      status = 'actif'
      and (owner_id is null or visibility = 'public')
    )
    or exists (
      select 1
        from public.direct_messages dm
        join public.conversation_members cm
          on cm.conversation_id = dm.conversation_id
       where dm.sticker_id = stickers.id
         and cm.user_id = auth.uid()
    )
    or exists (
      select 1
        from public.group_messages gm
        join public.group_members gmb
          on gmb.group_id = gm.group_id
       where gm.sticker_id = stickers.id
         and gmb.user_id = auth.uid()
    )
    or exists (
      select 1
        from public.story_stickers ss
       where ss.sticker_id = stickers.id
         and public.story_is_live(ss.story_id)
    )
  );

comment on policy "stickers_read" on public.stickers is
  'Catalogue public, stickers du propriétaire, et stickers partagés dans un message ou une story visible.';
