-- ============================================================
--  DEVNET — migration 106 : la vidéo revient dans le fil
--
--  La migration 073 avait fermé le fil aux vidéos (trigger
--  `posts_reject_video`) : les connexions mobiles coûtaient cher et la
--  lecture démarrait mal. Depuis, trois choses ont changé :
--
--   1. les vidéos sont **préparées avant l'envoi** (lib/video-compat) :
--      un `.mov` HEVC devient un MP4 lisible partout, donc la lecture
--      démarre ;
--   2. l'envoi se fait **par morceaux** directement vers le stockage
--      objet (lib/media) : le poids ne traverse plus les fonctions ;
--   3. le lecteur du fil sait déjà les afficher (`InlineVideo`), avec
--      repli de téléchargement hors ligne.
--
--  On retire donc le refus, et rien d'autre : les colonnes
--  (`media_url`, `media_type`) sont déjà là depuis la 056, l'index
--  `posts_media_type_idx` depuis la 073, et les publications anciennes
--  ne bougent pas.
--
--  La borne de poids reste **côté client et serveur** (100 Mo,
--  `MAX_VIDEO_BYTES`), pas dans un trigger : une borne en base
--  rejetterait une ligne après l'envoi du fichier, donc trop tard pour
--  être comprise.
--
--  Rollback : recréer `reject_video_on_posts()` et son trigger (073).
-- ============================================================

drop trigger if exists posts_reject_video on public.posts;
drop function if exists public.reject_video_on_posts();

comment on column public.posts.media_type is
  'Nature du média : image, vidéo ou audio (vide si pas de média). La vidéo est acceptée dans le fil depuis la 106.';
