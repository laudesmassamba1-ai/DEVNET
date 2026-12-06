-- 104 — Notes vocales mesurées et appels administrables.
--
-- ## Ce que la note vocale gagne
--
-- Une note vocale n'est pas seulement un fichier : c'est une durée et une
-- forme. Sans elles, le lecteur ne peut afficher qu'une barre native, et
-- l'analyse locale (volume, fond sonore, silence) n'a rien à relire plus
-- tard. On range donc deux mesures **avec le message** :
--
--  - `media_waveform` : la forme d'onde quantifiée sur 48 colonnes, un
--    caractère hexadécimal par colonne (`lib/voice/waveform.ts`). C'est le
--    format le plus compact qui reste dessinable et vérifiable ;
--  - `media_duration_ms` : la durée réelle, en millisecondes.
--
-- Les deux sont bornées et facultatives : un message sans note les porte à
-- zéro / à la chaîne vide, et un message ancien reste parfaitement
-- lisible — le lecteur retombe alors sur une barre native.
--
-- Aucun texte de la note n'est transcrit ni stocké : la mesure porte sur
-- l'amplitude, jamais sur le contenu. L'analyse locale de `lib/voice`
-- s'exécute dans le navigateur de l'auteur et son verdict n'est pas
-- persisté : il n'y a rien à relire sur quelqu'un d'autre.
--
-- ## Ce que l'appel gagne
--
-- Un participant peut désormais être ajouté en cours d'appel par l'hôte.
-- `added_by` dit qui a invité, ce qui rend l'ajout traçable sans ouvrir de
-- lecture supplémentaire : la ligne n'existe que pour un participant, et
-- elle est supprimée au retrait (`call_participants` est en cascade).
--
-- Le droit d'ajouter ou de retirer n'est pas décrit en base : il est
-- vérifié par `lib/calls/server.ts` (l'hôte, ou le créateur d'un appel de
-- groupe), et la table reste fermée par RLS sans politique.

-- ── Notes vocales ────────────────────────────────────────────────

alter table public.direct_messages
  add column if not exists media_waveform text not null default '',
  add column if not exists media_duration_ms integer not null default 0;

alter table public.group_messages
  add column if not exists media_waveform text not null default '',
  add column if not exists media_duration_ms integer not null default 0;

alter table public.direct_messages drop constraint if exists direct_messages_media_waveform_shape;
alter table public.direct_messages
  add constraint direct_messages_media_waveform_shape
  check (media_waveform = '' or media_waveform ~ '^[0-9a-f]{1,96}$');

alter table public.group_messages drop constraint if exists group_messages_media_waveform_shape;
alter table public.group_messages
  add constraint group_messages_media_waveform_shape
  check (media_waveform = '' or media_waveform ~ '^[0-9a-f]{1,96}$');

alter table public.direct_messages drop constraint if exists direct_messages_media_duration_range;
alter table public.direct_messages
  add constraint direct_messages_media_duration_range
  check (media_duration_ms >= 0 and media_duration_ms <= 600000);

alter table public.group_messages drop constraint if exists group_messages_media_duration_range;
alter table public.group_messages
  add constraint group_messages_media_duration_range
  check (media_duration_ms >= 0 and media_duration_ms <= 600000);

-- Une forme d'onde n'a de sens que sur une note vocale : la poser sur une
-- photo ou une vidéo ferait dessiner des barres sous une image.
alter table public.direct_messages drop constraint if exists direct_messages_waveform_audio_only;
alter table public.direct_messages
  add constraint direct_messages_waveform_audio_only
  check (media_waveform = '' or media_type = 'audio');

alter table public.group_messages drop constraint if exists group_messages_waveform_audio_only;
alter table public.group_messages
  add constraint group_messages_waveform_audio_only
  check (media_waveform = '' or media_type = 'audio');

comment on column public.direct_messages.media_waveform is
  'Forme d''onde d''une note vocale : 48 colonnes hexadécimales (0–f), vide sinon.';
comment on column public.direct_messages.media_duration_ms is
  'Durée réelle d''une note vocale en millisecondes ; 0 quand elle est inconnue.';
comment on column public.group_messages.media_waveform is
  'Forme d''onde d''une note vocale : 48 colonnes hexadécimales (0–f), vide sinon.';
comment on column public.group_messages.media_duration_ms is
  'Durée réelle d''une note vocale en millisecondes ; 0 quand elle est inconnue.';

-- ── Appels administrables ────────────────────────────────────────

alter table public.call_participants
  add column if not exists added_by uuid references public.users(id) on delete set null,
  add column if not exists added_at timestamptz not null default now();

create index if not exists call_participants_added_idx
  on public.call_participants (call_id, added_at);

comment on column public.call_participants.added_by is
  'Qui a invité ce participant : l''hôte lors de l''ajout en cours d''appel.';
comment on column public.call_participants.added_at is
  'Moment de l''invitation : sert à ordonner les arrivées dans la feuille des participants.';

-- Les participants déjà en base ont été invités par le créateur de l'appel.
update public.call_participants cp
   set added_by = c.created_by
  from public.calls c
 where cp.call_id = c.id
   and cp.added_by is null;
