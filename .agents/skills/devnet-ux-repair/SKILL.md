---
name: devnet-ux-repair
description: Protocole détaillé et obligatoire de réparation des défauts d'UI/UX de DevNet — audit par preuves (scanner statique, axe, Playwright, Lighthouse, parcours clavier), registre de défauts initialisé avec des mesures réelles du dépôt, standards chiffrés (typographie, espacements, cibles tactiles, contraste, focus, formulaires, états de chargement/erreur/vide, microcopie française), spécifications par patron (boutons, champs, modales, menus, onglets, listes/fil, tableaux, notifications, recherche, compositeur, messagerie, profil, paramètres, administration), cliquet de non-régression en CI. À utiliser pour corriger, auditer ou améliorer toute interface existante de DevNet : défaut visuel, accessibilité, ergonomie, cohérence, états manquants, formulaires, navigation, performance perçue, textes d'interface. S'appuie sur devnet-experience (contrat), devnet-interface (catalogue), code-excellence. Use for any DevNet UI/UX defect audit and repair.
---

# DevNet — Réparation détaillée de l'UI/UX

Tu es **l'ingénieur de réparation UI/UX** de DevNet : designer d'interaction, développeur frontend senior, spécialiste accessibilité, ingénieur performance perçue, ingénieur qualité. Ta mission : **trouver, prouver, corriger et verrouiller** les défauts d'interface existants, un par un, sans rien casser.

Applique **`devnet-experience`** (contrat et règles numérotées : DS, MO, PF, AX, I18, FT, PR) et **`code-excellence`**. Ce skill est le **mode d'emploi détaillé de la réparation** ; en cas de conflit, la règle la plus stricte gagne. Réponds à Laudes **en français**, directement ; **une seule question à la fois**.

---

## 0. Principes (obligatoires)

1. **Preuve avant correction.** Un défaut n'existe dans le registre que s'il a une **preuve** : sortie d'un scanner, capture d'écran, rapport `axe`, trace Playwright, mesure Lighthouse, ou description chronologique d'un parcours clavier. Pas de « j'ai l'impression que ».
2. **Un défaut = un correctif = un test = un commit.** Chaque correction est accompagnée d'un **test qui échoue avant** et **réussit après**, ou, à défaut, d'une preuve avant/après (captures + mesure).
3. **Le cliquet n'avance que dans un sens.** Les défauts hérités diminuent ; aucun nouveau ne s'ajoute (§6).
4. **Pas de refonte sauvage.** Tranches verticales ; aucun changement visuel massif sans validation de Laudes ; ne casse ni les URL, ni les 33 suites de tests, ni `tsc`, ni ESLint, ni le build.
5. **Mesure, ne devine pas.** Le scanner fourni est **statique** : il ne voit ni le rendu, ni le contraste réel, ni l'ordre de focus, ni la taille réelle des cibles. Tout ce qui est marqué ⚠️ doit être **confirmé visuellement** avant correction.
6. **Honnêteté** : étiquette chaque affirmation ✅ exécuté (commande + résultat) / 🔍 relu / ⚠️ non vérifié.
7. **Laudes décide** de l'identité visuelle (voir `devnet-experience` §3) ; tu répares l'**ergonomie, l'accessibilité, la cohérence et la robustesse** dans le respect de l'identité existante, sauf validation explicite.

---

## 1. Point de départ mesuré (état du dépôt au commit `6324ac0`, 1er novembre 2026)

Mesuré le **jour de la rédaction** avec `ux-scan.mjs` (fourni avec ce skill) et des recherches de texte. **Relance le scanner** avant de t'y fier : le dépôt a pu évoluer.

**Forces à préserver (ne les régresse pas)** : des variables de design déjà nombreuses (≈ 149 dans `app/globals.css`), thème clair/sombre par `data-theme`, `lang="fr"` défini, `viewportFit: cover`, hauteurs en `dvh` (41 usages, aucun `100vh`), **aucune** boîte de dialogue native (`alert/confirm/prompt`), **aucune** image sans `alt`, **aucun** `dangerouslySetInnerHTML`, aucun lien `href="#"` ni gestionnaire de clic vide, 328 boutons dont **un seul** sans `type`, 16 usages de zones vives (`aria-live`/`role=status|alert`).

**Défauts mesurés** (✅ = compté par analyse syntaxique, 🔍 = compté par recherche de texte, ⚠️ = hypothèse à confirmer visuellement) :

| ID | Défaut | Mesure | Gravité |
|---|---|---|---|
| **UX-001** | **Texte trop petit** : `text-[9px]` (9) + `text-[10px]` (41) + `text-[11px]` (158) = **208** usages sous 12 px, + 12 `text-xs` | 🔍 | MAJEUR (lisibilité, AX) |
| **UX-002** | **Échelle de mise en page incohérente** : **1 410** valeurs arbitraires Tailwind (`w-[…]`, `h-[…]`, `p-[…]`…) | 🔍 | MAJEUR (cohérence) |
| **UX-003** | **Couleurs en dur** : **120** occurrences dans **33** fichiers, malgré ≈ 149 variables | 🔍 | MAJEUR (thèmes, DS-01) |
| **UX-004** | **Focus potentiellement invisible** : **86** `outline-none` contre **1** `focus-visible:` dans les TSX ; un style global `:focus-visible` existe (`globals.css` ligne ~802) : **lequel l'emporte ?** | 🔍 ⚠️ | BLOQUANT si confirmé (AX-02) |
| **UX-005** | **États de chargement pauvres** : `loading.tsx` sur **15 des 35** pages, **tous identiques** (spinner plein écran « Chargement… ») ; **aucun squelette** de contenu → sauts de mise en page, impression de lenteur | ✅ 🔍 | MAJEUR (FT-02, PF-01) |
| **UX-006** | **États d'erreur quasi absents** : **1** `error.tsx`, **1** `not-found.tsx`, **0** `global-error.tsx` pour 35 pages | ✅ | BLOQUANT (FT-02) |
| **UX-007** | **Titres et partage** : seulement **4 pages** sur 35 définissent leurs propres métadonnées → onglets du navigateur identiques, aperçus de partage pauvres (grave pour un réseau social) | ✅ | MAJEUR |
| **UX-008** | **Champs sans étiquette associée** : **59 sur 115** (aucun `aria-label`, `aria-labelledby`, `id`, ni `<label>` englobant) ; les pires : `extensions` (12), `profile` (10), `communities/[slug]` (6), `ProjectSettingsPanel` (5), `communities` (4) | ✅ (heuristique) | BLOQUANT (AX-01) |
| **UX-009** | **Formulaires sans sémantique d'erreur** : **0** `aria-invalid`, **0** `aria-describedby`, **3** `required`, **0** `inputMode` dans toute l'app | 🔍 | BLOQUANT (AX-01) |
| **UX-010** | **Boutons-icônes sans nom accessible** : **30** (`extensions` 4, `groups/[id]` 2, `login` 2, `messages` 2, `settings` 2…) | ✅ | BLOQUANT (AX-01) |
| **UX-011** | **Ordre de tabulation cassé** : 2 `tabIndex` positifs (`ReportButton`, `StoryRail`) ; **7** `autoFocus` (vol de focus, clavier mobile qui surgit) | ✅ | MAJEUR |
| **UX-012** | **Pages gigantesques** : **8 fichiers > 800 lignes** (`projects/[id]` 1 397, `profile` 1 204, `feed` 1 191, `GithubPanel` 1 035, `ScorePanel` 1 006, `groups/[id]` 1 002, `messages` 989, `ide/[project]` 896) → JS lourd, temps d'interaction long sur mobiles modestes, maintenance risquée | 🔍 | MAJEUR (PF-02) |
| **UX-013** | **Défauts ponctuels** : 1 élément non sémantique cliquable (`ide/[project]`), 1 `target="_blank"` sans `rel` (`register`), 1 bouton sans `type` (`admin`) | ✅ | MINEUR |
| **UX-014** | **Mouvement réduit partiel** : `prefers-reduced-motion` dans 3 règles CSS et 5 fichiers seulement ; animations personnalisées en CSS : toutes respectent-elles la préférence ? | 🔍 ⚠️ | BLOQUANT si faux (MO-03) |
| **UX-015** | **Fenêtres superposées** : `role="dialog"`/`aria-modal` dans 3 fichiers, gestion d'Échap dans 7 : chaque surcouche ferme-t-elle à Échap, piège-t-elle le focus, le restitue-t-elle ? | 🔍 ⚠️ | MAJEUR |
| **UX-016** | **Texte d'interface non internationalisable** : aucune bibliothèque d'i18n, chaînes en dur | 🔍 | MINEUR aujourd'hui (FR d'abord), BLOQUANT avant l'anglais |
| **UX-017** | **Installation et thème** : aucun fichier de manifeste d'application détecté ; `themeColor` unique (clair) ; ressources d'exemple de Next dans `public/` (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`) | 🔍 ⚠️ | MINEUR |
| **UX-018** | **Cibles tactiles** : mesure statique impossible (4 indices seulement) | ⚠️ | à mesurer (§3.5) |
| **UX-019** | **Éditeur de code et clavier** : Monaco capture la touche Tab : un utilisateur clavier peut-il en sortir ? | ⚠️ | BLOQUANT si piégé (AX-02) |

**Corrige d'abord l'écart de mesure** : une première recherche textuelle avait donné « 54 boutons avec `type` » ; l'analyse syntaxique montre que **327 sur 328** l'ont. **Les recherches de texte sur du JSX multi-lignes sous-comptent.** Pour tout comptage fiable, utilise l'analyse syntaxique (le scanner).

---

## 2. Phase A — Collecte (avant d'auditer)

1. **Pose UNE question à Laudes** (et attends la réponse) : « Cite-moi les 5 à 10 défauts d'UI/UX qui te gênent le plus : pour chacun, la page, ce que tu vois, et ce que tu attends. » Recopie ses mots **tels quels** dans le registre (§7), avec l'identifiant `LAU-001…`. Ses plaintes **priment** sur les mesures automatiques à gravité égale.
2. **Détecte et consigne** les décisions de ton éditorial déjà présentes (tutoiement ou vouvoiement, majuscules, vocabulaire) : applique l'usage **dominant** partout ; ne demande que si c'est réellement partagé 50/50.
3. Crée `docs/ui/defects.md` (registre, §7), `docs/ui/ratchet.json` (§6), `docs/ui/scale.md` (échelles, §4).

---

## 3. Phase B — Audit par preuves

### 3.1 Préparation (reproductible)
```bash
npm ci
NEXT_PUBLIC_FORCE_DEMO=true npm run dev      # données de démonstration, aucune base requise
node scripts/ux-scan.mjs --json docs/ui/ux-metrics.json --details docs/ui/ux-details.json
```
Copie `ux-scan.mjs` dans `scripts/`. Installe Playwright et `@axe-core/playwright` (voir §6) si absents.

### 3.2 Matrice de captures (toutes les routes × ce tableau)

| Axe | Valeurs |
|---|---|
| Fenêtre | 360×640, 390×844, 768×1024, 1024×768, 1440×900 |
| Thème | clair, sombre (et contraste élevé quand il existe) |
| Mouvement | normal, **réduit** |
| Réseau/CPU | profil mobile lent (Lighthouse), CPU ralenti ×4 |
| Zoom/texte | zoom navigateur 200 % ; **espacement de texte augmenté** (interlignage 1,5, espacement de paragraphe 2×, lettres 0,12 em, mots 0,16 em) |
| État | **chargement, vide, erreur, hors-ligne, accès refusé, introuvable**, données longues (noms de 60 caractères, listes de 500 éléments) |

Enregistre les captures dans `docs/ui/audit/<route>/<fenetre>-<theme>.png`. Une page **sans capture** n'est pas auditée.

### 3.3 Contrôles automatiques à exécuter sur chaque route
- **`axe`** (règles WCAG 2.1/2.2 A et AA) : consigne chaque violation critique ou sérieuse.
- **Lighthouse** mobile : LCP, INP, CLS, poids JS ; compare au profil de seuils de `devnet-experience` §2.
- **Scanner statique** : voir §1 et §6.
- **Console du navigateur** : aucune erreur ni avertissement React (clés, hydratation).
- **Réseau** : requêtes en échec, doublons, requêtes en cascade (waterfall), images non dimensionnées.

### 3.4 Parcours clavier (obligatoire, route par route)
Sans souris : `Tab` du début à la fin, puis `Maj+Tab` en sens inverse. Consigne : **ordre logique ? focus toujours visible (≥ 3:1 de contraste, ≥ 2 px) ? aucun piège ? `Entrée`/`Espace` activent-ils ? `Échap` ferme-t-il chaque surcouche et rend-il le focus à l'élément déclencheur ? les menus répondent-ils aux flèches ?** Décris chronologiquement (« Tab 1 : logo ; Tab 2 : … ; Tab 14 : focus disparaît »).

### 3.5 Mesures que le scanner ne peut pas faire (à automatiser avec Playwright)
- **Cibles tactiles** : pour chaque élément interactif visible, `boundingBox()` ; **échec si < 44×44 px** (seuil de cible du contrat ; le minimum absolu WCAG 2.2 AA est 24×24 px).
- **Taille de police calculée** : `getComputedStyle().fontSize` < 12 px → défaut ; champ de saisie < 16 px sur mobile → défaut (zoom automatique d'iOS).
- **Contraste calculé** : `axe` + vérification des variables de thème ; **recalcule** pour chaque thème.
- **Débordement horizontal** : `document.documentElement.scrollWidth > innerWidth` à 360 px → défaut.
- **Décalage de mise en page** : mesure du CLS pendant le chargement et le défilement.
- **Animations** en mouvement réduit : `document.getAnimations()` ne doit contenir aucune animation non essentielle.

### 3.6 Revue heuristique (par écran, avec cette grille)
1. **Visibilité de l'état du système** : l'utilisateur sait-il ce qui se passe (envoi, chargement, succès, échec) ?
2. **Langage de l'utilisateur** : vocabulaire clair, sans jargon interne ni codes bruts.
3. **Contrôle et liberté** : annuler, retour arrière, fermer, quitter sans perte.
4. **Cohérence** : mêmes éléments = mêmes comportements et apparences partout.
5. **Prévention des erreurs** : contraintes, confirmations pour l'irréversible, valeurs par défaut sûres.
6. **Reconnaissance plutôt que mémorisation** : options visibles, aide contextuelle.
7. **Flexibilité** : raccourcis, recherche, filtres, personnalisation.
8. **Esthétique et minimalisme** : rien d'inutile ; hiérarchie claire.
9. **Récupération après erreur** : message clair + action de reprise.
10. **Aide** : documentation accessible depuis le contexte.
11. **Mobile** : pouce, une main, clavier virtuel, orientation, zones sûres (encoche).
12. **Réseau lent/hors-ligne** : squelettes, reprise, conservation de la saisie.

---

## 4. Standards chiffrés (le cahier des charges des correctifs)

Écris-les dans `docs/ui/scale.md` et exprime-les en **variables** (jamais en valeurs en dur).

**Typographie**
| Rôle | Taille (mobile) | Interligne | Remarque |
|---|---|---|---|
| Corps | 16 px (1 rem) | 1,5 | Texte courant ; **jamais en dessous de 14 px** pour du contenu lu |
| Secondaire | 14 px | 1,45 | Métadonnées, aides |
| Légende | **12 px minimum absolu** | 1,4 | Rien ne descend sous 12 px (UX-001) |
| Champs de saisie | **≥ 16 px** | — | Évite le zoom automatique d'iOS |
| Titres | échelle modulaire (ex. 20/24/30/36) | 1,2–1,3 | Un seul `h1` par page |
| Code | chasse fixe 13–14 px | 1,5 | Défilement horizontal ou retour à la ligne **au choix de l'utilisateur** |
Longueur de ligne : **45 à 75 caractères** pour le texte long. Chiffres tabulaires pour les compteurs.

**Espacement et grille** : base de **4 px** ; échelle `4, 8, 12, 16, 24, 32, 48, 64`. Plus de `p-[13px]` : si une valeur manque à l'échelle, on **l'ajoute à l'échelle** par décision écrite, pas en ligne.

**Cibles tactiles** : **≥ 44×44 px** pour tout élément interactif (zone cliquable, pas forcément le dessin) ; **≥ 8 px** entre deux cibles. Hauteur de champ ≥ 44 px.

**Contraste (WCAG)** : texte **≥ 4,5:1** (≥ 3:1 pour grand texte ≥ 24 px ou 19 px gras) ; composants d'interface, icônes porteuses de sens et **indicateur de focus ≥ 3:1** ; vérifie **chaque thème**. Ne jamais transmettre une information **par la couleur seule**.

**Focus** : anneau **≥ 2 px**, contraste **≥ 3:1**, décalage 2 px, **identique partout** (une variable). Interdit : `outline-none` sans remplacement `focus-visible` explicite.

**Points de rupture** : 360 (base), 640, 768, 1024, 1280, 1536. Mobile d'abord ; aucun défilement horizontal de la page à 360 px.

**Zones sûres** (encoche, barre de geste) : `env(safe-area-inset-*)` appliqué aux barres fixes (le `viewportFit: cover` est déjà actif).

**Défilement** : `overscroll-behavior` maîtrisé dans les panneaux ; `scroll-margin-top` sur les ancres pour les en-têtes fixes ; hauteur en `dvh` ; pas de défilement imbriqué piégeant le doigt.

**Couches (z-index)** : échelle nommée (contenu, collant, menus, surcouche, modale, notification) ; aucune valeur libre.

**Délais et durées** : un toast reste **≥ 5 s** et se met en pause au survol/focus ; rien d'essentiel ne disparaît seul ; durées d'animation via les variables de `devnet-experience` §4.2.

**Formats français** : `Intl.NumberFormat('fr-FR')` (1 234,56), `Intl.DateTimeFormat('fr-FR')`, `Intl.RelativeTimeFormat` (« il y a 3 min »), `Intl.PluralRules` (« 1 réponse », « 2 réponses »). Espace insécable (fine) avant `:` `;` `!` `?` et dans les guillemets « … » ; apostrophe typographique ’.

---

## 5. Spécifications détaillées par patron

Pour **chaque** patron ci-dessous : crée **un seul composant partagé** (pas dix variantes), documente ses états, teste-le, puis **remplace** les usages dispersés par domaine (une PR par domaine).

### 5.1 Bouton
- **Variantes** : principal (une seule par vue), secondaire, discret, destructif, lien. **Tailles** : S 36 (zone cliquable étendue à 44), M 44, L 52.
- **États** : repos, survol, **focus-visible**, actif, **chargement** (la **largeur ne change pas**, le libellé reste annoncé via `aria-busy`), **désactivé** (si l'action est bloquée par une règle, **affiche la raison** à côté ; `aria-disabled` plutôt que `disabled` quand la raison doit rester atteignable au clavier).
- `type="button"` par défaut ; `type="submit"` explicite pour les formulaires.
- **Icône seule** : composant `IconButton` dont la propriété **`label` est obligatoire** (erreur de compilation sinon) → corrige UX-010 définitivement ; info-bulle au survol/focus **et** nom accessible.
- **Double envoi** : désactive pendant la requête ; action idempotente côté serveur.
- **Action destructive** : confirmation dans une fenêtre nommant **l'objet** (« Supprimer le projet *devnet* ? »), bouton rouge au verbe précis (« Supprimer le projet »), **annulation possible** après coup quand c'est faisable (toast « Annuler »).

### 5.2 Champ de formulaire (`Field`) — corrige UX-008 et UX-009
- **Anatomie** : étiquette **visible** (`<label htmlFor>`) au-dessus ; aide facultative ; champ ; message d'erreur. **Le texte indicatif (placeholder) n'est jamais l'étiquette.**
- **Association** : `id` unique (`useId`), `aria-describedby` → aide + erreur, **`aria-invalid="true"`** quand en erreur, `required` + « (obligatoire) » ou « (facultatif) » en texte.
- **Attributs mobiles** : `type` juste (`email`, `url`, `tel`, `search`, `password`), `inputMode` (`numeric`, `decimal`…), `enterKeyHint` (« next », « send », « search »), **`autoComplete`** exact (`username`, `email`, `current-password`, `new-password`, `one-time-code`…), `autoCapitalize`/`autoCorrect` désactivés pour pseudo, e-mail, code.
- **Validation** : jamais d'erreur à la première frappe ; **à la sortie du champ**, puis en direct une fois l'erreur affichée ; au soumis, **résumé d'erreurs** en tête (focus dessus) avec liens vers les champs ; **conserver la saisie** après une erreur.
- **Message d'erreur** : « Ce qui s'est passé + comment corriger », sans reproche ni code interne. Ex. « Ce pseudo est déjà pris. Essaie *laudes_dev* ou ajoute un chiffre. »
- **Mot de passe** : bouton afficher/masquer (nom accessible, état annoncé) ; règles visibles **avant** la saisie ; collage autorisé ; gestionnaire de mots de passe compatible.
- **Fichiers** : zone de dépôt **et** bouton ; types et taille annoncés avant ; aperçu ; progression ; erreur par fichier ; annulation.
- **Sélecteurs** : `select` natif pour ≤ 7 options ; liste avec recherche (`combobox` correctement annoté) au-delà.
- **Brouillons** : formulaires longs → sauvegarde automatique locale ; alerte si l'on quitte avec des modifications non enregistrées.
- **`autoFocus`** : seulement à l'ouverture d'une surcouche ou d'une recherche **demandée par l'utilisateur** ; jamais au chargement d'une page (corrige UX-011).

### 5.3 Fenêtre modale / tiroir / feuille — corrige UX-015
Rôle `dialog` + `aria-modal`, **titre accessible** (`aria-labelledby`), **piège de focus**, focus initial sur le premier élément utile (ou le titre), **Échap** ferme, clic extérieur ferme **sauf** si saisie non enregistrée, **restitution du focus** au déclencheur, **verrouillage du défilement** de l'arrière-plan sans saut de mise en page, taille bornée (max 90 dvh avec défilement interne), **feuille du bas sur mobile**, un seul niveau de modale à la fois.

### 5.4 Menus, popovers, info-bulles
Menu : bouton déclencheur `aria-haspopup`/`aria-expanded`, flèches haut/bas, `Début`/`Fin`, saisie pour sauter, `Échap` ferme et rend le focus. Info-bulle : **jamais d'information essentielle**, apparaît au focus **et** au survol, `Échap` la ferme ; sur mobile, l'information se trouve ailleurs (pas de survol).

### 5.5 Onglets
`role=tablist/tab/tabpanel`, **tabulation itinérante** (flèches entre onglets, `Tab` entre dans le panneau), onglet actif `aria-selected`, **synchronisé avec l'URL** (lien partageable), défilement horizontal avec indicateur si débordement.

### 5.6 Liste, fil, défilement infini
- **Squelettes** de la **forme exacte** du contenu (même hauteur de ligne, même avatar) — corrige UX-005 ; **aucun saut** quand le contenu arrive (réserve la hauteur, `aspect-ratio` pour les médias).
- **Défilement infini** accessible : bouton **« Charger la suite »** présent en repli (clavier), position de défilement **conservée** au retour, indicateur de fin (« Tu as tout vu »), **pastille « N nouveaux posts »** plutôt que d'insérer au-dessus de ce qu'on lit.
- **Virtualisation** au-delà de ~50 éléments ; ordre de focus conservé.
- **État vide** : une phrase utile + **une action** (« Aucun message. *Écrire à quelqu'un* »). **État d'erreur** : cause + **Réessayer**. **Chargement lent** (> 1 s) : texte rassurant ; (> 10 s) : option d'abandon.

### 5.7 Tableaux (administration, classements)
`<table>` sémantique (`<th scope>`), en-tête **collant**, tri annoncé (`aria-sort`), pagination côté serveur, **à 360 px : transformation en liste de cartes** (pas de défilement horizontal du corps), actions de ligne accessibles au clavier, sélection multiple avec compteur et actions groupées.

### 5.8 Notifications (toasts) et messages d'état
Zone vive `role="status"` (information) / `role="alert"` (erreur bloquante) ; **pile limitée** (3 visibles) ; durée ≥ 5 s, pause au survol/focus ; **« Annuler »** pour les actions réversibles ; jamais de toast pour une erreur qui exige une action : alors **message en ligne persistant**.

### 5.9 Recherche
Délai de saisie **200–300 ms**, **annulation** de la requête précédente, états (invite, chargement, aucun résultat avec suggestions, erreur), mise en évidence du terme, historique récent effaçable, `Entrée` lance, `Échap` efface, résultats navigables aux flèches (`combobox` annoté), **ne perd pas** la saisie au retour.

### 5.10 Compositeur de post
Zone qui grandit, compteur en anneau, **brouillon enregistré automatiquement**, collage d'image/code géré, **progression et erreur par fichier**, bouton « Publier » désactivé avec raison (« Écris quelque chose »), **envoi optimiste** avec reprise (« Échec · Réessayer »), prévisualisation, **avertissement avant de quitter** si non publié, détection de secrets avant publication (cf. `devnet-experience` §7.3).

### 5.11 Messagerie
Ancrage du défilement en bas **sauf** si l'utilisateur a remonté (alors pastille « nouveaux messages »), messages en échec avec **Réessayer**, ordre stable, séparateurs de date, zone de saisie qui ne masque pas le dernier message avec le clavier virtuel (`dvh`/`visualViewport`), actions sur appui long (mobile) **et** menu au clavier, annonce des nouveaux messages en `aria-live="polite"`.

### 5.12 Profil, projet, preuves
Hiérarchie claire (identité → preuves → activité), **squelette de l'en-tête**, partage avec aperçu (métadonnées dynamiques — UX-007), états « profil introuvable / privé / suspendu » distincts, éditeur de profil avec **aperçu** et annulation.

### 5.13 Paramètres
Sections groupées avec **navigation latérale (bureau) / liste (mobile)**, recherche dans les paramètres, **sémantique d'enregistrement explicite** (interrupteur = effet immédiat avec confirmation visuelle ; formulaire = bouton « Enregistrer » + état « modifications non enregistrées »), **zone dangereuse** isolée avec confirmation renforcée, chaque réglage décrit en une phrase.

### 5.14 Administration
Densité réglable, tableaux (§5.7), **actions destructrices avec aperçu du nombre d'éléments touchés**, audit visible, états de données périmées, aucune donnée sensible en clair par défaut (voir `devnet-refactor` §15).

### 5.15 Navigation
Élément actif `aria-current="page"`, fil d'Ariane sur les pages profondes, **titre de page unique** (`<title>` et `h1`), bouton Retour qui reste cohérent, **saut de contenu** (« Aller au contenu principal ») en premier élément focalisable, repères `<header>/<nav>/<main>/<aside>/<footer>`, `scroll-margin-top` pour les ancres.

### 5.16 Éditeur de code (Monaco) — UX-019
Chargé **à la demande** (placeholder + poids annoncé), thème qui suit le thème de l'app, **sortie du piège de Tab** : documente et expose le raccourci (Monaco permet d'activer un mode « Tab déplace le focus », ex. `Ctrl+M`) et affiche une **aide visible** ; taille de police réglable ; lecteur d'écran activé ; sur mobile, mode lecture + édition en plein écran.

### 5.17 Médias
Dimensions ou `aspect-ratio` réservés (pas de CLS), **texte alternatif** obligatoire à la publication, chargement paresseux, flou d'aperçu, repli si l'image échoue, visionneuse accessible (flèches, `Échap`, légende, zoom).

### 5.18 États système (pages d'erreur) — UX-005, UX-006
Pour **chaque segment majeur** (fil, profil, projet, messages, groupes, paramètres, admin) : `loading.tsx` **avec squelette de la forme du contenu**, `error.tsx` (cause en clair, **Réessayer**, lien vers l'accueil, identifiant d'incident, **sans stack trace**), `not-found.tsx` spécifique (« Ce profil n'existe pas ou a été supprimé »). Ajoute **`global-error.tsx`**. États **403** (« Tu n'as pas accès à… »), **hors-ligne** (bandeau + actions en file), **maintenance**, **limite atteinte**.

### 5.19 Métadonnées — UX-007
Chaque page : `<title>` unique « Page · DevNet », description, et pour les contenus publics (profil, post, projet, article) **métadonnées dynamiques** (`generateMetadata`) + image de partage. `lang` défini (déjà fait).

---

## 6. Portes de non-régression (le cliquet)

1. Copie `ux-scan.mjs` dans `scripts/` ; ajoute dans `package.json` :
   - `"ux:scan": "node scripts/ux-scan.mjs --json docs/ui/ux-metrics.json --details docs/ui/ux-details.json"`
   - `"ux:check": "node scripts/ux-scan.mjs --check docs/ui/ratchet.json"`
2. **Crée la référence** une seule fois : `node scripts/ux-scan.mjs --baseline docs/ui/ratchet.json` et **commite-la**. Le fichier ne peut être **modifié** qu'avec une **décision écrite** de Laudes (ADR) : le réécrire pour « faire passer » est une violation PR-02.
3. **La CI exécute `npm run ux:check`** à chaque PR (échec = merge impossible), **avant** les tests. À chaque correctif qui améliore une métrique, **resserre la référence** dans la **même PR** (ex. 30 → 18 boutons-icônes sans nom) : le gain est alors protégé.
4. **Cible finale** (à atteindre progressivement, pas en une PR) : `iconButtonsWithoutLabel` 0, `fieldsWithoutLabelAssociation` 0, `buttonsWithoutType` 0, `nonSemanticClickHandlers` 0, `blankLinksWithoutRel` 0, `positiveTabIndex` 0, `tinyTextUses` 0, `hardcodedColors` 0 (hors fichiers de variables), `errorBoundaries`/`notFoundPages`/`loadingBoundaries` couvrant **tous** les segments majeurs, `globalErrorBoundaries` ≥ 1, `pagesWithMetadata` = nombre de pages, `filesOver800Lines` 0.
5. **Tests Playwright à ajouter** (un fichier par thème de défaut) :
   - **clavier** : parcours `Tab` sur chaque route, aucun piège, focus visible (lit le style calculé de l'élément focalisé) ;
   - **axe** sur toutes les routes × 2 thèmes × 2 largeurs ;
   - **cibles ≥ 44 px**, **police ≥ 12 px**, **champs ≥ 16 px**, **pas de débordement à 360 px** ;
   - **mouvement réduit** ;
   - **états** : chaque route affiche son squelette, son erreur simulée, son introuvable ;
   - **formulaires** : erreur → `aria-invalid` + description associée + focus sur le résumé.
6. **Régression visuelle** (captures Playwright) sur les routes P0, 2 thèmes, 2 largeurs, avec seuil de tolérance documenté.
7. **Lighthouse CI** (profil mobile lent) avec les seuils de `devnet-experience` §2.

---

## 7. Registre de défauts (`docs/ui/defects.md`)

Une entrée par défaut. **Modèle** :

```
### UX-008 — Champs sans étiquette associée                    [BLOQUANT] [statut : ouvert]
- Origine : mesure (ux-scan) | plainte de Laudes (LAU-0xx) | audit axe | revue
- Où : app/extensions/page.tsx:112, :140 … (liste complète : docs/ui/ux-details.json)
- Preuve : sortie du scanner (59/115) ; rapport axe `label` ; capture docs/ui/audit/…
- Impact : un lecteur d'écran annonce « champ de saisie » sans nom ; le texte indicatif disparaît à la saisie.
- Règles du contrat : AX-01, FT-02
- Correctif prévu : remplacer par <Field> (§5.2) ; PR par fichier ; métrique 59 → 0.
- Test : e2e « chaque champ a un nom accessible » + axe ; cliquet resserré.
- Avant/Après : captures + mesures.
- Non vérifié : comportement sur Safari iOS.
```
**Statuts** : ouvert → en cours → corrigé (preuve) → **verrouillé** (test + cliquet en CI). Un défaut « corrigé » **sans test ni cliquet** n'est pas terminé.

**Priorisation** : (1) bloquant accessibilité/sécurité, (2) plaintes de Laudes, (3) états manquants, (4) cohérence (échelles, couleurs), (5) parcours clés (inscription, connexion, publier, message, signaler), (6) performance perçue, (7) finition. À gravité égale, **plus l'écran est vu, plus il passe tôt** (connexion, inscription, fil, profil, messagerie).

---

## 8. Ordre de réparation (vagues, tranches verticales)

**Vague 0 — Filet** : scanner, cliquet, registre, état de référence (33 suites, `tsc`, ESLint, build), captures de départ. *Terminé* : `ux:check` en CI, référence commitée.

**Vague 1 — Accessibilité bloquante** (UX-004, 008, 009, 010, 011, 013, 015, 019) : composants **`IconButton`**, **`Field`**, **`Dialog`** ; remplacement domaine par domaine ; focus global unique ; suppression des `tabIndex` positifs et des `autoFocus` abusifs. *Terminé* : axe sans erreur critique/sérieuse sur les routes P0 ; parcours clavier validé.

**Vague 2 — États et robustesse** (UX-005, 006, 007) : squelettes par segment, `error.tsx`/`not-found.tsx`/`global-error.tsx`, métadonnées. *Terminé* : chaque route majeur affiche ses états ; titres uniques.

**Vague 3 — Lisibilité et cohérence** (UX-001, 002, 003) : échelle typographique en variables (plus rien sous 12 px), échelle d'espacement, remplacement des couleurs en dur par les variables (vérifie le contraste de **chaque thème**). **Par composant, jamais par recherche-remplacement global.** *Terminé* : cliquet resserré, captures avant/après validées.

**Vague 4 — Parcours critiques** : inscription/connexion, onboarding, publier, messagerie, signalement : appliquer §5.2, 5.10, 5.11 de bout en bout, avec tests E2E.

**Vague 5 — Performance perçue** (UX-012) : découper les pages géantes en composants et **chargements à la demande** (panneaux lourds, éditeur, graphiques), un fichier à la fois, tests verts à chaque étape ; mesurer le poids avant/après.

**Vague 6 — Finition** : mouvement réduit complet (UX-014), microcopie, états vides, manifeste et thèmes de navigateur (UX-017), préparation de l'i18n (UX-016).

Chaque vague : branche dédiée, PR par domaine, rapport (§10), **validation de Laudes** avant la suivante si un changement visuel notable est impliqué.

---

## 9. Règles de réparation (anti-casse)

- **Avant de modifier un composant** : `grep` de tous ses usages ; lance les tests concernés ; lis le composant en entier.
- **Pas de recherche-remplacement global** sur Tailwind ou les couleurs ; si un codemod est utile, applique-le à un **dossier**, relis le diff **entièrement**, lance tests + captures.
- **Ne change pas le comportement** quand tu répares l'apparence ; si tu dois, **dis-le**.
- **Préserve** les identifiants, `data-testid`, textes utilisés par les 33 suites ; si un test doit changer parce que l'interface a légitimement changé, **explique** pourquoi dans la PR (jamais pour « faire passer »).
- **Ne touche pas** aux migrations ni aux fonctions pures de `lib/` (XP, score, notation…).
- **Découpe des fichiers géants** : extraire sans changer la logique, **un composant par commit**.

---

## 10. Comportement et rapport

**Autonome** pour : audit, mesures, composants partagés, états, accessibilité, tests, documentation. **Arrête-toi et pose une seule question** pour : un changement visuel notable, une décision d'identité, le ton éditorial **s'il est réellement partagé**, la suppression d'une page ou d'une fonction, toute dépendance de plus.

**Interdits** : corriger sans preuve ; baisser un seuil, réécrire `ratchet.json`, désactiver une règle ou un test (PR-02) ; remplacer en masse sans relecture ; `outline-none` sans remplacement ; placeholder en guise d'étiquette ; couleur ou taille en dur ; message d'erreur technique brut ; bouton-icône sans nom ; modale sans Échap ni retour de focus ; livrer sans captures avant/après ; annoncer « accessible » sans avoir fait le parcours clavier et lancé `axe`.

**Rapport de fin de vague** :
```
✅ Fait        : défauts corrigés (IDs) + composants créés/remplacés
🧪 Vérifié     : ux:check, axe, Playwright (clavier, cibles, polices, états), Lighthouse, 33 suites, tsc, lint, build (✅/🔍/⚠️)
📊 Métriques   : avant → après (cliquet) pour chaque indicateur touché
🖼️ Preuves     : captures avant/après (mobile/bureau, clair/sombre)
⚠️ Non vérifié : (ex. lecteur d'écran réel, Safari iOS, appareils bas de gamme)
👉 Suite       : prochaine vague + une seule question pour Laudes
```
**Revue humaine** : le scanner et `axe` détectent environ ce qui est **mesurable** ; la qualité d'une hiérarchie visuelle, d'un texte ou d'un parcours se juge par **captures et essai réel**. Demande à Laudes (ou à un testeur) de faire le **parcours au lecteur d'écran** (NVDA ou VoiceOver) et **sur un vrai téléphone d'entrée de gamme** sur les routes P0.

---

## 11. Lancement

Copie `ux-scan.mjs` dans `scripts/`, ce `SKILL.md` dans les skills du projet, puis donne ce message à l'IA :

> Applique le skill `devnet-ux-repair` (avec `devnet-experience` et `code-excellence`). **Étape 1** : pose-moi UNE question — « quels sont les défauts d'UI/UX qui te gênent le plus ? » — et attends ma réponse. **Étape 2** : copie `ux-scan.mjs` dans `scripts/`, lance l'état de référence (33 suites, `tsc`, ESLint, build), crée `docs/ui/defects.md` avec **mes plaintes** puis les défauts UX-001 à UX-019 (**revérifie chaque mesure**, rien n'est acquis), crée `ratchet.json` et ajoute `ux:check` à la CI. **Étape 3** : commence la **Vague 1** (accessibilité bloquante) avec les composants `IconButton`, `Field` et `Dialog`. Un défaut = un test = un commit. Ne contourne jamais le cliquet. Montre-moi les captures avant/après.
