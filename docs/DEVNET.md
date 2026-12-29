# DevNet — Documentation officielle

> **Document de référence unique.** Il décrit ce qu'**est** DevNet, ce qu'il **doit** être,
> où il **en est**, et selon quelles règles il **avance**.
>
> | | |
> |---|---|
> | **Statut** | Document vivant — source de vérité produit, technique et d'avancement |
> | **Propriétaire** | Laudes (studio **KICHUB**, Brazzaville) |
> | **Version du dépôt** | branche `main`, commit `9b3cf5a` (2026-12-23) |
> | **Mesures de ce document** | relevées le **2026-12-24** sur le dépôt local (voir §6) |
> | **Langue** | français — l'app tutoie, la doc tutoie |
>
> **Convention d'honnêteté** — chaque chiffre porte une étiquette :
> **✅ mesuré** (commande exécutée sur le dépôt) · **🔍 documenté** (dans une source du dépôt) ·
> **⚠️ déclaré** (non revérifié dans cette session).
> Aucune affirmation n'est présentée comme « fait » sans sa preuve.

---

## Sommaire

1. [Vision et but](#i-vision-et-but)
2. [Positionnement et promesse](#ii-positionnement-et-promesse)
3. [Public, principes, voix](#iii-public-principes-voix)
4. [Périmètre : ce qui est dedans, ce qui est dehors](#iv-périmètre)
5. [Chiffres clés](#v-chiffres-clés)
6. [Architecture](#vi-architecture)
7. [Socle technique](#vii-socle-technique)
8. [Modèle de données](#viii-modèle-de-données)
9. [Identité et design system « Flamme »](#ix-identité-et-design-system-flamme)
10. [Sécurité, vie privée, Trust & Safety](#x-sécurité-vie-privée-trust--safety)
11. [Exploitation](#xi-exploitation)
12. [Qualité : tests et portes de contrôle](#xii-qualité)
13. [Avancement](#xiii-avancement)
14. [Règles non négociables](#xiv-règles-non-négociables)
15. [Gouvernance et process](#xv-gouvernance-et-process)
16. [Annexes](#xvi-annexes)

---

## I. Vision et but

### I.1 Le but, en une phrase

**DevNet est le réseau social des développeurs d'Afrique francophone : un lieu de vie où l'on
publie son code, où l'on rit entre devs, où l'on apprend — pas un outil de travail, pas un
LinkedIn technique.**

### I.2 La promesse

> Un réseau social **fait pour les devs** : publier son code, faire la pub de ses projets,
> rencontrer et discuter avec d'autres devs, collaborer sur un même dépôt, et rigoler entre devs.

Réussite = **une communauté active qui revient chaque jour.** Pas un pic d'inscriptions :
un rythme.

### I.3 Le cœur d'usage, par ordre de priorité

```mermaid
graph LR
    A["1. Partager du code"] --> B["2. Se marrer"]
    B --> C["3. Apprendre"]
    C --> D["4. Publier des trouvailles"]
    D -. conséquence .-> E["Collaborer sur un dépôt"]
    D -. conséquence .-> F["Être recruté"]
    style A fill:#FF7A45,color:#241007
    style E fill:#EFEDE9,stroke-dasharray: 4 4
    style F fill:#EFEDE9,stroke-dasharray: 4 4
```

L'ordre est **inversé** par rapport à un réseau professionnel : on se connaît par le code et
la blague, *ensuite* on travaille ensemble. La collaboration et le recrutement sont des
**conséquences**, jamais des destinations.

### I.4 Ce que DevNet est / n'est pas

| | DevNet | GitHub | LinkedIn |
|---|---|---|---|
| Rôle | la **place publique** | l'**atelier** | le **CV** |
| On y vient pour | vivre avec d'autres devs | travailler sur du code | être trouvé |
| Unité de contenu | le **post polymorphe** | le commit / issue | la ligne de statut |
| Réputation | discrète, dans l'ombre | contributions publiques | badges et titres |
| Public | devs d'Afrique francophone | tout le monde | monde pro |

**DevNet complète GitHub : il ne l'imite pas et ne le remplace pas.** Intégrer un dépôt GitHub
dans DevNet est un *apport* de preuve, pas une reconstitution de l'interface GitHub.

### I.5 Les cinq principes produit

| # | Principe | Conséquence concrète |
|---|---|---|
| 1 | **La communauté passe avant la fonctionnalité** | on retire une fonction qui isole, on garde celle qui fait se rencontrer |
| 2 | **Rien de mensonger, jamais** | ni fausse notification, ni stat inventée, ni compte simulé hors mode démo |
| 3 | **La densité est une qualité** | montrer du contenu plutôt que du vide — pas d'écrans « 0 élément » décoratifs |
| 4 | **Découvrir plutôt qu'expliquer** | une fonction se comprend à l'usage ; pas de tutoriel plein écran |
| 5 | **Léger avant joli, et joli quand même** | budget de performance d'abord, finition ensuite — mais finition quand même |

---

## II. Positionnement et promesse

### II.1 Le post polymorphe

Une seule forme de publication, plusieurs matières — **sans étiquetage** (pas d'onglets
« Code / Fun / News » : c'est la communauté qui trie, via le vote façon Reddit).

```mermaid
graph TD
    P["Publication (une seule forme)"] --> T["Texte libre"]
    P --> C["Bloc de code"]
    P --> D["Diff"]
    P --> S["Sortie de terminal"]
    P --> L["Lien + aperçu"]
    P --> M["Média (image / GIF / vidéo)"]
    C --> X["S'exécute dans le fil, sur clic explicite, en bac à sable"]
    style P fill:#FF7A45,color:#241007
    style X fill:#3DDC84,color:#08301A
```

### II.2 Le mécanisme de mise en avant

- **Vote à deux sens** (haut / bas) façon Reddit : ce qui est utile ou drôle monte.
- **La réputation travaille dans l'ombre** : elle influe sur le classement et la visibilité,
  mais **ne s'affiche pas** en vitrine. Pas de karma géant, pas de classement public — on
  évite la course aux points.
- **Les formules du cœur** (XP, niveaux, score /1000, notation bayésienne, compatibilité,
  poids des preuves) **ne se modifient pas** sans test préalable et décision du propriétaire.

### II.3 Le profil

**Avatar, bio, compétences, stats.** Le pseudo tient lieu de nom.

- la **bio** porte la personnalité ;
- les **compétences** servent à se repérer entre devs ;
- les **stats** racontent l'activité, sobrement ;
- **pas de CV**, pas de parcours scolaire, pas de titre professionnel.

> « On est jugé par ce qu'on fait ici, pas par ce qu'on a écrit ailleurs. »

### II.4 L'entrée immersive

On n'atterrit pas sur une page marketing. On choisit un compte et on est **dans le fil**.
L'app ne se présente pas, elle se vit.

---

## III. Public, principes, voix

### III.1 Public

**Aucune segmentation par statut.** « Dev » est un état d'esprit, pas un métier : étudiants,
professionnels, entreprises, simples curieux — **tout le monde dans le même fil, à égalité**.
Pas de castes, pas de badges de niveau affichés, pas de statut. L'entreprise est un
**citoyen** du réseau, pas une vitrine.

**Contrainte d'usage réelle** : surtout un **téléphone modeste** (iOS Safari, Android) sur un
**réseau lent ou instable**, et un ordinateur pour le code. La performance et le mode
« économie de données » sont des **exigences**, pas des optimisations.

### III.2 Voix et marque

| Aspect | Règle |
|---|---|
| Nom | **DevNet** — nom du produit, **acté** ; aucun changement de nom envisagé |
| Produit du | studio **KICHUB** (Brazzaville) — DevNet peut avoir sa propre identité |
| Ton | neutre et professionnel, **français simple**, **tutoiement** dans l'app |
| Humour | **pas imposé par la plateforme** — il vit dans le contenu des membres |
| Sobriété | l'app **ne crie jamais**. Modèle de référence cité : **Apple** |
| Couleur | admise **uniquement quand elle porte une information** |
| Interdits | **pas de violet**, pas d'animation décorative, pas de lueur, pas de gadget |

### III.3 Accessibilité et inclusion — cible WCAG 2.1 AA

| Exigence | Seuil |
|---|---|
| Contraste texte / fond | **4,5:1** |
| Focus | **visible** sur toute action au clavier |
| Navigation | **clavier complet**, ordre de lecture cohérent |
| Cibles tactiles | **44 px** minimum par zone interactive |
| Motion | `prefers-reduced-motion` **respecté** |
| Taille de texte | **jamais sous 12 px** |
| Champs sur mobile | **16 px** (sinon le navigateur zoome) |

---

## IV. Périmètre

### IV.1 Dedans

| Domaine | Contenu |
|---|---|
| **Fil** | publication polymorphe, vote, commentaires en fils, citations, republication, signets |
| **Stories** | statuts éphémères, vues, réactions, stickers, médias, gestes |
| **Profils** | bio, compétences, stats, heatmap d'activité, badges, abonnements |
| **Communautés & groupes** | salons texte/vocaux, dépôt partagé, épingle, votes internes |
| **Messagerie** | conversations, accusés de lecture, pièces jointes, notes vocales, appels |
| **Projets & dépôts** | pages projet, issues, pull requests, branches, fichiers, liens GitHub |
| **Preuves & réputation** | preuves vérifiables, notation, recommandation, vérification de profil |
| **Gamification** | XP, niveaux, séries, défis, quêtes du jour, succès, badges |
| **Code exécutable** | exécution dans le fil, IDE, exécuteur isolé |
| **Trust & Safety** | signalements, sanctions, recours, audit, rôles de modération |
| **Administration** | tour de contrôle (comptes, contenu, sécurité, incidents, télémétrie) |
| **Intégrations** | OAuth GitHub/Google, import de dépôt, aperçus de liens, GIF |

### IV.2 Dehors — **à ne jamais annoncer**

| Hors périmètre | Pourquoi |
|---|---|
| **Chiffrement de bout en bout** | non implémenté ; l'affirmer serait mensonger |
| **Appels audio/vidéo** | hors périmètre déclaré — voir toutefois §10.6 sur l'état réel des `calls` |
| **Monétisation** | hors périmètre |
| **Disponibilité garantie / conformité légale / absence de faille** | jamais promis |
| **Vidéo haute définition** | le budget et les quotas ne le permettent pas |

> Règle 12 : **tu ne promets rien que le produit n'offre pas.**

---

## V. Chiffres clés

### V.1 Relevé sur le dépôt — ✅ mesuré le 2026-12-24

| Indicateur | Valeur | Commande |
|---|---|---|
| Pages applicatives | **41** | `find app -name page.tsx` |
| Layouts | **21** | `find app -name layout.tsx` |
| Routes API | **107** | `find app/api -name route.ts` |
| dont API publique v1 | **11** | `find app/api/v1 -name route.ts` |
| Composants React | **195** | `find components -name '*.tsx'` |
| Fichiers `lib/` | **229** | `find lib -name '*.ts'` |
| Fichiers `modules/` | **45** | `find modules -name '*.ts'` |
| Scripts `scripts/test-*.ts` | **90** | `ls scripts/test-*.ts` |
| Specs Playwright (`tests/`) | **13** | `find tests -name '*.spec.ts'` |
| **Lignes TypeScript/TSX** | **151 728** | `cat` sur `app components lib modules hooks` |
| **Lignes CSS** | **13 741** | `cat app/*.css` (7 feuilles) |
| Feuilles CSS | **7** | `tokens, globals, classique, dn, dn-site, flamme, flamme-ui` |
| Migrations SQL | **110** (+ `000_compat.sql`, `bootstrap/roles.sql`) | `ls db/migrations` |
| `CREATE TABLE` distincts | **101** | `grep -rhiE "^\s*create table"` |
| `CREATE POLICY` | **272** | `grep -rhoiE "create policy"` |
| `CREATE INDEX` | **176** | `grep -rhoiE "create (unique )?index"` |
| `CREATE FUNCTION` | **151** | `grep -rhoiE "create (or replace )?function"` |
| `CREATE TRIGGER` | **78** | `grep -rhoiE "create trigger"` |
| Appels `@supabase/*` | **0** | migration Supabase **terminée** |
| Appels `.from(` PostgREST | **0** | **terminé** (cible historique : 289 → 0) |
| Fichiers modifiés non commités | **40** | `git status --porcelain` |

### V.2 Historique — 🔍 documenté

| Repère | Source | Valeur |
|---|---|---|
| Référence qualité initiale | `docs/MISSION.md` | ~296 fichiers TS/TSX, 35 pages, 39 migrations, 33 suites (~2 231 vérifications) |
| Base Systalink mesurée | `docs/ops/db-capabilities.md` (2026-11-14) | 71 migrations, **61 tables**, **178 politiques RLS** |
| Base locale mesurée | `docs/ops/db-capabilities.md` (2026-11-09, PostgreSQL 18.3) | 46 tables, 160 politiques, 52 fonctions, 32 déclencheurs *(état antérieur)* |
| Données importées | `docs/ops/db-capabilities.md` | 43 comptes, 2 831 lignes (2026-11-14) |

> **Écart signalé** : les politiques sont passées de 178 (2026-11-14) à **272 statements**
> aujourd'hui — la base a beaucoup grossi depuis la dernière mesure distante. Une **relevé
> distante** est à refaire (voir §13, reste ouvert).

---

## VI. Architecture

### VI.1 Principe directeur

**Monolithe modulaire, ports et adaptateurs, domaine par domaine.** Aucun service externe
n'est structurant : chacun est un **adaptateur remplaçable** derrière un port.

```mermaid
flowchart TD
    subgraph UI["Couche présentation"]
        P["app/ — pages & routes (41 pages, 107 API)"]
        C["components/ — 195 composants"]
        H["hooks/ — 10 hooks"]
    end

    subgraph SVC["Couche service (lib/)"]
        S["lib/*.ts — 229 fichiers : règles métier pures, domaines, utilitaires"]
        APIF["lib/api/client.ts — façade de compatibilité"]
    end

    subgraph MOD["Couche domaine (modules/)"]
        M["auth · events · feed · messages · moderation · stickers · stories"]
        PORTS["modules/*/ports — contrats sans type SDK"]
    end

    subgraph INFRA["Couche infrastructure (platform/)"]
        CONT["platform/container.ts · auth-container.ts · server-container.ts"]
        PG["platform/infrastructure/postgres/ — pool, TLS, RLS, failover, contrat schéma"]
    end

    subgraph CIBLES["Adaptateurs"]
        MEM["memory — mode démo en mémoire"]
        REST["rest — gateway /api/rest"]
        HTTP["http — PostgreSQL direct"]
    end

    P --> C
    C --> H
    C --> S
    H --> S
    S --> APIF
    S --> MOD
    M --> PORTS
    PORTS --> CONT
    CONT --> MEM
    CONT --> REST
    CONT --> HTTP
    REST --> PG
    HTTP --> PG
    APIF --> P_REST["app/api/rest + app/api/auth"]
    P_REST --> PG

    classDef flame fill:#FF7A45,color:#241007
    classDef infra fill:#EFEDE9,stroke:#CFC9C0
    class MOD,PORTS,CONT flame
    class PG,CIBLES infra
```

### VI.2 Règle d'or de la dépendance

```
page  →  service (lib)  →  port (modules/*/ports)  →  adaptateur (platform/container)
```

- **Aucune page n'importe un SDK fournisseur** (ni `@supabase/*`, ni `pg` directement).
- **Aucun composant n'importe un adaptateur.**
- Les **règles métier pures** (progression, notation, preuves, calculs) sont séparées des
  appels réseau et **ne changent pas** lors d'une migration d'architecture.

### VI.3 Domaines modulisés

| Domaine | Frontière | Infrastructure | API publique |
|---|---|---|---|
| `auth` | `modules/auth/ports` | PostgreSQL, OAuth, cookie httpOnly | `modules/auth/index.ts` |
| `events` | `modules/events/ports` | mémoire ou REST | ✅ |
| `feed` | `modules/feed/ports` | mémoire, REST, HTTP | ✅ |
| `messages` | `modules/messages/ports` | REST | ✅ |
| `moderation` | `modules/moderation/ports` | REST, moteurs locaux | ✅ |
| `stickers` | `modules/stickers/ports` | PostgreSQL / REST | ✅ |
| `stories` | `modules/stories/ports` | PostgreSQL | ✅ |

### VI.4 Chemin d'une requête type (fil)

```mermaid
sequenceDiagram
    participant U as Navigateur
    participant P as app/feed
    participant L as lib/social.ts
    participant K as platform/container.ts
    participant A as modules/feed/application
    participant R as FeedRepository (port)
    participant D as Adaptateur REST/HTTP
    participant DB as PostgreSQL

    U->>P: GET /feed
    P->>L: lecture paginée
    L->>K: choix d'adaptateur (démo / REST / HTTP)
    K->>A: exécution du cas d'usage
    A->>R: port FeedRepository
    R->>D: adaptateur
    D->>DB: SQL (RLS via withUser)
    DB-->>D: lignes
    D-->>R: entités typées
    R-->>A: enrichissement + état « J'aime »
    A-->>P: résultat
    P-->>U: rendu + état de reprise typé en cas d'erreur
```

### VI.5 Deux cibles de déploiement, un seul code

L'application tourne **telle quelle** sur Vercel (`next build`) et sur **Cloudflare Workers**
(via `vinext`, Next.js sur Vite). **Rien dans `app/`, `lib/` ou `components/` ne connaît la
cible.**

```mermaid
flowchart LR
    SRC["app/ · lib/ · components/"] --> V1["next build → Vercel"]
    SRC --> V2["vite build → Cloudflare Workers"]
    V1 --> DEP1["devnet-brown.vercel.app"]
    V2 --> DEP2["Worker + ASSETS + R2"]
    V1 -.partage .-> DB[(PostgreSQL)]
    V2 -.partage .-> DB
```

**Trois pièces seulement portent la différence :**

| Fichier | Rôle |
|---|---|
| `cloudflare.config.ts` | nom du Worker, liaisons (`ASSETS`, `HYPERDRIVE`), secrets envoyés au déploiement |
| `vite.config.ts` | alias + greffons `vinext` et `cloudflare` |
| `cf-pg-neon.ts`, `cf-native-image-stub.ts` | les deux seules dépendances que `workerd` ne peut pas charger |

| Problème | Solution |
|---|---|
| `pg` garde un pool de sockets ; `workerd` interdit de réutiliser une socket entre deux requêtes | alias → adaptateur `cf-pg-neon.ts` sur **Cloudflare Hyperdrive** (`HYPERDRIVE`) : client neuf par requête ou transaction, pool réel côté Hyperdrive ; pilote `pg` conservé pour PostgreSQL Systalink |
| `@napi-rs/image` publie un binaire natif par plateforme | alias → stub qui lève ; `lib/media/image.ts` lit les dimensions dans les 30 premiers octets et republie tel quel (PNG/JPEG/WebP fixe/BMP) ; **AVIF et HEIC refusés** |

```bash
npm run dev:vinext       # rendu Workers en local (port 3001)
npm run build:vinext     # bundle Worker dans .cloudflare/
npm run start:vinext     # prévisualisation, secrets lus dans .dev.vars
npm run deploy:vinext    # publication
npx cf deploy --secrets-file .env.production
```

---

## VII. Socle technique

### VII.1 Stack

| Couche | Choix | Version |
|---|---|---|
| Framework | **Next.js** (App Router, Turbopack) | `^16.5.0` |
| Rendu alternatif | **vinext** (Next.js sur Vite → Workers) | `^1.4.7` |
| UI | **React** | `^19.3.1` |
| Langage | **TypeScript** strict | `^5` |
| Styles | **Tailwind CSS v4** (tokens CSS-first via `@theme`) | `^4` |
| Base de données | **PostgreSQL** — production **Supabase** (depuis le 2026-12-26), miroir local **18.3** (docker) | `pg ^8.23.1`, `@neondatabase/serverless ^1.2.2` |
| Accès données | Gateway maison `app/api/rest` (contrat PostgREST) + adaptateurs PostgreSQL | — |
| Auth | Sessions **httpOnly**, mots de passe **scrypt**, OAuth **Google / GitHub** | `modules/auth` |
| Éditeur de code | **Monaco** | `@monaco-editor/react ^4.7.0` |
| Icônes | **Phosphor** | `@phosphor-icons/react ^2.1.10` |
| Médias | **sharp** (vendorisé), `@vercel/blob`, `@napi-rs/image` | — |
| Push | **Web Push** chiffré | `@block65/webcrypto-web-push` |
| Tests | **tsx** (unitaires/contrats) + **Playwright** (e2e) | `@playwright/test ^1.65.0` |
| Lint | **ESLint 9** + `eslint-config-next` | `^9` |
| Secrets | **gitleaks** en CI | action `gitleaks/gitleaks-action@v2` |
| Cibles | **Vercel** + **Cloudflare Workers** | `wrangler ^4.160.1`, `cf ^1.0.0-rc.7` |

### VII.2 Polices

| Rôle | Police | Usage |
|---|---|---|
| Titres (thème Encre/Papier) | **Space Grotesk** | display |
| Texte | **Instrument Sans** | corps |
| Thème Savane | **Inter + Poppins** | variante |
| Données | **IBM Plex Mono** | chiffres, code |

> **Design « Flamme » (voir §9)** : **Bricolage Grotesque** (titres), **Plus Jakarta Sans**
> (contenu), **JetBrains Mono** (code). Chargées via `next/font`.

### VII.3 Structure du dépôt

```
devnet/
├── app/                 41 pages · 107 routes API · 21 layouts · 7 feuilles CSS
├── components/          195 composants  (da/ · flamme/ · ui/)
├── hooks/               10 hooks
├── lib/                 229 fichiers — règles métier, domaines, services
├── modules/             45 fichiers — auth, events, feed, messages,
│                                    moderation, stickers, stories (ports + app)
├── platform/            conteneur d'injection + infrastructure PostgreSQL
├── db/                  bootstrap/ · compat/ · migrations/ (110)
├── scripts/             107 scripts — db/, pwa/, legal/, 90 tests
├── tests/               13 specs Playwright
├── docs/                la documentation (ce fichier y vit)
├── design-reference/    maquette HTML de référence (DA flamme)
├── .impeccable/         prototype de référence (source du port CSS)
├── cloudflare/          configuration Cloudflare
└── public/              actifs statiques, PWA, captures
```

### VII.4 Scripts d'exploitation principaux

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement Next.js |
| `npm run build` | génération des actifs PWA + `next build` |
| `npm run lint` | ESLint |
| `npm run test` | **batterie complète** (90 suites enchaînées) |
| `npm run verify:ui` | `ui:lint` + `ui:motion` + `ux:check` |
| `npm run verify:ui:browser` | Playwright e2e |
| `npm run db:migrate` | migrations (simulation par défaut) |
| `npm run db:migrate:remote` | migrations distantes |
| `npm run db:backup` / `db:backup:remote` | sauvegarde chiffrée |
| `npm run db:restore` | restauration |
| `npm run db:guard` | garde-fou d'accès à la base |
| `npm run db:schema-contract` | contrat de schéma |
| `npm run db:tls-audit` | audit TLS |
| `npm run verify:legal` | licences + parité CSS + SBOM |

---

## VIII. Modèle de données

### VIII.1 Migrations

```mermaid
flowchart LR
    B["db/bootstrap/roles.sql"] --> C["db/compat/000_compat.sql"]
    C --> M["db/migrations/001…111_*.sql<br/>(110 fichiers)"]
    M --> T["tables · politiques · index · fonctions · déclencheurs"]
    T --> S["schema_migrations (journal d'application)"]
```

**Règle 5** : *ne jamais modifier une migration déjà appliquée.* Toute correction = **nouvelle
migration rétro-compatible**.

### VIII.2 Périmètre des migrations (regroupement par noms réels — ✅ lu dans `db/migrations/`)

> Les numéros vont de `001` à `111`, avec le **`029` absent** : 110 fichiers.
> Aucune n'a été modifiée après application (règle 5).

| Plage | Sujets réellement couverts |
|---|---|
| `001–010` | schéma, comptes, index, fondations, social, messagerie, recherche, fichiers commit, projets, notifications |
| `011–020` | signalements, branches, issues, pull requests, pages projet, réactions, accusés de lecture, profondeur sociale, présence, rôles de groupe |
| `021–028` | vérité d'appartenance, réactions emoji, **preuves**, géographie, forks, liens de profil, réglages projet, **communautés** |
| `030–040` | connexions, notes de projet, droits de création, thème utilisateur, pouce de réaction, lien de projet live, **vérification**, repli RLS, hot paths social, confidentialité e-mail |
| `041–050` | profondeur de message, état plugin, **outbox d'événements**, `is_admin` exigeant une identité, acteurs de notification, **sessions d'auth**, interactions story, stickers custom, gestes story, carte DM |
| `051–060` | médias story, GIF de post, médias de message, unicité e-mail, fichiers médias, **identités OAuth**, URL de stockage, audit admin, avatar |
| `061–072` | réinitialisation de mot de passe, **grants de rôle applicatif**, retrait d'extensions, abonnements push, contrôles de texte/com., thème **Savane**, confidentialité médias, URLs relatives, purge des stories expirées, audience de story, réglages plateforme, modules admin |
| `073–080` | chaîne de sécurité/modération, chaîne d'audit (UTC), **Trust & Safety** (`core`, `policy_cases`, `guards`, `reader_roles`), acteur d'audit, **`revoke_service_role`** |
| `081–091` | audience médias story, aperçus de liens, **citations**, mentions de code, demandes d'amitié, **republications**, pièces jointes de post, titres de post, réservation de fichiers, **recherche plein texte**, fil masqué |
| `092–101` | jetons d'API, contrôle d'URL GIF, édition de messages de groupe, épingles de communauté, épingles partagées, **votes de post de communauté**, événements de télémétrie, notes vocales, flotte de bots, **champs chiffrés** |
| `102–111` | **appels**, état média d'appel, ondes vocales + invités d'appel, collections de stickers, vidéos de fil, handoffs d'auth, lacunes d'automatisation, défauts d'utilisateurs, **lives** (110), **votes négatifs** (111) |

### VIII.3 Chiffres du schéma — ✅ mesuré le 2026-12-24

```mermaid
graph LR
    A["110 migrations"] --> B["101 tables"]
    A --> C["272 politiques RLS"]
    A --> D["176 index"]
    A --> E["151 fonctions"]
    A --> F["78 déclencheurs"]
    style A fill:#FF7A45,color:#241007
```

| Objet | Nombre |
|---|---|
| Tables distinctes | **101** |
| Politiques RLS (`CREATE POLICY`) | **272** |
| Index | **176** |
| Fonctions | **151** |
| Déclencheurs | **78** |

### VIII.4 Règles d'accès

```mermaid
flowchart TD
    R["Requête applicative"] --> S["withUser — identité par requête"]
    S --> T["BEGIN · SET LOCAL ROLE · set_config(..., true)"]
    T --> Q["SQL exécuté sous RLS"]
    Q --> U["COMMIT"]
    X["withAnon — lecture publique"] --> Q2["SQL anonyme, RLS anonyme"]
    Y["❌ Interdit"] --> Z["devnet_u comme rôle de l'application<br/>SET ROLE au niveau de la session<br/>propriétaire de la base"]

    style Y fill:#FF4D6D,color:#fff
    style Z fill:#FFE1D3
```

| Règle | Détail |
|---|---|
| **Identité par requête** | `SET LOCAL ROLE` + `set_config(..., true)` **dans une transaction**, jamais au niveau session (un pool fuirait l'identité entre utilisateurs) |
| **Aucun rôle privilégié** | l'application ne se connecte **jamais** en propriétaire, ni avec un rôle pouvant devenir `service_role` |
| **Rôle applicatif** | `devnet_app` — non propriétaire, membre de `authenticated`, **pas** membre de `service_role` |
| **Cookies** | session dans le cookie **httpOnly** `devnet_session` |
| **Preuve d'identité** | la session **serveur**, jamais un identifiant fourni par le navigateur |

### VIII.5 Stratégie d'accès : l'arbre de décision

```mermaid
flowchart TD
    Q{"Le rôle applicatif a-t-il<br/>le droit d'activer la RLS ?"} -->|oui| A["Stratégie A<br/>RLS conservé via couche de compatibilité 000_compat.sql"]
    Q -->|non| B["Stratégie B<br/>règles d'accès appliquées dans l'API"]
    A --> C["Recommandée : la base garde sa défense"]
    B --> D["Repli : l'API devient le seul filet"]
    style A fill:#3DDC84,color:#08301A
    style B fill:#FFC53D,color:#3A2600
```

---

## IX. Identité et design system « Flamme »

### IX.1 La direction artistique

La référence visuelle est la **maquette HTML validée** — `design-reference/devnet-reference.html`
(et son port `.impeccable/mocks/prototype/index.html`). Le design system est publié sous le nom
**« DevNet Flamme »** (projet Stitch `assets/11557824067588828879`, généré depuis
`docs/ui-redesign/DESIGN.md`).

> **Règle de portage** : on **translate la maquette dans l'app existante** (préfixe CSS `.dn`,
> tokens CSS). On ne remplace **ni** le framework, **ni** le routage, **ni** les appels API,
> **ni** l'auth.

### IX.2 Palette

| Jeton | Clair | Sombre | Rôle |
|---|---|---|---|
| `canvas` | `#F6F5F3` | `#0D0E10` | fond général |
| `card` / surface | `#FFFFFF` | `#15171A` | cartes |
| `raised` | `#EFEDE9` | `#1D2024` | surface surélevée |
| `sunk` | `#E8E5E0` | — | creusé |
| `line` | `#E4E0DA` | — | filets |
| `line2` | `#CFC9C0` | — | filets forts |
| `tx` | `#141210` | `#F6F5F3` | encre principale |
| `tx2` | `#4A4642` | — | encre secondaire |
| `tx3` | `#6A655F` | — | encre tertiaire |
| **`primary`** | **`#FF7A45`** | `#FF7A45` | **accent flamme** |
| `on-primary` | `#241007` | — | texte sur accent |
| **`secondary`** | **`#D61F4B`** | `#FF4D6D` | live, urgent |
| **`tertiary`** | **`#E09B00`** | `#FFC53D` | niveaux, XP, signets |
| **`success`** | **`#12A15A`** | `#3DDC84` | validé, republié |
| `me` | `#FFE1D3` | — | messages envoyés |

**Dégradé signature (obligatoire) :**

```
flame         linear-gradient(90deg, #FF7A45, #FF3D7F, #FFC53D)
flame-conic   conic-gradient(from 0deg, #FF7A45, #FF3D7F, #FFC53D, #FF7A45)
```

> **Interdit absolu : le violet.** Ni dégradé violet, ni bleu-violet « IA ».

### IX.3 Typographie et formes

| | Flamme | Échelle |
|---|---|---|
| Display | **Bricolage Grotesque** | xs 12 · sm 13 · base 15 · lg 17 · xl 21 · 2xl 26 · 3xl 32 |
| Corps | **Plus Jakarta Sans** | poids 400 / 500 / 600 / 700 / 800 |
| Mono | **JetBrains Mono** | code, données |
| Rayons | — | `sm 12` · `md 16` · **`card 22`** · `pill 999` |
| Espacement | — | `xs 4` · `sm 8` · `md 14` · `lg 16` · `xl 24` |

### IX.4 Composants signatures

| Composant | Spécification |
|---|---|
| Carte | rayon **22 px**, bordure `1px #E4E0DA`, fond blanc, padding `14px 16px` |
| Bouton primaire | fond `#FF7A45`, texte `#241007`, rayon **999 px** |
| Bouton live | fond `#D61F4B`, texte blanc, rayon **8 px** |
| Tab bar | fond blanc, rayon **26 px**, hauteur **66 px**, pastille active `#FFE1D3` |
| Anneau story | **64 px**, épaisseur **2,5 px** — non vu : dégradé `flame-conic` animé ; vu : `1.5px #CFC9C0` |

### IX.5 Coque applicative — une seule

```mermaid
flowchart LR
    A["AppShell<br/>components/AppShell.tsx"] --> B["DaShell<br/>components/da/DaShell.tsx"]
    B --> C["FlammeShell<br/>components/flamme/FlammeShell.tsx"]
    C --> D["page"]

    style C fill:#FF7A45,color:#241007
```

- **41 `page.tsx` n'importent aucun CSS** : tout le CSS est chargé **une fois** par
  `app/layout.tsx` — 6 imports directs (`globals`, `classique`, `dn`, `dn-site`,
  `flamme`, `flamme-ui`) plus `tokens.css` importé par `globals.css`, soit **7 feuilles**.
- Desktop : **3 zones** — rail gauche / centre / panneau droit.
- Mobile : **tab bar flottante**, vues plein écran, safe areas, transitions liste → détail.

### IX.6 Charges CSS

| Fichier | Lignes | Rôle |
|---|---|---|
| `app/globals.css` | **9 170** | socle, utilitaires, composants génériques, `.da-*` |
| `app/dn-site.css` | **1 070** | ajustements maison du site (**jamais régénéré**) |
| `app/flamme.css` | **787** | thème flamme |
| `app/tokens.css` | **671** | jetons |
| `app/dn.css` | **666** | port automatique de la maquette (`.dn`, `dn-*`) |
| `app/flamme-ui.css` | **722** | composants flamme |
| `app/classique.css` | **655** | thème classique (conservé) |
| **Total** | **13 741** | |

> `app/dn.css` est **régénéré** par `scripts/port-maquette-css.cjs` ; les ajustements propres
> au site vivent dans `app/dn-site.css`. Ne jamais les confondre.

### IX.7 Thèmes

| | |
|---|---|
| Thème **verrouillé** | `lib/themes.ts` → `THEME_LOCKED = true` |
| Défaut | `DEFAULT_THEME = "flamme"` |
| Verrouillage | `normalizeTheme()` / `applyTheme()` forcent **toujours** `"flamme"` |
| Conservés | `classique` et `charte` restent disponibles dans le code |

### IX.8 Interdits de conception

| Interdit | Raison |
|---|---|
| Dashboard SaaS générique | DevNet n'est pas un outil de gestion |
| Bootstrap | dette et identité étrangère |
| Minimalisme vide | la densité est une qualité (principe 3) |
| Tout-en-carte | casse la hiérarchie |
| Dégradés violets / bleu-violet | interdit marque |
| Glassmorphism excessif | l'app ne crie jamais |
| DA « IA » générique | identité propre exigée |
| Animation décorative, lueur, gadget | sobriété Apple |

---

## X. Sécurité, vie privée, Trust & Safety

### X.1 Hiérarchie des priorités

```
sécurité et vie privée  >  accessibilité et performance  >  justesse fonctionnelle
      >  fonctionnalités  >  beauté
```

### X.2 Actifs et contrôles

```mermaid
flowchart TD
    subgraph A["Actifs"]
        A1["Comptes et sessions"]
        A2["Contenu des membres"]
        A3["Secrets et jetons"]
        A4["Base PostgreSQL"]
        A5["Médias"]
    end
    subgraph C["Contrôles"]
        C1["Cookie httpOnly + scrypt + session serveur"]
        C2["RLS PostgreSQL + identité par requête"]
        C3["gitleaks en CI + .gitignore .env*"]
        C4["TLS verify-full + chiffrement au repos des dumps"]
        C5["StoragePort — envois signés, quota, privé jamais public"]
    end
    A1 --> C1
    A2 --> C2
    A3 --> C3
    A4 --> C4
    A5 --> C5
```

### X.3 Les 12 règles qui ne se discutent pas

| # | Règle |
|---|---|
| 1 | **Secrets** : jamais affichés, répétés, journalisés, committés. Un secret en clair = **compromis, à renouveler immédiatement** |
| 2 | **TLS** : `sslmode=verify-full` (ou `require`), **jamais** `disable` / `prefer` / `allow` pour des données réelles |
| 3 | **Aucune écriture distante** sans : simulation → plan affiché → **confirmation** → exécution → vérification |
| 4 | **Interdit sans confirmation écrite** : `DROP`, `TRUNCATE`, `DELETE`/`UPDATE` sans `WHERE`, `db:reset`, redimensionnement, arrêt, suppression |
| 5 | **Ne jamais modifier une migration appliquée** — nouvelle migration rétro-compatible |
| 6 | **Jamais en propriétaire ni en `service_role`** — identité **par requête** |
| 7 | **Toutes les suites, `tsc --noEmit`, ESLint et le build restent verts** — ne jamais affaiblisser un test, un seuil ou une porte |
| 8 | **Pas de « big bang »** — une tranche verticale, testée, avec retour arrière, puis la suivante |
| 9 | **Honnêteté** — chaque affirmation étiquetée ✅ / 🔍 / ⚠️ |
| 10 | **Pas de code non fiable** exécuté dans l'app ni avec accès à la base/secrets ; exécution de code publié = **bac à sable, sur clic explicite** |
| 11 | **L'interface n'appelle aucun SDK fournisseur** — services et ports uniquement |
| 12 | **Ne rien promettre que le produit n'offre pas** |

### X.4 Trust & Safety — les cinq moteurs

```mermaid
flowchart TD
    IN["Contenu publié"] --> E1["Moteur texte"]
    IN --> E2["Moteur images"]
    IN --> E3["Moteur vidéos"]
    IN --> E4["Moteur comportement"]
    IN --> E5["Moteur code"]

    E1 --> V{"Orchestration<br/>verdicts gradués"}
    E2 --> V
    E3 --> V
    E4 --> V
    E5 --> V

    V -->|sain| OK["Publication normale"]
    V -->|limite| W["Avertissement / limite"]
    V -->|signalé| F["File de signalements"]
    F --> M{"Rôles de modération"}
    M -->|modérateur| S["Sanction"]
    M -->|administrateur| S2["Sanction + audit"]
    S --> AP["Contestation (recours)"]
    AP --> D{"Décision motivée"}
    D -->|confirmée| S3["Sanction maintenue"]
    D -->|annulée| R["Levée + réparation"]

    style V fill:#FF7A45,color:#241007
    style S fill:#FF4D6D,color:#fff
    style R fill:#3DDC84,color:#08301A
```

| Élément | Localisation |
|---|---|
| Orchestration | `modules/moderation` + `lib/moderation/` |
| Moteurs locaux | `lib/security/` |
| Écrans | `app/admin/` (tour de contrôle), `app/moderation/` |
| Migrations | `075` → `079` (+ `059_admin_audit`, `044_is_admin_requires_identity`) |
| État détaillé | `docs/engineering/TRUST-SAFETY-STATUS.md` |

### X.5 Médias

| Règle | Détail |
|---|---|
| Port | **`StoragePort`** — jamais appelé directement par l'interface |
| Envoi | **signés uniquement**, secret d'API côté serveur |
| Contenu privé | pièces jointes de messages **jamais** servies en diffusion publique |
| Formats | AVIF et HEIC **refusés** (pas de décodage non contrôlé) |
| Quotas | **surveillés** ; purge planifiée (`npm run media:purge`, cron `purge-media`) |
| Fournisseur | **Cloudinary** en cible historique — derrière le port, donc remplaçable |

### X.6 Point d'honnêteté sur les appels

Le périmètre officiel déclare les appels **hors champ** (§4.2). Le dépôt contient toutefois
`app/api/calls/*`, les migrations `102_calls`, `103_call_media_state`,
`104_voice_waveform_and_call_guests`, la lib `lib/calls.ts` et `docs/ops/turn.md` (relais TURN).
**Ce travail existe mais n'est pas promis publiquement** : il ne doit pas être annoncé tant que
le périmètre n'a pas été revu et décidé.

---

## XI. Exploitation

### XI.1 Base de données

```mermaid
flowchart TD
    subgraph PROD["Production"]
        P1["Supabase devnet-prod — PostgreSQL 17, eu-west-1"]
    end
    subgraph LOC["Local"]
        L1["PostgreSQL 18.3 — docker-compose.yml"]
    end
    subgraph ANC["Anciennes bases, plus utilisées"]
        S1["Neon (quota dépassé)<br/>Systalink (injoignable)"]
    end
    APP["Application (Vercel / Workers)"] --> P1
    APP -.DB_TARGET.-> L1
    S1 -.scripts/db/merge-from-source.ts.-> P1

    style P1 fill:#FF7A45,color:#241007
    style S1 fill:#FFE1D3,stroke-dasharray: 5 5
```

| Repère | 🔍 documenté |
|---|---|
| PostgreSQL Systalink | **15** probable (nœud Kubernetes), 1 cœur, ~1 Go RAM, ~5 Go, **pas d'autoscaling**, pas de HA |
| TLS | `sslmode=verify-full` avec `root.crt` (CA valable jusqu'au **2027-10-23**) |
| Rôles | `anon`, `authenticated` (`NOLOGIN NOINHERIT`), `service_role` (`NOLOGIN NOINHERIT BYPASSRLS`) |
| Rôle applicatif | **`devnet_app`** — membre de `authenticated`, **pas** de `service_role` |
| ⚠️ Risque historique | `devnet_u` pouvait `SET ROLE service_role` → **l'application ne doit jamais se connecter avec `devnet_u`** |
| Données importées | 43 comptes, 2 831 lignes (2026-11-14) |
| Production réelle | **Supabase `devnet-prod`** (`devnet-brown.vercel.app`) depuis le 2026-12-26, sans base de secours. L'application n'utilise que PostgreSQL, pas l'API Supabase |
| Fusion du 2026-12-27 | ✅ 7 054 lignes reprises de la sauvegarde Neon du 22/12 (76 comptes, 36 profils), clés étrangères vérifiées. ⚠️ Ce qui a été écrit sur Neon **après le 22/12 02:12 UTC** n'y est pas : à rattraper avec `merge-from-source.ts` quand Neon répondra |
| Droits des membres | Migration **118** : e-mail illisible, compteurs tenus par la base seule. Une colonne ajoutée à `users` doit recevoir son propre `grant select` |

### XI.2 Sauvegardes, bascule, secours

| Sujet | État | Source |
|---|---|---|
| Sauvegarde chiffrée | **✅ effectuée et restauration testée le 2026-11-09** — dump chiffré GPG vers Cloudflare **R2**, jamais en clair | `docs/ops/backups.md` |
| Planification | **GitHub Actions quotidien** `db-backup.yml` (secrets : `DATABASE_URL`, `DATABASE_PASSPHRASE`, `R2_*`) | `.github/workflows/db-backup.yml` |
| Bascule automatique | **✅ éprouvée sur deux vraies bases — 13 cas** ; `DATABASE_URL` → primaire, `DATABASE_URL_STANDBY` → pooler | `docs/ops/failover.md` |
| Limite du secours | le standby est le **pooler de la même base** : il couvre la panne d'un endpoint, **pas la perte de données** | `docs/ARCHITECTURE.md` |
| Plan de sortie | changer d'hébergeur PostgreSQL en **moins d'une journée** : le seul point de bascule est `DATABASE_URL` | `docs/ops/exit-plan.md` |

### XI.3 Runbook et incidents

| Document | Contenu |
|---|---|
| `docs/ops/runbook.md` | procédures — **aucune commande n'affiche ni ne demande un mot de passe dans l'URL** |
| `docs/ops/incidents.md` | **règle d'or** : ne rien supprimer, ne rien redimensionner, ne pas redémarrer avant une sauvegarde et l'accord écrit |
| `docs/ops/ticket-systalink-roles.md` | modèle de ticket d'administration (résolu 2026-11-09) |
| `docs/ops/turn.md` | relais TURN pour les appels (voir §10.6) |
| `docs/ops/db-capabilities.md` | mesures de capacités, sans secret |

### XI.4 CI / CD

```mermaid
flowchart TD
    PUSH["push / PR sur main"] --> G["job secrets<br/>gitleaks"]
    PUSH --> B["job build"]
    PUSH --> D["job database"]

    B --> B1["npm ci · tsc --noEmit"]
    B1 --> B2["sécurité & médias<br/>media-security · story-playback · pwa · message-delivery"]
    B2 --> B3["fonctionnel<br/>group-unread · profond · moderation · trust-safety-engines"]
    B3 --> B4["communauté<br/>community-pins · community-votes · comment-threads · group-shared-pins"]
    B4 --> B5["verify:ui (ui-lint + motion + ux-check)"]
    B5 --> B6["playwright verify:ui:browser"]
    B6 --> B7["eslint · next build"]

    D --> D1["postgres:18 en service"]
    D1 --> D2["db:migrate · test:db-migrate"]
    D2 --> D3["test:db-rls · stories-postgres · stories-audience"]

    PUSH --> W["db-backup.yml<br/>sauvegarde quotidienne chiffrée → R2"]
    PUSH --> L["license-compliance.yml"]

    style B5 fill:#FF7A45,color:#241007
    style D3 fill:#3DDC84,color:#08301A
    style G fill:#FF4D6D,color:#fff
```

**Trois workflows** : `ci.yml`, `db-backup.yml`, `license-compliance.yml`.

### XI.5 Conformité des licences

```bash
npm run verify:legal   # license:check --advisory + css:parity + sbom --check
npm run sbom           # SBOM CycloneDX + SPDX
```

| Fichier | Rôle |
|---|---|
| `docs/legal/LICENSE_POLICY.md` | politique |
| `docs/legal/DEPENDENCY_LICENSE_MATRIX.md` | matrice générée |
| `docs/legal/EXCEPTIONS.json` | exceptions motivées |
| `THIRD_PARTY_NOTICES.md` | mention aux tiers |
| `sbom.cdx.json` / `sbom.spdx.json` | inventaires |

---

## XII. Qualité

### XII.1 Les portes de contrôle

| Porte | Commande | Ce qu'elle protège |
|---|---|---|
| Typage | `npx tsc --noEmit` | les types stricts |
| Lint | `npm run lint` | la cohérence du code |
| **UI lint** | `npm run ui:lint` | couleurs en dur, champs sans label, boutons sans `type`, focus, texte < 12 px… |
| Motion | `npm run ui:motion` | les règles de mouvement |
| UX ratchet | `npm run ux:check` | **aucune régression** sur `docs/ui/ratchet.json` |
| Browser e2e | `npm run verify:ui:browser` | le rendu réel (Playwright) |
| Base | `npm run test:db-migrate`, `test:db-rls` | migrations + isolation RLS |
| Légal | `npm run verify:legal` | licences + SBOM |

> **Règle 7** : *ne jamais affaiblir, désactiver ni contourner un test, un lint, un seuil ou
> une porte de contrôle.* Si une règle semble fausse, **la signaler avec preuve**.

### XII.2 Échelle des tests

```mermaid
graph LR
    T["90 suites scripts/test-*.ts"] --> U["unitaires & règles métier"]
    T --> C["contrats d'API & de ports"]
    T --> S["sécurité (RLS, médias, crypto, XSS)"]
    T --> F["fonctionnel (fil, stories, messages, modération)"]
    E["13 specs Playwright"] --> L["layout 320→1440"]
    E --> B["parcours navigateur & mobile"]
    G["npm run test — enchaîne ~90 suites"] --> V["vert = condition de merge"]
```

| Famille | Exemples |
|---|---|
| Fondations | `foundation`, `utils`, `repo`, `navigation`, `execution` |
| Social | `social`, `feed-contract`, `feed-postgres`, `quotes`, `repost-feed`, `comment-threads` |
| Contenu | `stories-*`, `stickers-*`, `gifs`, `link-preview`, `text-links`, `video-embed` |
| Messagerie | `message-delivery`, `message-extras`, `group-unread`, `presence` |
| Sécurité | `db-rls`, `media-security`, `envelope-crypto`, `encrypted-fields`, `github-crypto`, `a11y-engine` |
| Confiance | `moderation`, `moderation-ensemble`, `trust-safety`, `trust-safety-engines`, `trust-safety-http` |
| Gamification | `gamification`, `xp`, `challenges`, `achievements`, `proofs`, `rating` |
| Socle | `db-migrate`, `api-feed`, `api-stories`, `api-stickers`, `pwa`, `push-notify` |

### XII.3 Métriques UX (ratchet)

`docs/ui/ratchet.json` — **aucune valeur ne doit augmenter** :

| Métrique | Plafond actuel |
|---|---|
| Boutons icône sans label | **0** |
| Champs sans association de label | **0** |
| Boutons sans `type` | **0** |
| Handlers de clic non sémantiques | **0** |
| Texte < 12 px | **0** |
| `aria-invalid` | **0** |
| Couleurs en dur | **1** |
| Valeurs arbitraires | **493** |
| `outline: none` | **79** |
| Focus visible | **15** |
| Boundaries d'erreur (globales) | **0** |
| Pages avec `metadata` | **4 / 36** |

### XII.4 Standard d'expérience

`docs/ui/experience-standard.md` — budgets mesurables, motifs interdits (couleurs en dur,
animation de layout, code exécuté automatiquement, lecture directe de la base dans le
navigateur) et portes de vérification.

---

## XIII. Avancement

### XIII.1 État global

```mermaid
quadrantChart
    title Avancement par domaine
    x-axis "À faire" --> "Terminé"
    y-axis "Faible priorité" --> "Critique"
    quadrant-1 "Maintenir"
    quadrant-2 "Priorité"
    quadrant-3 "Reporté"
    quadrant-4 "Livré"
    "Fondations & base": [0.92, 0.95]
    "Ports & adaptateurs": [0.88, 0.85]
    "Auth PostgreSQL": [0.90, 0.92]
    "Trust & Safety": [0.80, 0.88]
    "CI & portes": [0.85, 0.80]
    "Sauvegardes & failover": [0.82, 0.86]
    "Design system Flamme": [0.75, 0.70]
    "Coque & navigation": [0.80, 0.65]
    "Refonte page à page": [0.45, 0.60]
    "Responsive / PWA": [0.70, 0.55]
    "API v1 publique": [0.70, 0.50]
    "Mesures distantes": [0.35, 0.75]
    "Revue visuelle 1440": [0.50, 0.55]
```

### XIII.2 Vagues de la mission (ordre imposé)

| Vague | Périmètre | État |
|---|---|---|
| **0** | Sécurité immédiate + état de référence + portes de contrôle | ✅ |
| **1** | Accès à la base (TLS, rôles, capacités, environnement local) | ✅ (voir reste ouvert) |
| **2** | Migrations + tests RLS sur vrai PostgreSQL | ✅ (locales ; distantes à reconfirmer) |
| **3** | Indépendance vis-à-vis des services — **289 `.from()` → 0** | ✅ **terminé** |
| **4** | Interface et expérience | 🔄 en cours |
| **5+** | Perf, accessibilité, documentation | ⚠️ à planifier |

### XIII.3 Refonte visuelle — suivi des lots

| Lot | Périmètre | Statut |
|---|---|---|
| **0** | Design system + guide de port (Stitch « DevNet Flamme ») | ✅ **FAIT** |
| **1** | Coque + navigation (`FlammeShell`, `TabBar`, side, rail) | 🔄 **en cours** |
| **2** | Fil + carte publication + composeur inline + onglets | ⬜ à faire |
| **3** | Stories + live (rail flamme, badge EN DIRECT, salon live) | 🟡 partiel (anneau corrigé, **live livré**) |
| **4** | Explorer / découverte | ⬜ à faire |
| **5** | Profils | ⬜ à faire |
| **6** | Messagerie | ⬜ à faire |
| **7** | Notifications | ⬜ à faire |
| **8** | Paramètres | ⬜ à faire |
| **9** | Publications (création / édition / aperçu) | ⬜ à faire |
| **10** | Responsive / PWA + finition | 🔄 en cours (tests layout 6/6 verts) |

### XIII.4 Livré sur la maquette (extrait du journal des commits)

| Fait | Commit |
|---|---|
| Messagerie et statuts calés sur la maquette (onglets `.tabs`, visionneuse de statuts) | `9b3cf5a` |
| Carte de niveau épinglée qui se replie au défilement (323 → 110 px) | `4758b36` |
| Anneau de focus clavier flamme sur toute la coque | `6f1debb` |
| Barres épinglées du fil (carte de niveau, sections, écriture) | `eea048f` |
| **Salon en direct** : défi flash, partage d'écran, migration **110** `lives` | `eea048f`, `1482761` |
| Stickers flamme dans le composeur | `534bceb` |
| **Votes négatifs** à deux sens (migration **111**) | `22e693b` |
| Groupes en composition multi-panneaux + **mode sombre flamme** | `8a285b6`, `6fdceb8` |
| Lot 10 responsive : cibles tactiles 44 px | `7053f7b` |
| Settings / auth / communautés : grammaire de boutons de la maquette | `653d576`, `7fbfac7`, `0afc2b4` |

### XIII.5 Travail en cours (non commité)

| Fait | État |
|---|---|
| **Vue des statuts refaite** (`components/story/StoryViewer.tsx`, remplace `StoryViewerLive`) : lancer ou programmer un direct, réponse, sticker, vues | ✅ exécuté à deux comptes |
| **Directs hors publications** : salle `/live/[id]`, image, voix, écran, questions | ✅ exécuté à deux comptes |
| **Agenda** : tâches privées liées à un projet ou un dépôt, directs programmés, lancement depuis l'agenda | ✅ exécuté à deux comptes |
| **100 stickers** (`scripts/stickers/build.py`) et créateur ; les anciens sont retirés | ✅ |
| **Profil** : un seul en-tête et les mêmes cartes que le fil (`components/profile/`) | ✅ |
| **Logo** : un « D » plein taillé en flèche, `>` en creux, une couleur, sans cadre ; tracé unique `lib/brand-mark.json`, icônes régénérées | ✅ |
| **Migrations 112, 113 et 114** : à passer en production avant de déployer | ⚠️ non appliquées |
| **Changer un vote de sens** (▲ ⇄ ▼) : règle de modification ajoutée (**114**), et l'app tient aussi sans elle | ✅ exécuté sur une base jetable, avec et sans la migration |
| **Supprimer un compte sans perdre ses agendas ni bloquer** (migration **115**) | ✅ exécuté sur une base jetable, ⚠️ non appliquée en production |
| **Mouvement** : calme, par transformation sur place (`MorphIcon`, fondus), repère qui glisse (`SlideMark`) (`app/dn-motion.css`) | voir `docs/ui/motion.md` |
| **Messagerie** : bulles groupées, glisser pour répondre, appui long, fond du fil, squelettes | ✅ codé |
| **Salons, communautés, tags, notifications, signets, états vides** habillés aux couleurs de la maison | ✅ codé |
| **Rail droit unifié** — `FlammeRail` charge lui-même `tags` / `suggestions` / `lives` quand les props sont absentes | ✅ codé, `tsc --noEmit` propre |
| `/decouvrir` et `/profile` passent `progress` + `challenge` au rail | ✅ |
| **Faux positifs d'overflow écartés** (scroll horizontal intentionnel, hors-canvas `translateX`, `da-code-scroll`) | ✅ diagnostiqué |
| `.da-diff` : `overflow: hidden auto` → `auto` (lignes de diff coupées sur mobile) | ✅ corrigé |
| Audit d'overflow **15 routes × 1440/390 → `overflow: []` partout** | ✅ |
| Revue visuelle comparative app ↔ prototype (refs régénérées) | 🔄 en cours |
| `40` fichiers modifiés non commités + `.shots/`, `lib/github/demo.ts`, scripts de probe | ⚠️ à structurer en commits |

### XIII.6 Écarts identifiés lors de la revue (à corriger)

| Écran | Écart | Lot |
|---|---|---|
| Fil | composeur inline absent de la référence ; 4 onglets au lieu de 3 ; carte live sans stack d'auditeurs ; en-tête post « flair seul » vs « communauté + flair » | 2 |
| Messagerie | onglets « Discussions / Non lus / Favoris » vs « Discussions / Appels » ; pas de pastilles de présence ; previews non enrichies (voix, sticker, appel manqué) ; en-tête `@handle` au lieu de « en ligne » ; composeur à 5 zones vs 4 ; pas de ✓✓ de lecture | 4 |
| Explorer | cartes `.show` correctes (pilule `CODE` + likes réels, **pas d'`EN DIRECT` inventé**) — conforme | 4 |
| Profil | `h1` « Profil » au lieu du handle ; icône réglages absente ; « Modifier le profil » orange au lieu de neutre ; « Profil public » au lieu de « Partager » ; carte live sans nom de communauté ni compte d'auditeurs ; « Défi du jour » sans difficulté ni nombre de réponses | 5 |

> **Règle respectée** : aucune donnée démo du prototype n'est copiée ; **aucun compteur
> inventé** — une carte ne s'affiche que si ses données existent. La carte « À suivre » reste
> absente tant que `fetchFollowSuggestions` renvoie `[]`.

### XIII.7 Restes ouverts (bloquants ou à décider)

| # | Sujet | Type |
|---|---|---|
| 1 | **Relevé de la base distante** : schéma, politiques, migrations réellement appliquées | 🔍 mesure |
| 2 | Rattraper les écritures Neon postérieures au 22/12 ; choisir une base de secours | ⚠️ décision |
| 3 | Revérifier TLS `verify-full` **après redéploiement** (variables prises effet au prochain déploiement) | ⚠️ mesure |
| 4 | Clé de chiffrement des sauvegardes **à déplacer hors machine** + tâche à planifier | ⚠️ sécurité |
| 5 | Périmètre des **appels** (§10.6) — existe dans le dépôt, hors promesse publique | ⚠️ décision |
| 6 | Lot 2 → 10 de la refonte (tableau XIII.3) | 🔄 chantier |
| 7 | Revue visuelle comparative 1440 + 390, clair + sombre | 🔄 chantier |
| 8 | Boundary d'erreur globale à `1` (ratchet : `globalErrorBoundaries = 0`) | 🔍 dette |
| 9 | `metadata` sur 4 pages sur 36 | 🔍 dette |
| 10 | 40 fichiers non commités à séparer en commits cohérents | 🔄 hygiène |

---

## XIV. Règles non négociables

### XIV.1 Décisions déjà prises — ne pas les remettre en question

1. **Supabase est abandonné** → PostgreSQL direct + API propre. **(✅ terminé : 0 appel `.from()`)**
2. **Architecture** : monolithe modulaire, ports et adaptateurs, domaine par domaine.
3. **Temps réel** : **polling avec curseur** (aucun processus permanent sur Vercel).
4. **Extensibilité** : plugins **compilés** (niveau 2) + intégrations externes isolées (niveau 3) ; **jamais de code serveur tiers exécuté dans l'application**.
5. **DevNet complète GitHub** : il ne l'imite pas et ne le remplace pas.
6. **E2EE, appels, monétisation** sont **hors périmètre** et ne doivent **jamais** être annoncés.
7. **Les formules du cœur** ne changent pas sans test et décision du propriétaire.
8. **Stockage des médias** : derrière un `StoragePort`, envois signés, secret côté serveur, aucune vidéo, quotas surveillés.

### XIV.2 Budget

**Budget nul.** Tout tourne sur des offres gratuites. **Aucune dépendance payante sans
accord écrit.** **Ne jamais redimensionner** une base (facturé, irréversible).

### XIV.3 Style de travail

| Règle | Détail |
|---|---|
| **Pas de big bang** | une tranche verticale, testée, avec retour arrière, puis la suivante |
| **Une seule question à la fois** | quand une décision est nécessaire |
| **Français** | réponse directe et honnête sur les contraintes réelles |
| **Étiqueter** | ✅ exécuté et vérifié / 🔍 relu / ⚠️ non vérifié |
| **Signaler** | tout chiffre qui ne correspond plus au dépôt |

---

## XV. Gouvernance et process

### XV.1 Décision

```mermaid
flowchart TD
    Q["Question ouverte"] --> D{"Décision déjà<br/>prise dans §XIV.1 ?"}
    D -->|oui| A["Appliquer — ne pas rediscuter"]
    D -->|non| M{"Un chiffre ou une preuve<br/>manque-t-il ?"}
    M -->|oui| R["Mesurer d'abord (✅)"]
    M -->|non| P["Proposer — UNE question"]
    P --> C["Décision du propriétaire"]
    C --> I["Implémenter par tranche"]
    I --> V["Vérifier : tests + lint + build + captures"]
    V --> K["Consigner dans la doc"]

    style A fill:#EFEDE9
    style C fill:#FF7A45,color:#241007
    style V fill:#3DDC84,color:#08301A
```

### XV.2 Définition de « terminé » pour un lot

- [ ] `npx tsc --noEmit` vert
- [ ] `npm run lint` vert
- [ ] `npm run verify:ui` vert (aucune régression de ratchet)
- [ ] `npm run test` vert (les suites concernées, au minimum)
- [ ] Captures **avant / après** sur 320 · 375 · 390 · 768 · 1024 · 1440, clair **et** sombre
- [ ] États vérifiés : chargement, vide, erreur, succès, désactivé, sélectionné, non lu, actif
- [ ] Aucune donnée inventée, aucun compteur faux
- [ ] Documentation mise à jour si le comportement a changé

### XV.3 Sources de vérité

| Sujet | Document |
|---|---|
| **Ce document** | vision, architecture, chiffres, avancement |
| Identité produit | `docs/IDENTITE.md` |
| Mission / ordre de mission | `docs/MISSION.md` |
| Fiche produit | `PRODUCT.md` |
| Architecture détaillée | `docs/ARCHITECTURE.md` |
| Sécurité | `docs/engineering/DEVNET_SECURITY_MODEL.md` |
| Trust & Safety | `docs/engineering/TRUST-SAFETY-STATUS.md` |
| Standard d'expérience | `docs/ui/experience-standard.md` |
| Design system | `docs/ui-redesign/DESIGN.md` |
| Plan de refonte | `docs/ui-redesign/03-redesign-plan.md` |
| Inventaire des routes | `docs/ui-redesign/01-route-inventory.md` |
| Opérations base | `docs/ops/*.md` |
| ADR | `docs/adr/*.md` |

---

## XVI. Annexes

### A. Index des 41 pages

| Groupe | Routes |
|---|---|
| **Immersion** | `/login` · `/register` · `/mot-de-passe-oublie` · `/reinitialiser-mot-de-passe` · `/auth/confirmer` · `/setup` · `/connect` · `/desktop-auth` |
| **Cœur social** | `/feed` · `/post/[id]` · `/search` · `/notifications` · `/messages` · `/signets` · `/profile` · `/u/[pseudo]` · `/u/[pseudo]/followers` |
| **Contenu** | `/decouvrir` · `/communities` · `/communities/[slug]` · `/groups` · `/groups/[id]` · `/projects` · `/projects/[id]` · `/github` · `/github/[owner]/[repo]` · `/ide/[project]` · `/preview-code` · `/stickers` |
| **Réglages** | `/settings` · `/settings/developpeur` · `/settings/protection` · `/settings/retours` |
| **Administration** | `/admin` · `/admin/[section]` · `/moderation` |
| **Informations** | `/a-propos` · `/aide` · `/cgu` · `/confidentialite` |

### B. Les 107 routes API (par famille)

| Famille | Effectif | Exemples |
|---|---|---|
| `admin/*` | **30** | accounts, analytics, appeals, audit, cases, compliance, moderation, radar, sanctions, security, system, team, telemetry |
| `auth/*` | **9** | session, sign-in, sign-up, sign-out, password, oauth start/callback, desktop ticket/redeem |
| `github/*` | **14** | authorize, callback, branches, commits, file, identity, import, repo, repos, session, sync, token, tree |
| `v1/*` | **11** | API publique lue par KICHUB HQ (`connect`, `system`, `telemetry`, accounts, roles…) |
| `media*` | **4** | media, multipart, `[path]` |
| `stories*` | **4** | stories, media, `[id]/media`, `[id]/viewers` |
| `calls/*` | **5** | calls, `[id]`, participants, signals, turn — *voir §10.6* |
| `admin`/autres | **34** | feed, polls, stickers, push, telemetry, cron, mcp, rest `[...path]`, health, ready… |

### C. Commandes rapides

```bash
# démarrage
npm install && cp .env.local.example .env.local && npm run dev

# vérification complète
npx tsc --noEmit && npm run lint && npm run verify:ui && npm run test

# base
npm run db:migrate              # simulation (défaut)
npm run db:migrate:remote       # distante — CONFIRMATION REQUISE
npm run db:backup / db:restore
npm run db:schema-contract && npm run db:tls-audit

# qualité
npm run verify:ui               # ui-lint + motion + ux-check
npm run verify:ui:browser       # playwright
npm run verify:legal            # licences + SBOM

# déploiement
npm run build                   # Vercel
npm run deploy:vinext           # Cloudflare Workers
```

### D. Glossaire

| Terme | Sens |
|---|---|
| **Flamme** | direction artistique et thème par défaut de DevNet |
| **Coque** | `AppShell → DaShell → FlammeShell`, structure commune à toutes les pages |
| **Port** | contrat d'interface d'un domaine (`modules/<d>/ports`), sans type SDK |
| **Adaptateur** | implémentation concrète d'un port (mémoire, REST, HTTP) |
| **Ratchet** | seuil de métrique UX qui **ne doit jamais régresser** |
| **Tranche verticale** | fonctionnalité complète de bout en bout, testée, réversible |
| **Place publique / atelier** | DevNet = place publique ; GitHub = atelier |
| **Post polymorphe** | une seule forme de publication, plusieurs matières |
| **`.dn`** | préfixe CSS des règles portées depuis la maquette |

### E. Historique documentaire

| Document | Rôle |
|---|---|
| `README.md` | démarrage, stack, deux cibles de déploiement |
| `PRODUCT.md` | fiche produit normalisée |
| `ROADMAP.md` | trajectoire |
| `devnet_status.md` | statut daté |
| `docs/maintenance/DEVNET-DOCS-*.md` | inventaire et changelog de la documentation |
| `docs/engineering/DEVNET-EXECUTION-LEDGER.md` | journal d'exécution |

---

*Fin du document. Toute affirmation qui s'y trouve sans étiquette ✅ / 🔍 / ⚠️ est une
erreur rédactionnelle : la signaler plutôt que de la reproduire.*
