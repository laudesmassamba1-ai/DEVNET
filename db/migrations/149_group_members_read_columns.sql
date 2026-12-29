-- 149 — Lire les colonnes de `group_members` que la 147 a ajoutées.
--
-- La 127 avait restreint la lecture à quatre colonnes, puis la 134 en
-- ajoutait une (role_id). La 147 a ajouté `nickname`, `notify_level` et
-- `quiet_until` sans toucher aux privilèges : tout `select` qui les nomme
-- — `fetchMembers`, donc la liste des membres d'un salon — répondait
-- « permission denied for table group_members ».
--
-- Conséquence visible : après une adhésion réussie, l'écran ne
-- redécouvrait jamais le membre dans sa propre liste, croyait toujours
-- être dehors et ressortait la porte de `JoinGate`. Rejoindre
-- fonctionnait ; on le voyait pas.
--
-- `muted_until` suit le même sort : la liste des membres la lit aussi,
-- et les écrans de silence l'ont déjà dans leur contrat.
grant select (muted_until, nickname, notify_level, quiet_until)
  on public.group_members to authenticated;
