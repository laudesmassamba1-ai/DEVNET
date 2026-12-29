-- 150 — La sourdine d'un salon reste privée à son propriétaire.
--
-- La migration 149 doit rendre lisibles les métadonnées d'adhésion utilisées
-- par l'écran (nickname, notify_level, quiet_until), mais muted_until ne doit
-- pas être exposé aux autres membres. La préférence de l'utilisateur courant
-- continue d'être fournie par les fonctions SECURITY DEFINER my_groups /
-- quiet_places et modifiée par set_group_notify / mute_group.
revoke select (muted_until) on table public.group_members from authenticated;
