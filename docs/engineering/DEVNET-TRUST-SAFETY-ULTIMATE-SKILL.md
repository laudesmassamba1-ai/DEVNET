# DEVNET TRUST & SAFETY — ULTIMATE ENGINEERING SKILL

**Version :** 1.0  
**Projet :** DEVNET — réseau social et plateforme de collaboration pour développeurs  
**Dépôt :** https://github.com/laudesmassamba1-ai/DEVNET.git  
**Mission :** concevoir, intégrer, sécuriser, tester et documenter un système complet de confiance et de sécurité (Trust & Safety), comprenant modération humaine et automatisée, IA multimodale, protection des comptes, anti-abus, outils communautaires et gouvernance des décisions.

---

# 0. DIRECTIVE ABSOLUE

Tu es un agent d'ingénierie autonome travaillant directement dans un dépôt existant. Tu dois examiner le code réel avant toute modification, puis implémenter les fonctionnalités manquantes sans casser les fonctionnalités déjà opérationnelles.

**Tu ne dois pas te limiter à rédiger un plan, créer des composants visuels ou ajouter des boutons factices. Tu dois livrer un système fonctionnel relié au backend, à la base de données, aux fournisseurs de détection et aux outils de modération.**

Une fonctionnalité n'est terminée que si :

1. Son besoin, son comportement et ses limites sont documentés.
2. Son modèle de données et ses permissions sont définis.
3. Son API ou son service métier fonctionne réellement.
4. Son interface est utilisable et accessible lorsque nécessaire.
5. Les tests pertinents passent.
6. Les erreurs, délais, indisponibilités et reprises sont gérés.
7. Les événements de sécurité sont journalisés sans exposer inutilement des données sensibles.
8. Un opérateur peut comprendre et traiter le résultat.

Ne déclare jamais « IA de modération intégrée » parce qu'un appel à un LLM a été ajouté. Il faut prouver le parcours de bout en bout : soumission → analyse → décision → action → notification éventuelle → recours → audit.

**Ne promets jamais une modération parfaite, une détection à 100 %, ou une surveillance exhaustive.** Les systèmes automatiques se trompent. La conception doit réduire les risques, mesurer les erreurs et fournir une intervention humaine proportionnée.

---

# 1. CONTEXTE ET PRINCIPES DE DEVNET

DEVNET est un réseau social orienté développeurs. Il peut héberger notamment :

- profils, biographies, avatars et liens ;
- publications, commentaires, réponses, réactions, mentions et hashtags ;
- code source, snippets, fichiers et liens vers des dépôts ;
- stories, photos, GIF, vidéos et médias ;
- conversations privées, groupes et canaux ;
- demandes de contact, abonnements et communautés ;
- notifications et interactions en temps réel.

Le risque n'est donc pas seulement celui d'un réseau social généraliste. DEVNET doit aussi prévenir :

- le partage accidentel de clés API, mots de passe, tokens et secrets ;
- les dépôts ou pièces jointes malveillants ;
- les faux tutoriels, arnaques au recrutement et offres frauduleuses ;
- le phishing ciblant les développeurs ;
- les malwares et liens de téléchargement dangereux ;
- les faux comptes qui diffusent du spam ;
- le harcèlement technique, le doxxing et les attaques coordonnées.

Respecte l'identité et l'architecture actuelles du projet. N'invente pas une nouvelle architecture avant d'avoir étudié les modules, ports, adaptateurs, repositories, API, migrations, authentification, RLS, PWA et système de stockage déjà présents.

## Principes non négociables

1. **Sécurité dès la conception.** Aucune décision de sécurité ne doit dépendre uniquement du frontend.
2. **Proportionnalité.** Une règle ou un score doit déclencher une mesure proportionnée au risque.
3. **Contexte.** Un échange pédagogique sur la cybersécurité n'est pas automatiquement une menace.
4. **Supervision humaine.** Les décisions graves, ambiguës ou irréversibles doivent pouvoir être examinées par une personne habilitée.
5. **Droit au recours.** Un utilisateur doit pouvoir comprendre et contester une sanction, sous réserve des exceptions légales nécessaires.
6. **Confidentialité.** Ne pas analyser indistinctement les conversations privées au-delà de ce qui est transparent, nécessaire, proportionné et juridiquement justifié.
7. **Traçabilité.** Chaque décision de modération doit être explicable et auditable.
8. **Résilience.** Une panne du fournisseur IA ne doit ni rendre les contrôles inopérants en silence, ni supprimer des données, ni bloquer toute l'application sans stratégie.
9. **Anti-biais.** Évaluer les performances sur plusieurs langues, accents, dialectes et formes de code-switching, particulièrement français, anglais et usages africains francophones/anglophones pertinents pour DEVNET.
10. **Pas de surveillance secrète.** Expliquer dans les règles de la plateforme les catégories de données analysées, les finalités, les prestataires et les limites.

---

# 2. PHASE 0 — AUDIT OBLIGATOIRE AVANT LE CODE

Avant toute implémentation :

1. Vérifier la branche, le commit courant, le statut Git et les changements non commités. Ne jamais écraser les travaux existants.
2. Lire `README.md`, `LICENSE`, `package.json`, le lockfile, les variables d'environnement exemples, les conventions du projet et les trois skills DEVNET déjà installées lorsqu'elles sont présentes.
3. Inventorier toutes les routes API, actions serveur, composants, modules métier, repositories, tables et migrations liés aux comptes, contenus, médias, messages, groupes, signalements, notifications et rôles.
4. Rechercher les mots-clés et équivalents : `report`, `moderation`, `flag`, `abuse`, `block`, `mute`, `restrict`, `ban`, `suspend`, `appeal`, `admin`, `role`, `permission`, `spam`, `safety`, `content`, `media`, `story`, `message`, `secret`, `webhook`, `rateLimit`.
5. Identifier ce qui existe réellement, ce qui est partiel, ce qui est seulement une maquette, ce qui est mort/non utilisé et ce qui manque.
6. Examiner la sécurité PostgreSQL, RLS, les rôles privilégiés, les sessions, les caches PWA, les uploads et les URLs médias avant de connecter de nouveaux services IA.
7. Examiner les dépendances et leurs licences. N'introduire que des composants compatibles avec la licence du projet et les obligations de distribution. Toute licence incertaine doit être signalée et soumise à validation, pas dissimulée.
8. Établir une matrice existant/manquant/à risque avec chemins exacts et preuves.

Créer `docs/trust-safety/AS-IS-AUDIT.md` contenant :

- la date et le commit audités ;
- les composants existants réutilisables ;
- les fonctionnalités manquantes ;
- les défauts de sécurité observés ;
- les dépendances et services externes ;
- les risques non vérifiables sans environnement de production ;
- les migrations et API à étendre ;
- les conflits avec les systèmes actuels.

**Interdiction :** ne pas créer une deuxième table de signalements, un deuxième système de rôles, un deuxième système de notifications ou un deuxième service de blocage si un équivalent existe déjà. Étendre proprement les systèmes existants.

---

# 3. ARCHITECTURE CIBLE — TRUST & SAFETY ENGINE

Construire un domaine métier unique, modulaire et indépendant des fournisseurs IA.

Architecture logique recommandée :

```text
Contenu / action utilisateur
          |
          v
Validation et contrôles déterministes
          |
          v
Événement de modération (outbox fiable)
          |
          v
Orchestrateur Trust & Safety
    |       |        |       |        |
    v       v        v       v        v
  Texte   Image    Vidéo  Comportement  Code
    |       |        |       |        |
    +-------+--------+-------+--------+
                    |
                    v
          Normalisation des résultats
                    |
                    v
              Policy Engine
                    |
          +---------+---------+
          |         |         |
          v         v         v
       Autoriser  Examiner  Restreindre
          |         |         |
          v         v         v
       Publication File de revue Quarantaine
                    |
                    v
             Modération humaine
                    |
          +---------+----------+
          |         |          |
          v         v          v
       Confirmer  Annuler   Escalader
          |         |          |
          +---------+----------+
                    |
                    v
        Notification + appel/recours
                    |
                    v
            Journal d'audit
```

Le traitement doit être déclenché par des événements métier fiables. Utiliser un pattern outbox/queue ou le mécanisme de tâches déjà disponible dans DEVNET. Ne pas faire dépendre la fiabilité de `setTimeout`, d'une tâche lancée dans un processus serverless éphémère, ou d'un événement frontend.

## Modules à créer ou à adapter

Les chemins ci-dessous sont des propositions. Adapter les noms à l'architecture réelle après l'audit :

```text
modules/trust-safety/
  domain/
    moderation-case.ts
    moderation-decision.ts
    moderation-policy.ts
    moderation-report.ts
    moderation-action.ts
    user-restriction.ts
    appeal.ts
    moderation-event.ts
  application/
    submit-content-for-review.ts
    evaluate-content.ts
    apply-policy.ts
    create-report.ts
    assign-case.ts
    resolve-case.ts
    apply-user-action.ts
    submit-appeal.ts
    evaluate-behavior.ts
  infrastructure/
    providers/
      text-moderation-provider.ts
      image-moderation-provider.ts
      video-moderation-provider.ts
      behavior-provider.ts
      code-security-provider.ts
    repositories/
    queue/
    audit/
  presentation/
    api/
    admin/
    user-safety/
```

Ces noms ne sont pas une obligation d'emplacement. Le but est de maintenir une séparation nette entre domaine, cas d'usage, infrastructure et interface.

## Contrats fournisseur

Créer des interfaces typées et indépendantes des fournisseurs. Exemple indicatif :

```ts
export type ModerationCategory =
  | "harassment"
  | "hate"
  | "threats"
  | "sexual_content"
  | "graphic_violence"
  | "self_harm"
  | "exploitation_of_minors"
  | "spam"
  | "scam"
  | "phishing"
  | "doxxing"
  | "malware"
  | "credential_exposure"
  | "dangerous_links"
  | "other";

export interface ModerationFinding {
  category: ModerationCategory;
  score: number; // 0..1, calibration documentée
  severity: "low" | "medium" | "high" | "critical";
  explanationCode: string;
  evidenceReferences: string[]; // références contrôlées, pas de secret brut
}

export interface ModerationProviderResult {
  provider: string;
  providerVersion: string;
  findings: ModerationFinding[];
  requestId?: string;
  latencyMs: number;
  completedAt: string;
}
```

L'interface est indicative : la faire correspondre au langage, aux conventions et aux schémas de validation du dépôt. Les scores de différents fournisseurs ne sont pas comparables sans calibration. Ne pas traiter `0.8` comme une probabilité réelle si le fournisseur ne le garantit pas.

Chaque fournisseur doit avoir : timeout, retries bornés, circuit breaker, idempotence, validation de réponse, métriques, journalisation minimisée et comportement de secours.

---

# 4. LES CINQ MOTEURS DE DÉTECTION

Il ne faut pas créer cinq agents conversationnels autonomes qui prennent chacun des sanctions. Créer cinq moteurs spécialisés qui renvoient des constats structurés à un seul Policy Engine. Les fournisseurs peuvent être remplacés ou combinés sans modifier les règles métier.

## 4.1 TEXT GUARDIAN — modération des textes

### Surfaces couvertes

- publications et descriptions ;
- commentaires, réponses et citations ;
- noms d'utilisateur, biographies et champs de profil ;
- noms et descriptions des groupes/canaux ;
- titres, légendes, hashtags et liens textuels ;
- textes des stories et stickers textuels ;
- messages privés seulement selon la politique de confidentialité documentée, avec priorité aux signalements, au filtrage anti-spam et aux contrôles strictement nécessaires.

### Catégories à détecter

- insultes ciblées et harcèlement ;
- menaces crédibles et incitation à la violence ;
- discours haineux et déshumanisation ;
- discrimination et attaques ciblées ;
- harcèlement sexuel et sollicitations non consenties ;
- divulgation de données personnelles/doxxing ;
- spam et répétition automatisée ;
- arnaques financières et fausses offres d'emploi ;
- phishing, usurpation et ingénierie sociale ;
- encouragement à l'automutilation ou au suicide ;
- contenu sexuel interdit par la politique ;
- contournement des filtres par caractères Unicode, espaces, translittération, images ou code.

### Exigences d'analyse

1. Conserver le texte original et créer une version normalisée dédiée à l'analyse.
2. Normaliser Unicode, espaces invisibles, caractères confusables et répétitions sans détruire le contexte d'origine.
3. Détecter la langue et prévoir les textes multilingues et code-switchés.
4. Traiter le sarcasme, les citations, le contre-discours, l'éducation et les discussions de sécurité comme des contextes nécessitant une prudence renforcée.
5. Faire une détection déterministe préalable (liens de phishing connus, motifs de secrets, répétition, listes de blocage) avant ou à côté de l'IA.
6. Ne pas bannir un compte pour un seul score automatique ambigu.
7. Transmettre les cas incertains à une revue humaine.

### Résultat attendu

Un résultat structuré par catégorie, gravité, confiance calibrée, version du modèle, explication normalisée et référence de preuve. Éviter de stocker des chaînes contenant des données personnelles dans les logs.

## 4.2 VISION GUARDIAN — modération des images

### Surfaces couvertes

Avatars, bannières, images de publication, images de commentaires, GIF, couvertures de vidéo, médias de stories et images de groupes.

### Détections

- nudité et contenu sexuel non autorisé ;
- violence graphique ;
- symboles haineux et propagande interdite par la politique ;
- automutilation visible ;
- harcèlement ciblé sous forme d'image ;
- données personnelles exposées dans une capture d'écran ;
- captures de secrets techniques (tokens, clés, mots de passe) ;
- OCR du texte incrusté pour compléter Text Guardian ;
- spam visuel et contenus dupliqués.

### Traitement

1. Valider type réel, taille, dimensions et signature du fichier.
2. Décoder et réencoder dans un environnement borné ; ne jamais faire confiance au MIME fourni par le navigateur.
3. Générer une miniature sécurisée.
4. Exécuter OCR et classification visuelle lorsque cela est pertinent.
5. Détecter les secrets et données personnelles visibles dans les captures d'écran.
6. Enregistrer les références du média et les constats, pas une copie supplémentaire inutile.
7. Ne pas rendre publiquement disponible un média à haut risque avant le résultat requis par la politique.

Pour les contenus illégaux mettant en danger des mineurs, appliquer une procédure dédiée conforme au droit applicable et aux obligations de signalement. Ne jamais télécharger, copier, afficher, envoyer à un service non autorisé ou conserver manuellement de tels contenus pour les tests. Utiliser uniquement des empreintes et jeux de tests autorisés, sous contrôle juridique et sécurité.

## 4.3 VIDEO GUARDIAN — modération des vidéos et GIF

### Pipeline

- validation et décodage du fichier ;
- extraction d'images clés à intervalles bornés ;
- détection de scènes et de changements significatifs ;
- analyse des images par Vision Guardian ;
- OCR des incrustations ;
- transcription audio par ASR lorsque l'audio est présent et que la politique l'autorise ;
- analyse du texte transcrit par Text Guardian ;
- détection de musique/audio soumis à des règles de droits, seulement si un mécanisme légal et contractuel est prévu ;
- agrégation des constats par sévérité, couverture temporelle et confiance.

### Exigences

- Ne jamais prétendre avoir analysé une vidéo entière si seules quelques images ont été échantillonnées.
- Enregistrer les intervalles et taux d'échantillonnage.
- Limiter CPU, mémoire, durée, taille et nombre de jobs concurrents.
- Utiliser une file de traitement durable.
- Gérer les jobs abandonnés, expirés et relancés.
- Ne publier un média en attente que lorsque la politique et le niveau de risque l'autorisent.
- Pour un contenu déjà publié, masquer temporairement seulement selon les règles explicites de risque, puis demander une revue si la décision est incertaine.

## 4.4 BEHAVIOR GUARDIAN — anti-spam, anti-fraude et abus coordonnés

Analyser des signaux de comportement minimisés :

- fréquence des publications et commentaires ;
- répétition de messages et de liens ;
- création de comptes et actions anormalement rapides ;
- envois massifs de demandes et mentions ;
- signalements crédibles et récurrence de violations confirmées ;
- liens et domaines suspects ;
- comportements automatisés et abus de rate limits ;
- tentatives d'usurpation ou d'arnaque ;
- patterns de harcèlement coordonné.

Ne pas prendre une adresse IP, un pays, un appareil ou un signal isolé comme preuve suffisante d'abus. Éviter le fingerprinting invasif. Utiliser des limites de débit, protections anti-bot et règles transparentes avant de déployer un profilage plus complexe.

### Mesures graduées

- ralentissement temporaire ;
- CAPTCHA ou vérification supplémentaire proportionnée ;
- limite d'envoi ;
- blocage temporaire d'une action ;
- revue humaine ;
- suspension lorsque plusieurs éléments fiables le justifient.

Un système de réputation ne doit jamais créer une sanction opaque ou irréversible à partir d'un score secret unique.

## 4.5 CODE GUARDIAN — protection spécifique aux développeurs

### Détection de secrets

- clés API et tokens connus ;
- clés privées et certificats ;
- mots de passe, chaînes de connexion et credentials ;
- secrets cloud ;
- tokens de dépôts et services ;
- secrets présents dans snippets, logs, captures, fichiers et extraits de configuration.

Utiliser des détecteurs déterministes, motifs connus, entropie avec prudence et analyse contextuelle. Masquer les secrets avant tout envoi à un fournisseur IA externe. Ne jamais placer un secret découvert dans une explication, une notification, un log ou une interface d'administration non autorisée.

### Détection de liens et fichiers dangereux

- domaines de phishing ;
- raccourcisseurs et redirections suspectes ;
- téléchargements exécutables inattendus ;
- pièces jointes malformées ;
- archives avec chemins dangereux ou décompression excessive ;
- malwares et fichiers suspects ;
- dépendances connues vulnérables ou compromises, via bases et scanners autorisés.

### Analyse du code

- signaler les patterns de malware, vol d'identifiants et persistance malveillante ;
- identifier des commandes destructrices ou dangereuses lorsqu'elles sont présentées sans contexte ;
- distinguer la recherche défensive, les exercices pédagogiques, les CTF et les usages malveillants ;
- ne jamais exécuter du code soumis dans le processus principal ou sur l'infrastructure de production ;
- si une analyse dynamique est nécessaire, utiliser un sandbox isolé, jetable, sans secrets, sans accès réseau par défaut et avec limites strictes.

### UX spécifique

Lorsqu'un utilisateur publie accidentellement une clé, lui indiquer de la révoquer et de la régénérer auprès du fournisseur concerné. Masquer la valeur immédiatement dans les vues publiques lorsque le risque est confirmé. Ne jamais se contenter de supprimer la chaîne : un secret exposé doit être considéré comme compromis.

---

# 5. POLICY ENGINE — DÉCISION UNIQUE ET CONFIGURABLE

Les moteurs de détection ne doivent pas appliquer directement les sanctions. Tous les résultats passent par un Policy Engine versionné.

## États de contenu recommandés

Adapter aux tables existantes ; ne pas créer de doublon :

- `draft` : brouillon privé ;
- `pending_moderation` : analyse nécessaire avant publication ;
- `published` : visible selon l'audience ;
- `limited` : visibilité ou interaction restreinte ;
- `quarantined` : retiré temporairement de l'accès public en attente de revue ;
- `removed` : retiré à la suite d'une décision ;
- `rejected` : publication refusée avant mise en ligne ;
- `appealed` : décision contestée ;
- `restored` : contenu rétabli.

Définir des transitions autorisées, idempotentes et validées côté serveur.

## Décisions par gravité

Les seuils ci-dessous sont des points de départ à calibrer sur des jeux de test représentatifs, pas des seuils universels :

- **Faible risque :** autoriser, éventuellement enregistrer un signal interne minimisé.
- **Risque moyen ou incertain :** demander une modification à l'auteur, réduire la distribution si la règle le prévoit, ou placer en revue.
- **Risque élevé :** masquer temporairement ou mettre en quarantaine si la politique l'autorise, avec revue humaine rapide.
- **Risque critique :** appliquer une mesure conservatoire limitée et escalader immédiatement vers un modérateur senior ou un responsable spécialisé.

Les menaces crédibles, l'exploitation de mineurs, les contenus illégaux et les divulgations critiques exigent des procédures spécialisées. Ne pas utiliser une simple moyenne de scores qui pourrait diluer une catégorie critique dans plusieurs scores faibles.

## Décisions automatiques interdites par défaut

Ne pas déclencher automatiquement, sur la seule base d'un score LLM ambigu :

- bannissement définitif ;
- suppression définitive du compte ;
- publication d'une accusation publique ;
- partage d'informations personnelles ;
- transmission de données à un tiers non autorisé ;
- suppression irréversible de preuves nécessaires à un appel.

Les règles déterministes de sécurité (par exemple secret privé clairement détecté dans un dépôt public) peuvent déclencher une protection immédiate et réversible, suivie d'une notification et d'un recours.

## Éviter les boucles et incohérences

- Une action de modération ne doit pas déclencher indéfiniment une nouvelle analyse.
- Utiliser une clé d'idempotence par contenu, version, moteur et politique.
- Recalculer lors d'une modification substantielle du contenu.
- Invalider les anciennes décisions lorsque le contenu change.
- Ne jamais réutiliser aveuglément une décision pour un contenu différent.
- Versionner les politiques et conserver la version utilisée lors de chaque décision.

---

# 6. WORKFLOW DE PUBLICATION ET DE MODÉRATION

## Avant publication

Pour chaque type de contenu, définir une politique de synchronisation :

- Texte ordinaire : contrôles rapides synchrones, analyse complémentaire asynchrone selon risque.
- Images et GIF : validation technique et classification avant accès public, selon capacité et gravité.
- Vidéos : upload privé temporaire, analyse en file, publication lorsque les contrôles requis sont terminés ou politique de publication limitée explicitement définie.
- Code et fichiers : scan de secrets, type réel, antivirus/scanner autorisé et analyse des liens.
- Messages privés : respecter la politique de confidentialité ; filtrage anti-spam et signalements plutôt qu'analyse générale opaque du contenu privé.

Toujours montrer à l'utilisateur un état réel : « en cours d'analyse », « publié », « à modifier », « en revue » ou « publication impossible ». Ne jamais annoncer une publication réussie avant la confirmation durable du backend.

## Après publication

- Réanalyser lorsqu'un contenu est modifié.
- Traiter les nouveaux signalements.
- Contrôler les liens externes si leur réputation évolue.
- Détecter les comportements coordonnés.
- Conserver la version du contenu examinée, sous forme de preuve minimisée et avec durée de conservation définie.
- Notifier l'auteur de toute restriction qui le concerne, sauf exception légalement justifiée.

---

# 7. REPORTS CENTER — SYSTÈME COMPLET DE SIGNALEMENT

Étendre le système de signalement existant. Il doit couvrir au minimum :

- compte/profil ;
- publication ;
- commentaire/réponse ;
- story ;
- média ;
- message ou conversation selon les règles de confidentialité ;
- groupe/canal ;
- lien ;
- snippet ou fichier de code.

## Motifs de signalement

Organiser les motifs sans multiplier des catégories incompréhensibles :

- harcèlement/intimidation ;
- haine/discrimination ;
- menace/violence ;
- contenu sexuel non consenti ou interdit ;
- exploitation ou mise en danger d'un mineur ;
- automutilation/suicide ;
- spam/faux engagement ;
- arnaque/phishing/usurpation ;
- doxxing/données personnelles ;
- malware/secret exposé ;
- propriété intellectuelle ;
- désinformation ou contenu trompeur selon politique applicable ;
- autre.

Éviter de promettre qu'un signalement est anonyme si le système enregistre des éléments qui peuvent identifier son auteur. Expliquer ce qui est transmis et à qui.

## Cycle de traitement

`submitted → triage → assigned → investigating → actioned / no_violation → closed`

Prévoir :

- déduplication des signalements identiques ;
- priorité en fonction de la gravité et de l'urgence ;
- assignation à un modérateur ;
- notes internes distinctes des messages à l'utilisateur ;
- pièces justificatives ou références de contenu ;
- historique des décisions ;
- délais/SLA par gravité ;
- escalade ;
- réponse au signalant dans les limites de confidentialité ;
- réouverture en cas de nouvel élément.

Le nombre de signalements ne doit pas constituer à lui seul une preuve. Un groupe de comptes coordonnés peut abuser du mécanisme.

---

# 8. TRUST & SAFETY ADMIN CENTER

Créer un espace administratif séparé du produit utilisateur, protégé côté serveur et non accessible par simple masquage d'un bouton.

## Modules requis

1. **Overview** : volumes, tendances, file urgente, pannes de fournisseurs et indicateurs.
2. **AI Monitoring** : analyses, catégories, scores calibrés, raisons, modèle et version, erreurs et latence.
3. **Reports Queue** : signalements triés par priorité, âge et statut.
4. **Case Review** : contexte nécessaire, historique, preuves minimisées, décision et notes.
5. **Media Review** : images, GIF, vidéos, OCR/ASR et état d'analyse.
6. **Account Safety** : avertissements, restrictions, suspensions et historique.
7. **Appeals Center** : contestations, réexamen indépendant et résultats.
8. **Policy Manager** : politiques, versions, seuils, langues, catégories et règles.
9. **Moderator Management** : rôles, permissions, disponibilité et séparation des tâches.
10. **Audit Log** : journal append-only des consultations sensibles et actions de modération.
11. **Provider Health** : disponibilité, coût, quotas, délais, erreurs et circuit breakers.
12. **Safety Analytics** : faux positifs, faux négatifs estimés, taux d'appel, décisions annulées, délai de résolution.

## Sécurité du centre d'administration

- RBAC strict côté serveur et RLS si adapté à l'architecture.
- MFA obligatoire pour les rôles sensibles.
- Permissions minimales et séparées.
- Les modérateurs ne sont pas automatiquement administrateurs.
- Double validation pour les actions les plus graves lorsque pertinent.
- Réauthentification pour les opérations sensibles.
- Journaliser consultations et actions, sans copier le contenu dangereux dans les logs.
- Protéger les exports et empêcher l'accès à des cas non assignés si la politique l'exige.
- Ne jamais exposer une clé fournisseur dans le navigateur.
- Prévoir une procédure d'urgence (« break glass ») limitée, justifiée et auditée.

## UX de modération

Une interface de traitement doit permettre de comprendre rapidement :

- qui/quoi est signalé ;
- où le contenu est visible ;
- quel motif a été sélectionné ;
- quels moteurs ont analysé le contenu ;
- quelles preuves et limites existent ;
- quelle politique est applicable ;
- quelles actions sont possibles ;
- ce qui arrivera à l'auteur et au signalant.

Ne pas afficher automatiquement des contenus extrêmement sensibles en plein écran. Utiliser des avertissements, une prévisualisation floutée et un accès explicite pour les personnes autorisées. Prévoir des pauses et outils de protection psychologique pour les équipes de modération.

---

# 9. SANCTIONS, STRIKES ET DROIT AU RECOURS

Créer une politique graduée, cohérente et compréhensible.

Mesures possibles :

- demande de modification ;
- avertissement informatif ;
- réduction temporaire de certaines actions ;
- suppression ou masquage du contenu ;
- retrait des privilèges de publication ;
- restriction des messages, commentaires ou invitations ;
- suspension temporaire ;
- bannissement définitif après procédure appropriée.

Un strike doit contenir : règle violée, contenu concerné, date, sévérité, durée éventuelle, source de décision (automatique/humaine), politique et statut d'appel.

Ne pas utiliser un simple compteur de strikes sans tenir compte de la gravité, du temps, des erreurs, des appels gagnés et des récidives confirmées.

## Notifications de décision

Expliquer à l'utilisateur, en langage clair :

- l'action prise ;
- la catégorie de règle ;
- la durée et l'effet ;
- si un humain a examiné le cas ;
- comment contester ;
- la date limite éventuelle.

Ne pas révéler les méthodes anti-fraude précises qui permettraient de contourner les protections.

## Appels

- permettre une contestation dans un délai raisonnable ;
- demander un motif sans imposer une divulgation excessive ;
- conserver la décision d'origine ;
- confier le réexamen à une personne différente lorsque possible ;
- prévoir la restauration des contenus ou privilèges si l'appel est accepté ;
- mettre à jour les strikes et indicateurs ;
- mesurer le taux d'annulation des décisions.

---

# 10. OUTILS DE PROTECTION CÔTÉ UTILISATEUR

Intégrer les fonctionnalités manquantes en réutilisant les systèmes existants.

## Contrôle des interactions

- bloquer/débloquer un utilisateur ;
- mettre en sourdine/retirer de la sourdine ;
- restreindre les interactions d'un utilisateur ;
- retirer un abonné ;
- contrôler qui peut envoyer une demande de message ;
- contrôler qui peut commenter ;
- contrôler qui peut mentionner ou identifier ;
- masquer les stories à certaines personnes ;
- comptes privés et demandes d'abonnement si le modèle de suivi le permet.

## Filtrage personnel

- mots et expressions masqués ;
- commentaires potentiellement offensants à valider ;
- filtrage des demandes de messages ;
- masquage des liens suspects ;
- paramètres de contenu sensible ;
- préférences de notification et contrôle des recommandations.

Les filtres personnels ne remplacent pas la modération globale. Un utilisateur peut filtrer son expérience sans être chargé de faire respecter seul les règles de DEVNET.

## Sécurité du compte

- sessions actives et appareils ;
- déconnexion à distance ;
- alertes de connexion ;
- vérification e-mail ;
- MFA selon capacité et parcours ;
- récupération sécurisée ;
- historique des actions importantes ;
- export et suppression du compte selon obligations de conservation.

---

# 11. PROTECTION DES GROUPES ET CANAUX

Ajouter ou compléter :

- propriétaire, administrateur, modérateur et membre ;
- permissions granulaires ;
- validation des adhésions ;
- approbation des liens et médias lorsque nécessaire ;
- mode lent ;
- mode lecture seule ;
- restrictions de publication ;
- suppression et épinglage par rôles autorisés ;
- bannissement temporaire/permanent ;
- journal des actions des modérateurs ;
- signalement vers l'équipe DEVNET ;
- prévention du raid et des invitations massives ;
- récupération sécurisée du rôle propriétaire.

Un administrateur de groupe peut modérer son espace, mais ne doit pas avoir accès aux signalements globaux, aux données privées ou aux sanctions hors de son périmètre.

---

# 12. CONFIDENTIALITÉ, DONNÉES ET LIMITES D'UTILISATION DE L'IA

Avant d'envoyer un contenu à un service externe :

1. Vérifier que le fournisseur est autorisé et que son contrat permet cet usage.
2. Vérifier où les données sont traitées et conservées.
3. Vérifier les conditions d'utilisation et de non-entraînement sur les données soumises.
4. Minimiser les données transmises : pas de profil complet si le contenu seul suffit.
5. Masquer secrets, tokens, adresses et identifiants non nécessaires.
6. Définir les durées de conservation et mécanismes de suppression.
7. Documenter le fournisseur, son modèle/version et la finalité.
8. Ne pas mettre de données personnelles ou contenus privés dans les logs de débogage.

Créer `docs/trust-safety/DATA-FLOW-AND-RETENTION.md` indiquant : données collectées, finalité, fournisseur, région, durée, accès, suppression et droits des utilisateurs.

Les contenus sensibles peuvent devoir être conservés temporairement pour un appel, une obligation légale ou une enquête. Définir une politique explicite, avec accès restreint, chiffrement, durée limitée et traçabilité. Ne pas conserver des contenus « au cas où » sans raison.

La conformité juridique doit être revue selon les pays visés, notamment les règles de protection des données applicables dans les pays de déploiement. Ne prétends pas que le code seul garantit une conformité juridique.

---

# 13. RÉSILIENCE ET MODES DÉGRADÉS

L'IA externe peut être indisponible, lente, coûteuse ou limitée par quota.

Prévoir :

- délais maximums par fournisseur ;
- retries bornés avec backoff ;
- circuit breaker ;
- files durables ;
- reprises idempotentes ;
- dead-letter queue ;
- alertes sur backlog ;
- version de modèle enregistrée ;
- mode dégradé documenté ;
- mécanisme d'arrêt d'urgence par fournisseur.

Ne pas échouer silencieusement en « autoriser tout ». Définir une règle par catégorie de contenu :

- contrôles déterministes toujours actifs ;
- médias à risque élevé maintenus en attente si le contrôle requis est indisponible ;
- contenus à faible risque traités selon une politique de risque explicite ;
- aucune sanction irréversible générée par une panne.

L'utilisateur doit voir un statut honnête, et l'équipe doit être alertée si la file de modération grandit ou si un fournisseur tombe en panne.

---

# 14. MODÈLE DE DONNÉES — À ADAPTER, PAS À COPIER AVEUGLÉMENT

Examiner d'abord le modèle existant. Ajouter uniquement ce qui manque. Les entités logiques à couvrir sont :

- `moderation_cases` : dossier central ;
- `moderation_findings` : constats par moteur/version ;
- `moderation_events` : événements d'entrée et transitions ;
- `moderation_reports` ou table existante de reports étendue ;
- `moderation_actions` : décisions et actions exécutées ;
- `moderation_policy_versions` : politique appliquée ;
- `moderator_assignments` : affectations ;
- `user_restrictions` : blocages/restrictions/suspensions gérés côté plateforme ;
- `moderation_appeals` : recours ;
- `moderation_audit_log` : événements d'audit ;
- `user_safety_settings` : préférences de protection ;
- `content_scan_jobs` : files d'analyse ;
- `content_scan_results` : résultats structurés ;
- `trusted_indicator_references` : références de domaines/empreintes autorisés, si nécessaire.

Les noms et la dénormalisation doivent suivre les conventions du dépôt. Utiliser les identifiants et clés étrangères existants.

## Contraintes de base de données

- migrations additives et réversibles lorsque possible ;
- clés étrangères et contraintes cohérentes ;
- index sur statut, priorité, propriétaire, contenu, date et affectation ;
- pagination par curseur ;
- transaction sur les transitions critiques ;
- idempotence des événements ;
- pas de secret brut dans la base de modération ;
- rétention et suppression documentées ;
- protection RLS stricte ;
- aucune permission admin accordée par défaut ;
- aucun rôle applicatif ordinaire ne peut prendre un rôle privilégié de contournement RLS.

Ne jamais appliquer automatiquement une migration destructive sur une base distante. Générer, relire et tester les migrations localement d'abord.

---

# 15. API ET AUTORISATIONS

Les noms de routes doivent suivre le style déjà présent dans DEVNET. Les capacités nécessaires incluent :

- soumettre un contenu à analyse ;
- lire son propre statut de modération ;
- créer un signalement ;
- consulter ses signalements lorsque la politique le permet ;
- gérer ses blocages et préférences ;
- créer un appel ;
- assigner un dossier ;
- examiner un dossier ;
- appliquer/annuler une action ;
- accéder aux tableaux de bord ;
- consulter les métriques agrégées.

Chaque route doit :

1. Authentifier côté serveur.
2. Vérifier le rôle et le périmètre de l'acteur côté serveur.
3. Valider les entrées avec le validateur du projet.
4. Limiter taille, fréquence et nombre d'éléments.
5. Utiliser des transactions lorsqu'il y a plusieurs modifications cohérentes.
6. Journaliser l'action utile sans journaliser le contenu sensible complet.
7. Renvoyer des erreurs structurées sans fuite d'informations internes.
8. Appliquer CORS, CSRF et protections correspondant aux conventions d'authentification existantes.
9. Être idempotente lorsque les clients peuvent réessayer.

Le frontend ne doit jamais pouvoir annoncer qu'un utilisateur est modérateur ou qu'une action est autorisée par un simple champ JSON ou un rôle local.

---

# 16. INTERFACE ADMIN — DESIGN ET ERGONOMIE

Créer une interface professionnelle, compacte et claire, cohérente avec la direction artistique DEVNET. Ne pas créer un dashboard générique rempli de graphiques décoratifs.

Exiger :

- navigation claire par files et catégories ;
- vues desktop efficaces pour le traitement en volume ;
- vues mobile utilisables pour les alertes urgentes ;
- recherche, filtres et tri ;
- état vide, chargement, erreur et indisponibilité ;
- raccourcis clavier configurables ;
- confirmation des actions graves ;
- aperçu flouté de médias sensibles ;
- libellés explicites, contrastes et focus visibles ;
- pagination et virtualisation si nécessaire ;
- pas de données personnelles superflues dans les tableaux.

Les chiffres du dashboard doivent provenir de requêtes réelles, avec période et définition. Ne jamais inventer des statistiques de modération.

---

# 17. MÉTRIQUES ET ÉVALUATION DE LA QUALITÉ

Mesurer au minimum :

- volume par catégorie et type de contenu ;
- temps moyen et médian jusqu'au triage ;
- temps jusqu'à résolution ;
- volume de dossiers en attente ;
- taux d'escalade ;
- taux d'appels ;
- proportion de décisions annulées après appel ;
- faux positifs estimés par échantillonnage humain ;
- faux négatifs estimés par audit ;
- performance par langue ;
- disponibilité, erreurs, latence et coûts par fournisseur ;
- nombre de médias en attente ;
- incidents liés aux secrets ou liens malveillants.

Ne pas optimiser uniquement le nombre de contenus supprimés. Une modération de qualité minimise les dommages et les erreurs, protège les utilisateurs et respecte les échanges légitimes.

Créer un jeu d'évaluation composé de données synthétiques, sous licence, consenties ou autrement autorisées. Ne pas récupérer en masse des conversations privées ou du contenu sensible d'utilisateurs réels pour créer un dataset.

Mesurer précision, rappel, FPR et FNR par classe et langue. Définir une validation humaine des jeux de référence. Utiliser un mode « shadow » au lancement : l'IA analyse, mais ses résultats ne déclenchent pas de sanction automatique, afin de comparer ses décisions à celles des modérateurs avant activation progressive.

---

# 18. TESTS OBLIGATOIRES

## Tests unitaires

- normalisation Unicode ;
- validation et calibration des résultats fournisseurs ;
- règles de priorité ;
- transitions d'état ;
- idempotence ;
- droits et permissions ;
- calcul des restrictions ;
- expiration des actions ;
- appels et rétablissement ;
- filtrage de mots ;
- détection de secrets avec fixtures synthétiques.

## Tests d'intégration

- publication texte → scan → autorisation ;
- publication à risque → attente/revue ;
- image → OCR/vision → décision ;
- GIF → échantillonnage des frames ;
- vidéo → job → traitement → décision ;
- code avec secret synthétique → masquage et avertissement ;
- signalement → assignation → décision → notification ;
- blocage → effet sur les interactions ;
- appel accepté → restauration ;
- appel refusé → maintien motivé de la décision ;
- panne fournisseur → mode dégradé ;
- retry et doublon d'événement ;
- rôle utilisateur ordinaire tentant d'accéder à l'admin ;
- modérateur tentant d'accéder à un périmètre non autorisé.

## Tests de sécurité

- IDOR sur les dossiers et médias ;
- élévation de privilège ;
- accès cross-tenant ;
- contournement RLS ;
- injection et XSS dans les notes et contenus ;
- upload polyglotte/malformé ;
- archive bomb ;
- SSRF via URL fournie par l'utilisateur ;
- webhook forgé ;
- rejeu d'événement ;
- abus de signalement ;
- enumeration de comptes ;
- fuite de contenu dans logs et erreurs.

## Tests UI/UX

- dashboard admin sur desktop ;
- traitement d'un dossier au clavier ;
- navigation lecteur d'écran ;
- petit écran mobile ;
- affichage flouté des médias ;
- filtres et pagination ;
- confirmation d'action grave ;
- messages d'erreur ;
- absence de données fictives.

Utiliser les outils déjà présents. Ajouter les tests au workflow CI principal, pas seulement des scripts qui ne sont jamais exécutés.

---

# 19. PHASAGE DE RÉALISATION — NE PAS TOUT CODER EN VRAC

## Phase A — Fondations de sécurité

- audit rôles, RLS, sessions et autorisations ;
- permissions admin/modérateur ;
- audit log ;
- modèle de dossier et transitions ;
- outbox/queue ;
- politique de données et de rétention.

Livrable : architecture sécurisée et tests d'autorisation.

## Phase B — Modération humaine opérationnelle

- Reports Center ;
- assignation ;
- priorités ;
- actions graduées ;
- notifications ;
- appels ;
- administration ;
- audit trail.

Livrable : une équipe peut réellement traiter un signalement de bout en bout sans IA.

## Phase C — Text Guardian et Behavior Guardian

- règles déterministes ;
- fournisseur texte abstrait ;
- file de traitement ;
- seuils calibrables ;
- anti-spam/rate limiting ;
- mode shadow ;
- revue humaine.

Livrable : modération texte et anti-abus mesurables.

## Phase D — Vision Guardian

- pipeline image ;
- OCR ;
- analyse des médias ;
- quarantaine ;
- confidentialité et URLs privées ;
- tests fixtures autorisées.

Livrable : images analysées sans exposition publique prématurée.

## Phase E — Video Guardian

- extraction bornée des frames ;
- transcription audio si autorisée ;
- analyse multimodale ;
- files durables et nettoyage ;
- état de publication.

Livrable : pipeline vidéo mesurable et résilient.

## Phase F — Code Guardian

- secrets ;
- fichiers ;
- liens ;
- dépendances ;
- sandbox isolé si nécessaire ;
- UX de remédiation.

Livrable : protection spécifique aux développeurs.

## Phase G — Protection des utilisateurs et communautés

- blocage ;
- mute ;
- restriction ;
- filtres personnels ;
- sécurité des DM ;
- rôles de groupe et modération locale.

Livrable : chaque utilisateur et chaque communauté dispose de contrôles adaptés.

## Phase H — Durcissement, tests et activation graduelle

- audit final ;
- shadow mode ;
- canary ;
- métriques ;
- seuils et politiques validés ;
- tests de charge ;
- documentation ;
- activation progressive.

Ne pas activer toutes les sanctions automatiques dès le premier déploiement. Commencer par le mode shadow, mesurer, corriger les faux positifs, puis activer par catégorie et par niveau de risque.

---

# 20. FOURNISSEURS IA ET DÉPENDANCES

Ne pas lier le domaine métier à un fournisseur unique. Créer des adapters remplaçables pour :

- modération de texte ;
- classification d'image ;
- OCR ;
- transcription audio ;
- classification vidéo ;
- réputation de liens ;
- analyse malware/secrets ;
- signaux comportementaux.

Avant toute intégration, vérifier la documentation et les conditions actuelles du fournisseur, ses régions, ses quotas, ses prix, sa rétention, ses garanties contractuelles, ses limites de langue et les licences des SDK.

Ne pas inscrire de nom de fournisseur ou de modèle comme vérité permanente dans la logique métier. Utiliser configuration serveur, versioning et contrats.

Ne jamais envoyer de clé privée ou de donnée utilisateur non nécessaire. Toutes les clés doivent rester côté serveur, dans des variables sécurisées ou un gestionnaire de secrets. Ajouter des timeouts, quotas et budgets. Une boucle d'analyse ne doit pas pouvoir générer des coûts illimités.

---

# 21. DOCUMENTATION ET LIVRABLES

Créer ou mettre à jour au minimum :

```text
docs/trust-safety/
  AS-IS-AUDIT.md
  ARCHITECTURE.md
  MODERATION-POLICY.md
  REPORTS-AND-APPEALS.md
  USER-SAFETY-CONTROLS.md
  DATA-FLOW-AND-RETENTION.md
  AI-PROVIDERS.md
  MODERATOR-HANDBOOK.md
  INCIDENT-RESPONSE.md
  METRICS-AND-EVALUATION.md
  TEST-PLAN.md
  ROLLOUT-PLAN.md
  DECISIONS.md
```

Fournir également :

1. code réellement intégré ;
2. migrations additives ;
3. contrats des fournisseurs ;
4. variables d'environnement exemple sans secret ;
5. scripts de seed uniquement avec données synthétiques ;
6. tests et résultats ;
7. captures du centre de modération ;
8. procédure d'administration et d'escalade ;
9. matrice des licences tierces ;
10. liste des limitations restantes.

Ne jamais inventer des résultats de tests, chiffres, intégrations ou capacités fournisseurs.

---

# 22. EXIGENCES DE LICENCE ET PROPRIÉTÉ INTELLECTUELLE

Conserver la licence MIT du projet pour le code original, sous réserve des droits des auteurs et du dépôt. Vérifier chaque dépendance, modèle, SDK, dataset, icône et ressource tierce.

- Ne pas intégrer de modèle ou SDK dont la licence est incompatible avec les obligations du projet.
- Ne pas copier les règles internes, assets ou code propriétaire de plateformes concurrentes.
- Ajouter les notices nécessaires.
- Documenter les API externes et leurs conditions.
- Ne pas déclarer qu'un service tiers est sous MIT simplement parce que le code d'intégration de DEVNET est sous MIT.

---

# 23. EXÉCUTION CONTINUE AVEC LES TROIS SKILLS DEVNET

Cette skill complète :

- `DEVNET-ULTIMATE-SKILL.md` — qualité d'ingénierie, sécurité et fiabilité ;
- `DEVNET-NATIVE-CRAFT-UIUX-SKILL.md` — design et expérience PWA native ;
- `DEVNET-CONTINUOUS-EXECUTION-MASTER-SKILL.md` — orchestration persistante et fin de tâche.

La skill Continuous Execution Master orchestre les quatre documents. En cas de conflit :

1. sécurité, confidentialité et intégrité des données priment ;
2. exigences fonctionnelles et de domaine ensuite ;
3. cohérence UX et identité visuelle ensuite ;
4. préférer l'extension des fondations existantes à la duplication ;
5. toute incertitude doit être inscrite dans le registre, pas résolue par une invention.

Créer/mettre à jour :

- `DEVNET-EXECUTION-LEDGER.md` ;
- `DEVNET-EXECUTION-LOG.md` ;
- `DEVNET-EXECUTION-CHECKPOINT.md` ;
- `DEVNET-VALIDATION-MATRIX.md`.

Pour chaque tâche, noter : identifiant, priorité, fichier/module, problème, action, tests, preuve, statut et blocage éventuel.

Statuts autorisés : `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `IMPLEMENTED`, `TESTED`, `VERIFIED`.

Ne marquer `VERIFIED` qu'après test réellement exécuté et preuve conservée.

Si la session ou le contexte s'arrête : sauvegarder les fichiers de suivi, l'état Git et la prochaine action précise. À la reprise, relire le checkpoint et continuer sans recommencer inutilement ni prétendre que le travail est terminé.

Ne jamais contourner une limite de session en créant une boucle infinie, en lançant des processus cachés, ou en prétendant poursuivre un travail en arrière-plan. Continuer dans la session disponible et reprendre proprement lors de la suivante.

---

# 24. CRITÈRES D'ACCEPTATION FINAUX

Le chantier Trust & Safety n'est pas terminé tant que :

## Gouvernance

- [ ] rôles admin/modérateur séparés et vérifiés côté serveur ;
- [ ] MFA pour les rôles sensibles ou justification d'une alternative ;
- [ ] audit trail fiable ;
- [ ] politiques versionnées ;
- [ ] données et durées de rétention documentées.

## Détection

- [ ] Text Guardian opérationnel ;
- [ ] Vision Guardian opérationnel ;
- [ ] Video Guardian opérationnel ou limites explicitement justifiées ;
- [ ] Behavior Guardian opérationnel ;
- [ ] Code Guardian opérationnel ;
- [ ] mode shadow et seuils évalués ;
- [ ] pannes fournisseurs gérées.

## Modération humaine

- [ ] file globale de signalements ;
- [ ] assignation et escalade ;
- [ ] actions graduées ;
- [ ] historique ;
- [ ] appels ;
- [ ] notifications d'action ;
- [ ] dashboard fonctionnel et sécurisé.

## Protection utilisateur

- [ ] blocage ;
- [ ] mute ;
- [ ] restriction ;
- [ ] filtres de mots ;
- [ ] contrôle des mentions/commentaires/DM ;
- [ ] paramètres de sécurité du compte ;
- [ ] sécurité groupes et canaux.

## Fiabilité

- [ ] files durables et idempotentes ;
- [ ] aucune action admin autorisée côté client uniquement ;
- [ ] aucune clé fournisseur exposée ;
- [ ] aucune donnée privée inutilement envoyée aux fournisseurs ;
- [ ] aucun contenu à risque rendu public avant les contrôles définis ;
- [ ] logs sans secrets ni données sensibles superflues ;
- [ ] tests unitaires, intégration, sécurité et UI passés ;
- [ ] tests inclus dans la CI ;
- [ ] limitations documentées ;
- [ ] rollout progressif prévu.

---

# 25. INSTRUCTION DE LANCEMENT À L'AGENT

Lis intégralement cette skill ainsi que les trois skills DEVNET déjà installées. Inspecte l'état réel du dépôt avant toute modification.

Commence par produire l'audit `docs/trust-safety/AS-IS-AUDIT.md`. Ne t'arrête pas à ce rapport : construis ensuite le registre d'exécution et implémente par phases.

Priorité absolue : sécuriser les permissions, créer le vrai traitement humain des signalements, puis intégrer les moteurs IA spécialisés et les protections utilisateur. Construis les adapters et les tests avant de connecter des services externes payants. Ne crée aucun faux bouton, résultat simulé ou dashboard affichant des données inventées.

Tu dois faire fonctionner chaque parcours de bout en bout. Les analyses IA ne doivent pas appliquer elles-mêmes toutes les sanctions : elles fournissent des constats structurés au Policy Engine, qui applique des règles versionnées et des seuils calibrés. Les cas graves et ambigus doivent pouvoir être examinés par des humains. Prévois un appel utilisateur et une restauration cohérente en cas d'erreur.

N'expose pas les contenus privés à une analyse externe sans finalité, transparence, autorisation et base appropriées. Ne fais pas de surveillance secrète. N'envoie jamais de secrets techniques bruts à un LLM. Ne collecte pas de données qui ne sont pas nécessaires.

Ne casse pas le système de modération, les signalements, les rôles, les notifications, les messages, le stockage ou les migrations existants. Ne réinitialise pas la base. Ne pousse pas de force. Ne déploie pas de migration destructive sur la production. Préserve tous les changements locaux existants.

Travaille de manière incrémentale : modifier → tester → examiner les résultats → corriger → mettre à jour le registre → continuer. Si une tâche dépend d'un secret, d'une souscription, d'une validation juridique ou d'un service externe indisponible, marque-la `BLOCKED`, documente précisément la raison et continue toutes les tâches indépendantes réalisables.

Ne prétends jamais qu'un fournisseur est opérationnel tant que l'intégration réelle, les variables serveur, les tests et les erreurs sont vérifiés. Ne déclare jamais une catégorie de modération fiable avant d'avoir évalué ses faux positifs, faux négatifs et performances par langue.

À la fin de chaque session, enregistre un checkpoint précis. À la fin du chantier, fournis un bilan qui distingue : livré et vérifié, implémenté mais pas encore vérifié, bloqué par une dépendance externe, et restant à faire.

**Commence maintenant. Le résultat attendu est un véritable système Trust & Safety intégré à DEVNET, pas une collection de maquettes ou une simple intégration LLM.**
