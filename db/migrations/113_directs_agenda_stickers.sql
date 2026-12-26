-- 113 — Diriger un vrai direct, planifier son travail, les stickers de la maison
--
-- Trois manques, une migration :
--
--   1. Un direct (110) n'avait ni image, ni son, ni compteur réel. Il a
--      maintenant une scène (`stage`), des présences (`live_viewers`) et une
--      boîte d'échange (`live_signals`) par laquelle l'hôte et chaque
--      spectateur établissent leur connexion WebRTC. Les médias passent
--      d'appareil à appareil : la base ne voit que des descriptions.
--   2. L'agenda (112) n'annonçait que des rendez-vous publics. Il accueille
--      les tâches (« corriger la page de connexion »), privées par défaut et
--      rattachées à un projet ou à un dépôt, et relie un direct programmé au
--      salon ouvert le jour venu.
--   3. Les stickers de la maison sont des fichiers statiques
--      (`public/stickers`). Une ligne par sticker suffit pour qu'un message
--      les référence ; `builtin` porte le nom du fichier.

-- ------------------------------------------------------------
--  1. Directs
-- ------------------------------------------------------------

alter table public.lives
  add column if not exists stage text not null default 'voix',
  add column if not exists prompt text not null default '',
  add column if not exists host_seen_at timestamptz not null default now();

alter table public.lives drop constraint if exists lives_stage_check;
alter table public.lives add constraint lives_stage_check
  check (stage in ('voix', 'camera', 'ecran'));
alter table public.lives drop constraint if exists lives_prompt_check;
alter table public.lives add constraint lives_prompt_check
  check (char_length(prompt) <= 160);

-- Une présence par personne : le client la rafraîchit, et une présence plus
-- vieille que 45 secondes ne compte plus. Rien à purger pour être juste.
create table if not exists public.live_viewers (
  live_id   uuid not null references public.lives(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  seen_at   timestamptz not null default now(),
  primary key (live_id, user_id)
);

create index if not exists live_viewers_seen_idx on public.live_viewers (live_id, seen_at desc);

-- Une demande, une offre, une réponse. `session` identifie une tentative :
-- une réponse à une tentative abandonnée est ignorée.
create table if not exists public.live_signals (
  id         uuid primary key default gen_random_uuid(),
  live_id    uuid not null references public.lives(id) on delete cascade,
  from_id    uuid not null references public.users(id) on delete cascade,
  to_id      uuid not null references public.users(id) on delete cascade,
  session    text not null check (char_length(session) between 8 and 64),
  kind       text not null check (kind in ('demande', 'offre', 'reponse', 'fin')),
  payload    text not null default '' check (char_length(payload) <= 60000),
  created_at timestamptz not null default now(),
  constraint live_signals_deux_personnes check (from_id <> to_id)
);

create index if not exists live_signals_to_idx on public.live_signals (to_id, live_id, created_at);

alter table public.live_viewers enable row level security;
alter table public.live_signals enable row level security;

drop policy if exists "live_viewers_read" on public.live_viewers;
create policy "live_viewers_read" on public.live_viewers for select using (true);

drop policy if exists "live_viewers_insert" on public.live_viewers;
create policy "live_viewers_insert" on public.live_viewers
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.lives l where l.id = live_id and l.state = 'en_direct')
  );

drop policy if exists "live_viewers_update" on public.live_viewers;
create policy "live_viewers_update" on public.live_viewers
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "live_viewers_delete" on public.live_viewers;
create policy "live_viewers_delete" on public.live_viewers
  for delete using (user_id = auth.uid());

-- Une description de session contient des adresses réseau : seuls les deux
-- intéressés la lisent, et l'un des deux est toujours l'hôte.
drop policy if exists "live_signals_read" on public.live_signals;
create policy "live_signals_read" on public.live_signals
  for select using (to_id = auth.uid() or from_id = auth.uid());

drop policy if exists "live_signals_insert" on public.live_signals;
create policy "live_signals_insert" on public.live_signals
  for insert with check (
    from_id = auth.uid()
    and exists (
      select 1 from public.lives l
       where l.id = live_id and l.state = 'en_direct' and l.host_id in (from_id, to_id)
    )
  );

drop policy if exists "live_signals_delete" on public.live_signals;
create policy "live_signals_delete" on public.live_signals
  for delete using (to_id = auth.uid() or from_id = auth.uid());

-- ------------------------------------------------------------
--  2. Agenda
-- ------------------------------------------------------------

alter table public.events
  add column if not exists visibility text not null default 'public',
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists repo text not null default '',
  add column if not exists done_at timestamptz,
  add column if not exists live_id uuid references public.lives(id) on delete set null;

alter table public.events drop constraint if exists events_kind_check;
alter table public.events add constraint events_kind_check
  check (kind in ('direct', 'atelier', 'rencontre', 'hackathon', 'tache'));
alter table public.events drop constraint if exists events_visibility_check;
alter table public.events add constraint events_visibility_check
  check (visibility in ('prive', 'public'));
-- `proprietaire/depot`, la forme de GitHub.
alter table public.events drop constraint if exists events_repo_check;
alter table public.events add constraint events_repo_check
  check (repo = '' or (repo ~ '^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$' and char_length(repo) <= 140));

create index if not exists events_host_idx on public.events (host_id, starts_at);

drop policy if exists "events_read" on public.events;
create policy "events_read" on public.events
  for select using (visibility = 'public' or host_id = auth.uid());

drop policy if exists "events_update" on public.events;
create policy "events_update" on public.events
  for update using (host_id = auth.uid()) with check (host_id = auth.uid());

-- La sous-requête passe par la politique de `events` : une inscription à un
-- rendez-vous qu'on ne voit pas ne se lit pas non plus.
drop policy if exists "event_attendees_read" on public.event_attendees;
create policy "event_attendees_read" on public.event_attendees
  for select using (exists (select 1 from public.events e where e.id = event_id));

-- ------------------------------------------------------------
--  3. Stickers de la maison
-- ------------------------------------------------------------

alter table public.stickers add column if not exists builtin text;

alter table public.stickers drop constraint if exists stickers_builtin_check;
alter table public.stickers add constraint stickers_builtin_check
  check (builtin is null or (owner_id is null and kind = 'image' and builtin ~ '^[a-z0-9-]{2,40}$'));

-- Une image a des octets, ou un fichier de la maison.
alter table public.stickers drop constraint if exists stickers_image_a_des_octets;
alter table public.stickers add constraint stickers_image_a_des_octets
  check (kind <> 'image' or builtin is not null or (bytes is not null and mime <> ''));
alter table public.stickers drop constraint if exists stickers_createur_pour_image;
alter table public.stickers add constraint stickers_createur_pour_image
  check (kind <> 'image' or builtin is not null or owner_id is not null);

-- Les huit emojis de la migration 047 sortent du catalogue. Ils restent en
-- base : d'anciens statuts et messages les référencent.
update public.stickers set status = 'retire'
 where owner_id is null and kind = 'texte'
   and id in ('feu', 'shipit', 'merge', 'bug', 'idee', 'respect', 'pause', 'cerveau');

insert into public.stickers (id, pack, kind, glyph, name, visibility, status, builtin) values
  ('c9363077-b127-5fa4-9f77-6fd4427f5b1a', 'okapi', 'image', '', 'Mbote !', 'public', 'actif', 'oka-salut'),
  ('a025b1f7-1bbd-5f7f-9bab-8c3b91dc9a94', 'okapi', 'image', '', 'Mort de rire', 'public', 'actif', 'oka-mdr'),
  ('131c127b-0b91-55c6-9d73-a306d48d3164', 'okapi', 'image', '', 'Trop d’amour', 'public', 'actif', 'oka-amour'),
  ('29eb533c-0ebf-53e5-9024-9603d454e0ea', 'okapi', 'image', '', 'En larmes', 'public', 'actif', 'oka-pleure'),
  ('82ac763f-c423-5530-8874-598496d81551', 'okapi', 'image', '', 'Très énervé', 'public', 'actif', 'oka-colere'),
  ('6b757efc-93de-5dd3-95d5-802d27d2da21', 'okapi', 'image', '', 'Sous le choc', 'public', 'actif', 'oka-choc'),
  ('535e11ee-faef-5498-a1fa-ecb3529e3415', 'okapi', 'image', '', 'Je réfléchis', 'public', 'actif', 'oka-reflechit'),
  ('ad9e3ae8-2ec8-575a-9fea-ec7ec369862b', 'okapi', 'image', '', 'Dodo', 'public', 'actif', 'oka-dodo'),
  ('2aa2a822-46ad-5f8f-8434-30f0cdee1e93', 'okapi', 'image', '', 'Trop cool', 'public', 'actif', 'oka-cool'),
  ('27631063-1d6f-5aa0-b5e0-f701adb6d1c8', 'okapi', 'image', '', 'Validé', 'public', 'actif', 'oka-pouce'),
  ('acfbf217-2d54-5b7b-b057-5ab5b95e6467', 'okapi', 'image', '', 'Refusé', 'public', 'actif', 'oka-pouce-bas'),
  ('ea9123d2-ba9d-5368-8492-9f6e13964507', 'okapi', 'image', '', 'En mode focus', 'public', 'actif', 'oka-casque'),
  ('0c2eeb03-7fa6-5484-be7c-71f3d49a39cf', 'okapi', 'image', '', 'Je code', 'public', 'actif', 'oka-code'),
  ('97c6e39c-7378-5535-ac02-fca974ef31bd', 'okapi', 'image', '', 'Pas bien', 'public', 'actif', 'oka-malade'),
  ('a3a727f7-fb6f-5039-9b8c-c357e1b4a177', 'okapi', 'image', '', 'En feu', 'public', 'actif', 'oka-feu'),
  ('d11147c3-b1e9-50a3-8ee9-00761e6a31e0', 'okapi', 'image', '', 'Le boss', 'public', 'actif', 'oka-roi'),
  ('e9589b99-1418-5560-a5ab-89bedcfa078d', 'okapi', 'image', '', 'Joyeuses fêtes', 'public', 'actif', 'oka-noel'),
  ('10d76caf-55ce-5b76-87fb-10f50f549600', 'okapi', 'image', '', 'Gêné', 'public', 'actif', 'oka-gene'),
  ('6087085b-d07a-5a44-8601-5aa4acbb529d', 'okapi', 'image', '', 'Clin d’œil', 'public', 'actif', 'oka-clin'),
  ('f95fa7c7-e8fc-5bca-9c20-4f8cd27f91bf', 'okapi', 'image', '', 'Bisou', 'public', 'actif', 'oka-bisou'),
  ('bd436d88-40b9-55f2-aefd-b87bdef07939', 'okapi', 'image', '', 'Émerveillé', 'public', 'actif', 'oka-etoiles'),
  ('12eda9e9-bbf1-5805-bae7-c5da5ee7ab60', 'okapi', 'image', '', 'K.-O.', 'public', 'actif', 'oka-ko'),
  ('b0aee43b-c812-541c-b367-1e6055cbe5a4', 'okapi', 'image', '', 'Suspect', 'public', 'actif', 'oka-suspect'),
  ('14a01e7b-b080-55cd-ae9c-164e1fe0b955', 'okapi', 'image', '', 'C’est noté', 'public', 'actif', 'oka-prof'),
  ('42b8269d-c21d-5203-b556-b52664b501ec', 'okapi', 'image', '', 'Je regarde', 'public', 'actif', 'oka-popcorn'),
  ('2a74481a-c7ad-5e09-92f4-87030b34dd53', 'okapi', 'image', '', 'Déçu', 'public', 'actif', 'oka-triste'),
  ('a85c67fc-48e0-5b9b-a405-0a3e951a3efc', 'okapi', 'image', '', 'S’il te plaît', 'public', 'actif', 'oka-priere'),
  ('f2c7f956-0572-54f2-b88f-6947589fc98d', 'okapi', 'image', '', 'Pause café', 'public', 'actif', 'oka-cafe'),
  ('070f19a7-8143-5c18-8e4a-b324931e1902', 'okapi', 'image', '', 'OK pour moi', 'public', 'actif', 'oka-ok'),
  ('57071dbd-ea5a-5395-9896-d8a082d5d76a', 'okapi', 'image', '', 'C’est non', 'public', 'actif', 'oka-non'),
  ('6bab5697-07f5-5e16-96cf-ed25e2f8ae88', 'canard', 'image', '', 'Le canard t’écoute', 'public', 'actif', 'canard-ecoute'),
  ('367852d4-8f4f-5545-ab61-6a562e6f76de', 'canard', 'image', '', 'Coin !', 'public', 'actif', 'canard-coin'),
  ('66f9527b-d846-5d0a-bbec-d446df64b484', 'canard', 'image', '', 'J’enquête', 'public', 'actif', 'canard-detective'),
  ('b8108a5b-f5fc-5016-90a7-e2f42880af17', 'canard', 'image', '', 'Canard cool', 'public', 'actif', 'canard-cool'),
  ('79e38893-33e6-5e59-a610-1d8b83ed64c1', 'canard', 'image', '', 'Canard vexé', 'public', 'actif', 'canard-colere'),
  ('881b0a90-a465-5da0-8ea4-78e5ec595974', 'canard', 'image', '', 'Canard amoureux', 'public', 'actif', 'canard-amour'),
  ('2169c17a-820d-5295-b80c-be89b9cbcbae', 'canard', 'image', '', 'Canard fatigué', 'public', 'actif', 'canard-dodo'),
  ('d513bc88-e4c9-5fe3-b090-17f37a5901c3', 'canard', 'image', '', 'Pirate du code', 'public', 'actif', 'canard-pirate'),
  ('664bccb3-2f95-5f4f-9576-62d332b65f4b', 'canard', 'image', '', 'Il pleut des bugs', 'public', 'actif', 'canard-pluie'),
  ('c55051cc-8b73-55f3-9d32-96e117706ea6', 'canard', 'image', '', 'On fête ça', 'public', 'actif', 'canard-fete'),
  ('e8a8cb91-20b0-5ff9-87f1-1fcdb14ed433', 'bug', 'image', '', 'Coucou, c’est le bug', 'public', 'actif', 'bug-coucou'),
  ('b20b6ddf-904f-5fea-9510-ff07e02350a6', 'bug', 'image', '', 'C’est une fonctionnalité', 'public', 'actif', 'bug-ruse'),
  ('90d55090-b57b-569f-a8d6-42a16516826d', 'bug', 'image', '', 'Bug écrasé', 'public', 'actif', 'bug-ecrase'),
  ('579e143c-18d1-5c9e-9781-095ee81aa86b', 'bug', 'image', '', 'Bug en prod', 'public', 'actif', 'bug-prod'),
  ('9fcb5418-49f8-572e-820b-45626f837cb8', 'bug', 'image', '', 'Ne me corrige pas', 'public', 'actif', 'bug-peur'),
  ('49e59abf-b23c-59de-9dfa-36b6e2f8a58f', 'bug', 'image', '', 'Bug qui dort', 'public', 'actif', 'bug-dodo'),
  ('f7b2ac3b-59a7-5421-9067-d6494c607381', 'bug', 'image', '', 'Bug adopté', 'public', 'actif', 'bug-amour'),
  ('6ec2f0a3-fb78-5a43-bc64-e31e7be0f10e', 'bug', 'image', '', 'Trouvé !', 'public', 'actif', 'bug-loupe'),
  ('7a0751a6-d6d3-5b1b-8662-7796bb5e5a18', 'objets', 'image', '', 'Café, donc je suis', 'public', 'actif', 'cafe-vivant'),
  ('17ca51bc-556b-5b40-8a52-f13edcd8be04', 'objets', 'image', '', 'Plus de café', 'public', 'actif', 'cafe-vide'),
  ('955864fe-ad6f-517d-8eca-c6aa0a736f5a', 'objets', 'image', '', 'Sixième café', 'public', 'actif', 'cafe-nerveux'),
  ('331064de-18e9-575a-9527-670c44f4b7d0', 'objets', 'image', '', 'Ça compile', 'public', 'actif', 'pc-heureux'),
  ('d66fea0a-57ff-52b7-a9e5-bf4d6b5de2ec', 'objets', 'image', '', 'Le PC chauffe', 'public', 'actif', 'pc-feu'),
  ('aa6ce7fa-ba44-50f7-9b40-d6df372b7886', 'objets', 'image', '', 'Écran bleu', 'public', 'actif', 'pc-bleu'),
  ('58022964-7d1b-51b8-85e8-5b40a702ccda', 'objets', 'image', '', 'Il marche du premier coup', 'public', 'actif', 'pc-amour'),
  ('e1603db0-4929-521e-a6b3-43c530ae18c8', 'objets', 'image', '', 'Serveur en ligne', 'public', 'actif', 'serveur-ok'),
  ('7cea7f7a-39b7-5b4d-b99b-a134811ebc9c', 'objets', 'image', '', 'Serveur tombé', 'public', 'actif', 'serveur-ko'),
  ('374e0cc0-c5c4-5682-b488-d86e3e7fce31', 'objets', 'image', '', 'J’ai une idée', 'public', 'actif', 'ampoule'),
  ('77ae6166-8910-51cf-91d6-ffc6d22b07cc', 'objets', 'image', '', 'On déploie', 'public', 'actif', 'fusee'),
  ('00fa3d3d-1bba-501c-93aa-5f6f41e1c696', 'objets', 'image', '', 'Sauvegarde d’abord', 'public', 'actif', 'disquette'),
  ('07634bed-edff-5752-9d63-5470755daa70', 'objets', 'image', '', 'On fusionne', 'public', 'actif', 'branche'),
  ('3e8a9a36-5112-5844-b913-593b6505dea2', 'objets', 'image', '', 'Délestage', 'public', 'actif', 'groupe'),
  ('cd644f2f-182b-5e26-8ab0-93f0578518cb', 'objets', 'image', '', 'Pas de réseau', 'public', 'actif', 'reseau'),
  ('fa1a1582-c1ae-5631-93c6-614e09a6fdb3', 'objets', 'image', '', 'Forfait épuisé', 'public', 'actif', 'forfait'),
  ('e1091003-4d39-5f10-a4f5-46032ff451f3', 'objets', 'image', '', 'J’arrive', 'public', 'actif', 'taxi'),
  ('8d9fef00-2ef3-5c52-a61a-462771d7ddad', 'objets', 'image', '', 'Cœur de dev', 'public', 'actif', 'coeur-code'),
  ('d5374d2f-35cc-503c-b400-3535a3082ca8', 'objets', 'image', '', 'Cent pour cent', 'public', 'actif', 'cent'),
  ('dbf5e416-0f85-5449-8312-dd6c59c82bd8', 'objets', 'image', '', 'Bien joué', 'public', 'actif', 'trophee'),
  ('a7c00b2a-f857-5e01-a622-ca9913074bb9', 'objets', 'image', '', 'On joue ?', 'public', 'actif', 'manette'),
  ('29dc09bb-e37b-5e74-a77b-abc8e2566755', 'objets', 'image', '', 'Pizza et code', 'public', 'actif', 'pizza'),
  ('53f82dd3-3ddd-5e1d-a268-813b01ad7c58', 'objets', 'image', '', 'Accès accordé', 'public', 'actif', 'cle'),
  ('d37376c8-8f04-550a-a463-89d2163bc964', 'objets', 'image', '', 'Supprimé', 'public', 'actif', 'poubelle'),
  ('0d7373be-d6dc-52a0-8ada-2d96f2c01a96', 'mots', 'image', '', 'Chez moi, ça marche', 'public', 'actif', 'mot-ca-marche'),
  ('64dd98e9-6517-555d-a4c9-6d3cb3c6e6d9', 'mots', 'image', '', 'LGTM', 'public', 'actif', 'mot-lgtm'),
  ('33f390c4-aac7-5372-a3c2-54bdb5c088c3', 'mots', 'image', '', 'Merci', 'public', 'actif', 'mot-merci'),
  ('3f21449f-3a55-5f78-a251-32312eb1876d', 'mots', 'image', '', 'On est ensemble', 'public', 'actif', 'mot-ensemble'),
  ('65572eb5-d171-58e1-b8b5-dbc9ed1a8bf2', 'mots', 'image', '', 'C’est comment ?', 'public', 'actif', 'mot-comment'),
  ('afd86552-13c7-5397-baec-d54f5b5679aa', 'mots', 'image', '', 'Mbote', 'public', 'actif', 'mot-mbote'),
  ('343797d6-812e-5875-97d5-d4022a70ab3c', 'mots', 'image', '', 'git push --force', 'public', 'actif', 'mot-force'),
  ('14c103d1-001f-54fe-aaa5-4b438c06011c', 'mots', 'image', '', '404 introuvable', 'public', 'actif', 'mot-404'),
  ('addffe04-45b5-5c22-9aaa-83380c32413f', 'mots', 'image', '', 'Stop', 'public', 'actif', 'mot-stop'),
  ('fbd1f8fb-1291-52a6-92f0-8abf62bbedea', 'mots', 'image', '', 'Urgent', 'public', 'actif', 'mot-urgent'),
  ('064856ea-ccef-5e91-aa29-22dea30cfba4', 'mots', 'image', '', 'Pas le vendredi', 'public', 'actif', 'mot-prod'),
  ('8d0eacc3-ee9f-5116-bae7-a170a66328f2', 'mots', 'image', '', 'Bravo', 'public', 'actif', 'mot-bravo'),
  ('5a4e4bd2-89c5-50b4-8b5b-393b9220cd2b', 'mots', 'image', '', 'PTDR', 'public', 'actif', 'mot-ptdr'),
  ('57f337bf-2c4a-5fed-898f-24611aa09b5b', 'mots', 'image', '', 'OK', 'public', 'actif', 'mot-ok'),
  ('ffa16ef8-6b9e-5b40-b4cc-fc819d913cfc', 'mots', 'image', '', 'Non', 'public', 'actif', 'mot-non'),
  ('c3ae8924-c88d-5d41-8ea4-d33a16643a8d', 'mots', 'image', '', 'Oui', 'public', 'actif', 'mot-oui'),
  ('13cc18d7-b18e-5aa7-b30f-30a8a04a7d01', 'mots', 'image', '', 'Courage', 'public', 'actif', 'mot-courage'),
  ('e27edbd1-7a19-5b1b-8ae3-519508399a52', 'mots', 'image', '', 'Bienvenue', 'public', 'actif', 'mot-bienvenue'),
  ('18002beb-a0ae-57d1-a471-21b2daab0999', 'mots', 'image', '', 'Pardon', 'public', 'actif', 'mot-pardon'),
  ('83ecc494-ffe6-58de-b13c-2ea724de36af', 'mots', 'image', '', 'Deux minutes', 'public', 'actif', 'mot-patience'),
  ('7e42a3b7-c28e-568f-8360-41a2c7dd8f96', 'mots', 'image', '', 'On se calme', 'public', 'actif', 'mot-calme'),
  ('04e8bb35-10e4-5fcb-9586-9505298586cc', 'mots', 'image', '', 'Je sors', 'public', 'actif', 'mot-dehors'),
  ('dfca2175-90a1-5ab1-b420-45edfd559888', 'mots', 'image', '', 'TODO', 'public', 'actif', 'mot-todo'),
  ('122005ca-2230-55d2-88b3-124e3a42608d', 'mots', 'image', '', 'null', 'public', 'actif', 'mot-null'),
  ('5b1f281b-7289-5a9c-b0ba-8980da0aafad', 'mots', 'image', '', 'Corrigé', 'public', 'actif', 'mot-corrige'),
  ('04411e60-c33c-52f0-8cb8-65fdd8e8ee34', 'mots', 'image', '', 'Génie', 'public', 'actif', 'mot-genie'),
  ('5f9538a3-43a0-58e2-9d53-c98b96e8a530', 'mots', 'image', '', 'Félicitations', 'public', 'actif', 'mot-felicitations'),
  ('11bae0ac-3f9a-5e06-a18a-2edf09557515', 'mots', 'image', '', 'Bonne nuit', 'public', 'actif', 'mot-bonne-nuit')
on conflict (id) do update
  set pack = excluded.pack, name = excluded.name, builtin = excluded.builtin,
      visibility = 'public', status = 'actif';
