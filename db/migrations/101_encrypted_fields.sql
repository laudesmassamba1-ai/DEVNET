-- ============================================================
-- 101 — Champs sensibles chiffrés au repos
--
-- Le chiffrement est applicatif : la passerelle REST et les écritures
-- directes posent une enveloppe RSA-OAEP + AES-256-GCM, et les lectures
-- serveur la rouvrent avant de rendre la ligne. Les colonnes restent du
-- texte : les anciennes valeurs en clair restent lisibles pendant la
-- migration, et aucune requête de recherche ne porte sur ces champs.
--
-- `reports.details` portait une limite de 1 000 caractères. Une enveloppe
-- est plus longue que son clair ; la limite est retirée ici, la validation
-- applicative continue de borner le texte avant chiffrement.
-- ============================================================

do $$
declare
  constraint_name text;
begin
  select conname
    into constraint_name
    from pg_constraint
   where conrelid = 'public.reports'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%char_length(details)%';

  if constraint_name is not null then
    execute format('alter table public.reports drop constraint %I', constraint_name);
  end if;
end $$;

comment on column public.direct_messages.text is
  'Texte du message privé, chiffré au repos (enveloppe RSA-OAEP + AES-256-GCM) ; les anciennes valeurs en clair restent lisibles.';

comment on column public.group_messages.text is
  'Texte du message de groupe, chiffré au repos (enveloppe RSA-OAEP + AES-256-GCM) ; les anciennes valeurs en clair restent lisibles.';

comment on column public.story_replies.body is
  'Réponse à une story, chiffrée au repos (enveloppe RSA-OAEP + AES-256-GCM).';

comment on column public.conversations.last_message is
  'Aperçu du dernier message, chiffré au repos (enveloppe RSA-OAEP + AES-256-GCM).';

comment on column public.reports.details is
  'Contexte libre du signalement, chiffré au repos (enveloppe RSA-OAEP + AES-256-GCM) ; la limite de longueur est appliquée avant chiffrement.';

comment on column public.push_subscriptions.p256dh is
  'Clé publique de l’appareil, chiffrée au repos (enveloppe RSA-OAEP + AES-256-GCM).';

comment on column public.push_subscriptions.auth is
  'Secret d’authentification de l’appareil, chiffré au repos (enveloppe RSA-OAEP + AES-256-GCM).';
