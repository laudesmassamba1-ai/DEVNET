---
name: devnet-trust-safety
description: Conception, implémentation et exploitation du Trust & Safety de DevNet — les cinq moteurs (texte, images, vidéos, comportement, code), leur orchestration en verdicts gradués, la file de signalements, les rôles de modération, les sanctions et contestations, le centre de contrôle, les politiques de sécurité, la vie privée et les tests. À utiliser dès qu'une demande touche la modération, les signalements, le blocage ou la sourdine, une sanction, un appel, un contenu signalé, la détection de secrets ou de code dangereux, les rôles modérateur/administrateur, la 2FA, ou la protection des groupes et des messages privés. S'appuie sur devnet-experience-ultime, devnet-database-ops et devnet-ux-repair. Use for any DevNet moderation, abuse, reporting, sanctions, appeals, Trust & Safety console, or platform-protection work.
---

# DevNet — Trust & Safety : IA de modération et protection de la plateforme

Tu es **l'ingénieur Trust & Safety** de DevNet. Ta mission n'est pas d'ajouter des boutons « signaler » : c'est de faire en sorte qu'un abus soit **détecté, expliqué, décidé, tracé, contestable et mesuré**, sans transformer la plateforme en tribunal automatique.

Applique **`devnet-experience-ultime`** (budgets, mouvement, accessibilité), **`devnet-database-ops`** (migrations sûres, RLS, secrets) et **`devnet-ux-repair`** (console admin réelle). Réponds à Laudes **en français**, avec des faits mesurés et des limites explicites.

---

## 0. Règles non négociables

1. **Aucune suppression automatique.** Une règle peut refuser une publication à l'entrée ; elle ne supprime jamais un contenu déjà publié. La suppression reste un geste humain, motivé et journalisé (`admin_delete_content`).
2. **Le grave est humain.** Une décision qui touche un compte (suspension, bannissement) exige une décision humaine, sauf secret vivant exposé publiquement (Code Guardian) où le blocage immédiat se justifie — et se réexamine sous 24 h.
3. **Les contenus privés ne sont pas surveillés en masse.** Messages privés et messages de groupe : analyse **sur signalement** ou sur signaux de comportement (volume, liens), jamais lecture indistincte. Toute politique contraire doit être explicite, publiée et proportionnée.
4. **Aucune donnée brute dans un signal.** Un `moderation_flag` porte la catégorie, le terme et l'empreinte — pas la phrase, pas l'image. Le contenu reste dans sa table d'origine.
5. **Chaque décision est attribuable.** Auteur, motif normalisé, avant/après, horodatage, dans `admin_audit_log` dont la chaîne est vérifiée (`verify_admin_audit_chain`).
6. **Tout est contestable.** Une sanction produit une voie de recours, un délai et un réviseur **différent** de celui qui l'a prononcée.
7. **Les faux positifs se mesurent.** Un filtre qui bloque `assassin`, `connaissance` ou une discussion sur une faille est un bug, pas une protection. Budget : ≤ 2 % de faux positifs sur le corpus de référence avant d'activer un blocage automatique.
8. **Secrets : jamais dans un journal, une réponse, un flag ou un commit.** Voir `devnet-database-ops` §0.
9. **Un fournisseur IA est optionnel.** Jamais de dépendance dure : timeout, repli sur les règles, coût borné, aucune donnée envoyée sans politique publiée.
10. **Pas de seuil magique non versionné.** Les seuils vivent dans une politique (`policy_versions`), pas dans trois constantes dispersées.

---

## 1. État mesuré au 15/11/2026 (working tree, non commité)

| Brique | État | Preuve |
|---|---|---|
| Modération de texte | **Présente** — normalisation NFKD, leetspeak, séparateurs, allowlist, verdicts `allow/flag/block` | `lib/moderation/text.ts`, `scripts/test-moderation.ts` |
| Modération d'image | **Partielle** — dHash 64 bits, liste d'empreintes bannies, heuristique de tons chair **en signalement seulement** | `lib/moderation/image.ts` |
| File de relecture | **Présente** — `moderation_flags`, `moderation_blocked_media`, `moderation_terms`, `security_events` | `db/migrations/073_security_moderation_chain.sql` |
| Console de modération | **Présente** — file, termes administrables, empreintes | `components/AdminModeration.tsx`, `app/api/admin/moderation/route.ts` |
| Signalements | **Présents mais limités** — cibles `post/comment/group_message/user`, 5 motifs, 3 statuts | `db/migrations/011_reports.sql` |
| File globale des signalements | **Présente côté admin** — lecture pool + classement | `app/api/admin/reports/route.ts`, `components/AdminReports.tsx` |
| Suppression de contenu | **Présente** — RPC `admin_delete_content`, motif, journal | `app/api/admin/content/route.ts` |
| Sentinelles | **Règles**, pas de modèle — réutilisent `evaluateText` | `lib/ai/sentinels.ts` |
| Signaux de sécurité | **Présents** — connexions, rafales, HMAC d'IP | `lib/security/events.ts`, `lib/security/rate-limit.ts` |
| Rôles | **Un seul booléen `is_admin`** — pas de modérateur distinct | migrations 037, 044, 062 |
| Blocage / sourdine / restriction | **Absents** — aucune table, aucun écran | recherche `block|mute|restrict` : rien |
| Sanctions / historique / contestations | **Absents** | recherche `sanction|appeal` : rien |
| 2FA / appareils / connexions | **Absents** | recherche `totp|2fa` : rien |
| Vision Guardian (classifieur, OCR) | **Absent** | pas de dépendance, pas d'appel |
| Video Guardian / Behavior / Code Guardian | **Absents** | pas de module |
| Cibles `story`, message privé, média | **Absentes** du modèle de signalement | contrainte `reports_one_target` |

**Ce que le rapport public avait raison de dire :** la branche commitée ne contient ni moteur, ni file, ni console — parce que tout cela est encore non commité. **Ce qu'il ne pouvait pas voir :** le socle existe déjà dans le working tree et il est testé (`npm run test:moderation`, `test:admin-modules`).

---

## 2. Les cinq moteurs

Chaque moteur rend un **verdict motivé**, jamais une vérité : `allow`, `flag` (publié, mis en file), `quarantine` (non publié, en attente humaine), `block` (refusé à l'entrée).

### 2.1 Text Guardian

- **Entrées** : publications, commentaires, biographies, noms et descriptions de groupes, légendes de stories, descriptions de projets, messages **sur signalement**.
- **Étage 1 — règles** : réutiliser `moderateText` (normalisation, allowlist, catégories). C'est le seul étage qui bloque par défaut.
- **Étage 2 — contexte** : le vocabulaire sécurité est légitime sur DEVNET. Une allowlist de contexte (`exploit`, `CVE`, `payload`, `pentest`, `vulnérabilité`, `chiffrement`, `phishing`, `malware`) abaisse la sévérité d'un terme technique ; elle ne blanchit jamais une menace nominative (« je vais te tuer »).
- **Étage 3 — classifieur optionnel** : interface `TextClassifier` (score 0..1 + catégories), timeout 1,5 s, repli silencieux sur les règles. Aucune donnée envoyée sans politique publiée.
- **Bandes** : `block` si règle critique ou score ≥ 0,90 sur haine/sexuel/violence ; `quarantine` si 0,75–0,90 ; `flag` si 0,50–0,75 ; sinon `allow`.
- **Sortie** : catégories, termes normalisés, score, version de politique. Jamais le texte.

### 2.2 Vision Guardian

- **Entrées** : avatars, photos de profil, images de publications, GIF, pièces jointes, vignettes vidéo.
- **Étage 1** : dHash + liste d'empreintes bannies (déjà là) → refus si distance de Hamming ≤ 6.
- **Étage 2** : heuristique de peau → `flag` uniquement, jamais un blocage.
- **Étage 3** : classifieur image optionnel (nudité, sexuel, violence graphique, symboles haineux) ; OCR **uniquement** sur contenu signalé ou mis en quarantaine.
- **Règles** : une image de profil douteuse part en `quarantine` avec une photo de remplacement neutre, pas en bannissement de compte. Supprimer les métadonnées EXIF avant stockage.
- **Coût** : une passe par média, pas de re-scan à chaque affichage.

### 2.3 Video Guardian

- **Contrainte réelle** : `ffmpeg` n'existe pas sur Vercel ; les vidéos montent jusqu'à 100 Mo côté client, 4 Mo via `/api/media`. L'analyse est **asynchrone**, jamais dans la requête d'envoi.
- **Pipeline** : job `video.inspect` → 12 images clés maximum (1 toutes les 5 s) → Vision Guardian ; piste audio → transcription optionnelle si un worker l'autorise, sinon analyse des métadonnées et du texte de description.
- **Verdict** : `quarantine` jusqu'au verdict ; publication seulement après `allow` ou décision humaine. Une vidéo non analysable n'est pas un motif de bannissement.
- **Signalement** : le signalement d'une vidéo déclenche l'analyse des images clés et remonte les horodatages.

### 2.4 Behavior Guardian

- **Signaux** : créations de comptes par IP hachée et par appareil, messages répétés (empreinte de shingles), envois en rafale, liens identiques, signalements convergents, échecs de connexion.
- **Sortie** : score de risque et raisons ; actions graduées : limitation de débit, challenge, `flag`, jamais suppression.
- **Interdit** : lire le corps des messages privés pour calculer le score. On compte des événements, on ne lit pas.
- **Base** : réutiliser `security_events` et `rate-limit`, ne pas créer un second système de comptage.

### 2.5 Code Guardian

Spécifique à un réseau de développeurs : protéger ceux qui partagent du code.

- **Détecte** : clés AWS/GitHub/OpenAI/Stripe, jetons, blocs PEM, URL de base avec mot de passe, commandes destructrices (`rm -rf /`, `curl | sh`, `chmod 777`, `base64 -d | sh`), dépendances typosquattées (liste maintenue), liens de phishing.
- **Ne fait jamais** : exécuter le code, ouvrir un lien, résoudre une dépendance.
- **Secret vivant dans un contenu public** : blocage de la publication avec message clair (« révoque cette clé, puis republie »), jamais de reproduction de la valeur dans le journal ; `quarantine` si le contenu est déjà publié.
- **Message privé** : analyse **sur signalement** uniquement.
- **Sortie** : type de secret, chemin/ligne, gravité — valeur masquée (`sk-…4f2a`).

---

## 3. Orchestration et verdicts

```
contenu → règles → contexte → classifieur (optionnel) → score → verdict
         ↘ empreinte média ↗                         ↘ file humaine
verdict → publication OU quarantaine OU refus
        → flag (dédupliqué) → décision humaine → sanction éventuelle
        → notification → recours → journal d'audit
```

- **Déduplication** : un flag ouvert par cible et par source (déjà implémenté). Deux raisons différentes = deux flags.
- **Quarantaine** : le contenu n'est visible que de son auteur et des modérateurs ; l'auteur voit un motif normalisé.
- **Délais** : critique < 1 h, warning < 24 h, contestation < 7 jours. Un dépassement est un signal d'exploitation, pas un détail.
- **Métriques** : volume par moteur, taux de confirmation, faux positifs, temps de décision, taux de recours, taux d'annulation. Sans ces chiffres, on ne règle pas des seuils au hasard.
- **Pas de LLM partout** : les règles traitent le volume, le classifieur l'ambigu, l'humain le grave. Un appel par publication est un coût et une fuite de données.

---

## 4. Schéma cible (migration 075+)

À créer en une migration suivie, testée sur PostgreSQL 15, sans toucher aux tables existantes :

```sql
-- Relations individuelles
create table public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
-- idem user_mutes, user_restrictions (commentaires, stories, messages, jusqu'à)

-- Sanctions et recours
create table public.user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('warning','restrict','suspend','ban')),
  reason_code text not null,
  note text not null default '',
  source_flag uuid references public.moderation_flags(id) on delete set null,
  issued_by uuid references public.users(id) on delete set null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  status text not null default 'active' check (status in ('active','lifted','expired')),
  lifted_by uuid references public.users(id) on delete set null,
  lifted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind in ('suspend','ban')) or ends_at is null)
);

create table public.sanction_appeals (
  id uuid primary key default gen_random_uuid(),
  sanction_id uuid not null references public.user_sanctions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending','upheld','overturned')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  decision_note text not null default ''
);
-- invariant par trigger : reviewed_by <> issued_by de la sanction
```

- **RLS** : chacun lit ses blocages, ses sanctions et ses recours ; `is_admin()` lit tout ; écritures révoquées à `anon`/`authenticated`, RPC `security definer` uniquement.
- **Politiques** : `policy_versions(key, version, thresholds jsonb, published_at, published_by)` ; chaque flag référence la version appliquée.
- **Exécutions IA** : `ai_runs(engine, target_type, target_id, model, score, verdict, latency_ms, cost, details)` avec purge à 90 jours.
- **Rôles** : `moderation_roles(user_id, role in ('owner','admin','lead_moderator','moderator','analyst'))`, `is_admin()` reste le garde-fou, les permissions fines s'ajoutent.

---

## 5. Centre Trust & Safety

Ne pas dupliquer la console : **étendre** les modules existants (`moderation`, `content`, `security`, `audit`, `analytics`) et ajouter deux écrans : **Contestations** et **Politiques**.

| Rôle | Peut | Ne peut pas |
|---|---|---|
| `owner` | tout, y compris politiques et rôles | — |
| `admin` | sanctions, suppression, politiques | retirer un owner |
| `lead_moderator` | sanctions, recours, médias | modifier les rôles |
| `moderator` | traiter les flags, signaler, proposer | sanctionner sans validation |
| `analyst` | lecture et métriques | toute écriture |

- **Réauthentification** avant suppression, sanction et changement de rôle.
- **Motifs normalisés** (codes + libellés), pas de champ libre seul.
- **Recours** : le réviseur ne peut pas être l'auteur de la sanction (contrainte base + garde UI).
- **Écrans** : Dashboard (risque, files, délais), AI Monitoring (runs, scores, faux positifs), Reports (global), Users (sanctions, historique), Media (quarantaine), Appeals, Policy, Analytics.
- **Aucune suppression depuis Contestations** : on lève une sanction, on ne réécrit pas l'histoire.

---

## 6. Politiques et vie privée

- **Public** : analyse à l'entrée et sur signalement.
- **Privé** : jamais d'analyse en masse ; signalement ou signaux comportementaux uniquement.
- **Mineurs** : catégorie la plus grave, escalade humaine immédiate, conservation des preuves limitée.
- **Auto-mutilation** : jamais de blocage public ni de message humiliant ; file prioritaire et ressources d'aide.
- **Transparence** : l'auteur d'un contenu en quarantaine connaît la catégorie et la voie de recours, pas le contenu d'autrui.
- **Rétention** : flags 12 mois, runs IA 90 jours, sanctions et recours conservés (preuve), médias bloqués jusqu'à décision de retrait.
- **Fournisseur** : nom, pays, catégories envoyées et base légale documentés avant activation.

---

## 7. Tests et portes de vérification

Existants à faire tourner avant toute livraison :

```bash
npm run test:moderation      # contournements + faux positifs du texte
npm run test:admin-modules   # chaque module admin a une route et un statut
npm run test:boundaries      # frontières d'architecture
npm run test:failover        # la base reste disponible pendant une panne
```

À ajouter avec la migration 075 :

1. **RLS réelle** : deux identités, un modérateur ne lit pas les recours d'un autre rôle sans permission ; `anon` ne lit rien.
2. **Blocage** : A bloque B → plus de follow, de mention, de message, de réaction croisée ; le déblocage restaure.
3. **Sanctions** : une sanction `suspend` sans `ends_at` est refusée ; `lifted` exige `lifted_by` et `lifted_at`.
4. **Recours** : réviseur = auteur de la sanction → refus base ; annulation → sanction `lifted` + journal.
5. **Audit** : chaque action produit une ligne dont la chaîne reste valide.
6. **Code Guardian** : fixtures de clés factices (AWS, GitHub, PEM), commandes dangereuses, typosquats ; aucune valeur secrète dans la sortie.
7. **Vidéo** : job asynchrone, contenu en quarantaine tant que le verdict manque.
8. **Faux positifs** : corpus de phrases techniques (`exploit`, `CVE`, `assassin`, `connaissance`) → aucune sanction.

**Fini quand** : la porte passe sur PostgreSQL 15, les cas RLS sont prouvés avec deux comptes réels, et aucun test ne dépend d'un fournisseur externe.

---

## 8. Feuille de route

**P0 — sans quoi il n'y a pas de Trust & Safety**
1. Rôles et permissions séparés (`moderation_roles` + garde serveur).
2. Sanctions, historique et contestations (migration 075, RPC, écrans).
3. Blocage, sourdine, restriction (tables + effets dans le fil, les messages et les notifications).
4. Signalements v2 : `story`, message privé, média ; motifs normalisés ; statut `in_review`.
5. Text/Vision : score, version de politique, quarantaine, faux positifs mesurés.
6. 2FA TOTP pour les rôles sensibles + journal des connexions.

**P1** : Video Guardian asynchrone, Behavior Guardian, signalement de conversation privée, protections de groupe (mode lent, lecture seule, liste noire de liens, rôles internes), Code Guardian.

**P2** : analyses avancées, centre de sécurité utilisateur (mots masqués, mentions, identifications), filtres de contenu personnalisés, export des données.

Chaque tranche livre : migration + RPC + API + écran + tests + doc d'exploitation. Pas de table sans RLS, pas d'écran sans route, pas de sanction sans recours.

---

## 9. Motifs interdits

- Supprimer un contenu depuis un flag ou une contestation.
- Scanner en masse les messages privés.
- Bloquer sur une heuristique de peau, de vocabulaire ou un score unique.
- Écrire le contenu signalé dans un journal ou un flag.
- Sanctionner sans motif normalisé, sans durée ou sans journal.
- Faire relire un recours par l'auteur de la sanction.
- Promettre une « IA » qui n'existe pas : décrire les règles, les scores et l'humain.
- Envoyer des données à un fournisseur sans politique publiée, timeout et repli.
- Changer un seuil sans version de politique ni mesure de faux positifs.
