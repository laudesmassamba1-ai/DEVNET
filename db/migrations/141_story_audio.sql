-- ============================================================
--  DEVNET — migration 141 : bande-son d'un statut (photo + musique)
--
--  Un statut peut porter une photo et un son en fond : une musique
--  choisie dans la bibliothèque, un extrait importé ou une note vocale.
--  Le média visuel reste dans `story_media` ; le son de fond vit à
--  part, dans `story_audio`, pour les mêmes raisons :
--
--   1. la liste des stories reste légère (aucun octet dans `stories`) ;
--   2. seuls les lecteurs de la story y accèdent (RLS) ;
--   3. il disparaît avec elle par la clé étrangère.
--
--  Quand le son est déposé sur le stockage objet (fichier lourd), seule
--  son adresse est retenue dans `stories.audio_url`, avec de quoi
--  l'afficher (`audio_kind`, `audio_title`, `audio_artist`).
-- ============================================================

alter table public.stories
  add column if not exists audio_url text not null default '',
  add column if not exists audio_kind text not null default '',
  add column if not exists audio_title text not null default '',
  add column if not exists audio_artist text not null default '';

create table if not exists public.story_audio (
  story_id    uuid primary key references public.stories(id) on delete cascade,
  mime        text not null,
  bytes       bytea not null,
  byte_size   integer not null,
  duration_ms integer,
  created_at  timestamptz not null default now()
);

alter table public.story_audio enable row level security;

drop policy if exists "story_audio_read" on public.story_audio;
create policy "story_audio_read" on public.story_audio
  for select using (
    public.story_is_live(story_audio.story_id)
    or public.story_author(story_audio.story_id) = auth.uid()
  );

drop policy if exists "story_audio_insert" on public.story_audio;
create policy "story_audio_insert" on public.story_audio
  for insert with check (public.story_author(story_audio.story_id) = auth.uid());

grant select, insert on public.story_audio to authenticated;

comment on table public.story_audio is
  'Bande-son d''un statut (musique ou note vocale) stockée en base, servie par /api/stories/:id/audio.';
