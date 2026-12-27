/**
 * La banque de questions des examens. Serveur seulement : une réponse envoyée
 * au navigateur ne vaut plus rien. La bonne réponse est toujours la première
 * ici ; elle est mélangée au tirage.
 */
export type Question = { id: string; day: number; text: string; code?: string; choices: [string, string, string, string] };

const q = (day: number, text: string, choices: Question["choices"], code?: string) => ({ day, text, choices, ...(code ? { code } : {}) });

const BANK: Omit<Question, "id">[] = [
  /* Mois 1 : web, HTML, CSS, Git, premiers pas en JavaScript */
  q(1, "Tu ouvres une adresse et le serveur répond `404`. Que s'est-il passé ?", ["Le serveur a répondu, mais cette page n'existe pas", "Le serveur est éteint ou il ne répond plus du tout", "Ta connexion est coupée", "La page s'est chargée sans ses images"]),
  q(1, "À quoi sert le DNS ?", ["À trouver l'adresse IP d'un nom de domaine", "À chiffrer les pages entre le site et le visiteur", "À stocker les cookies", "À mettre le HTML en forme"]),
  q(3, "Une page passe de `<h1>` à `<h4>`. Quel est le problème ?", ["Le plan de la page a un trou pour un lecteur d'écran", "Le navigateur refuse la page", "Le `<h4>` devient invisible", "Aucun, seule compte la taille des titres à l'écran"]),
  q(4, "Quel texte `alt` convient à la photo d'un produit en vente ?", ["« Sac en raphia rouge, anse courte »", "« image »", "« IMG_2041.jpg »", "« Cliquez ici pour voir l'image du produit »"]),
  q(4, "Pourquoi donner `width` et `height` à une image ?", ["Pour que la page garde sa place et ne saute pas", "Pour que le fichier pèse moins lourd sur le réseau", "Pour que `alt` soit lu", "Pour qu'elle s'affiche en couleur"]),
  q(5, "Comment relier une étiquette à son champ ?", ["`<label for=\"x\">` et `id=\"x\"` sur le champ", "`<label name=\"x\">` et `name=\"x\"` sur le champ", "En les écrivant sur la même ligne", "Avec `placeholder=\"x\"`"]),
  q(6, "Combien d'éléments `<main>` visibles dans une page ?", ["Un seul", "Un par section", "Autant que d'articles", "Aucun, il est réservé aux applications"]),
  q(8, "Quelle couleur prend ce paragraphe ?", ["Vert", "Rouge", "Bleu", "Noir"], "p { color: red; }\n.info { color: blue; }\n#note { color: green; }\n\n<p id=\"note\" class=\"info\">Bonjour</p>"),
  q(9, "La base vaut `16px`. Que vaut `1.5rem` dans un élément dont la police est de `20px` ?", ["24px", "30px", "15px", "20px"]),
  q(10, "Quelle largeur occupe cette boîte à l'écran ?", ["200px", "220px", "244px", "224px"], "* { box-sizing: border-box; }\n.boite { width: 200px; padding: 20px; border: 2px solid; }"),
  q(11, "Où se place un élément en `position: absolute; top: 0` ?", ["En haut de son plus proche ancêtre positionné", "Toujours en haut de l'écran, même si la page défile", "En haut de son parent, quel qu'il soit", "À sa place normale, décalé de zéro"]),
  q(12, "Dans un conteneur `display: flex` en ligne, que règle `align-items: center` ?", ["L'alignement en hauteur", "L'alignement en largeur", "L'espace entre les éléments", "Le retour à la ligne"]),
  q(13, "Que fait `repeat(auto-fill, minmax(200px, 1fr))` ?", ["Autant de colonnes d'au moins 200px que la place le permet", "Exactement 200 colonnes égales, quelle que soit la largeur de l'écran", "Une colonne de 200px puis une colonne libre", "Des colonnes de 200px au maximum"]),
  q(15, "Tu écris « mobile d'abord ». Quelle condition ajoute la version large ?", ["`@media (min-width: 48em)`", "`@media (max-width: 48em)`", "`@media (mobile: false)`", "`@media print`"]),
  q(16, "Quelle propriété s'anime sans refaire la mise en page ?", ["`transform`", "`width`", "`margin-top`", "`font-size`"]),
  q(19, "Tu as modifié `a.css` et `b.css`. Seul `a.css` est passé par `git add`. Que contient le commit ?", ["Seulement `a.css`", "Les deux fichiers", "Seulement `b.css`", "Rien, il faut ajouter les deux"]),
  q(20, "Un mot de passe est parti dans un commit public. Que faire d'abord ?", ["Le changer là où il sert", "Supprimer le fichier et refaire un commit", "Ajouter le fichier à `.gitignore`", "Renommer le dépôt"]),
  q(24, "Que vaut `0 ?? 18` ?", ["`0`", "`18`", "`null`", "`true`"]),

  /* Mois 2 : JavaScript, DOM, débuts de React */
  q(31, "Qu'affiche ce code ?", ["`1` puis `2`", "`1` puis `1`", "`0` puis `1`", "Une erreur : `n` est inconnu"], "function creer() {\n  let n = 0;\n  return () => { n += 1; return n; };\n}\nconst f = creer();\nconsole.log(f());\nconsole.log(f());"),
  q(32, "Pourquoi `const f = () => { nom: 'Awa' }` rend-il `undefined` ?", ["Les accolades sont lues comme un bloc, pas comme un objet", "Une fonction fléchée ne peut jamais rendre d'objet, seulement un nombre", "`nom` est un mot réservé", "Il manque un point-virgule"]),
  q(33, "Quelle méthode modifie le tableau de départ ?", ["`sort`", "`map`", "`filter`", "`slice`"]),
  q(33, "Que rend `[5, 12, 100].sort()` ?", ["`[100, 12, 5]`", "`[5, 12, 100]`", "`[100, 5, 12]`", "Une erreur"]),
  q(35, "Que vaut `ville` ?", ["`\"Oyo\"`", "`undefined`", "`null`", "Une erreur"], "const { adresse: { ville = \"Oyo\" } = {} } = { nom: \"Awa\" };"),
  q(36, "Après `const b = { ...a }`, tu changes `b.adresse.ville`. Que devient `a` ?", ["`a.adresse.ville` change aussi", "Rien ne change dans `a`", "`a.adresse` disparaît", "Une erreur est levée"]),
  q(38, "Dans quel ordre s'affichent les lettres ?", ["A, C, B", "A, B, C", "B, A, C", "C, A, B"], "console.log(\"A\");\nPromise.resolve().then(() => console.log(\"B\"));\nconsole.log(\"C\");"),
  q(39, "Deux requêtes indépendantes prennent 1 s chacune. Combien dure `await Promise.all([a(), b()])` ?", ["Environ 1 s", "Environ 2 s", "0 s", "Cela dépend de leur ordre"]),
  q(39, "Où rattraper l'échec d'un `await` ?", ["Dans un `try … catch` autour", "Dans un `if` juste après", "Dans `finally` seulement", "Nulle part, `await` n'échoue pas"]),
  q(40, "Quand le bloc `finally` s'exécute-t-il ?", ["Dans tous les cas, erreur ou non", "Seulement après une erreur", "Seulement si tout se passe bien jusqu'au bout", "Seulement s'il n'y a pas de `return`"]),
  q(46, "Un pseudo vient d'un membre. Comment l'afficher sans risque ?", ["`el.textContent = pseudo`", "`el.innerHTML = pseudo`", "`el.outerHTML = pseudo`", "`document.write(pseudo)`"]),
  q(47, "Pourquoi écouter les clics sur la liste plutôt que sur chaque ligne ?", ["Les lignes ajoutées plus tard répondent aussi", "Les lignes d'une liste ne reçoivent pas de clics", "Le clic est plus précis", "Cela évite `preventDefault`"]),
  q(47, "Que fait `event.preventDefault()` à l'envoi d'un formulaire ?", ["Il empêche la page de se recharger", "Il vide les champs", "Il valide les champs et affiche leurs erreurs", "Il arrête tous les écouteurs"]),
  q(49, "Que rend `localStorage.getItem(\"absent\")` ?", ["`null`", "`undefined`", "`\"\"`", "Une erreur"]),
  q(50, "Le serveur répond `500`. Que fait `fetch` ?", ["Il réussit, avec `ok` à `false`", "Il lève une erreur que `catch` reçoit", "Il réessaie tout seul", "Il rend `null`"]),
  q(57, "Quelle est la meilleure `key` pour une liste que l'on trie ?", ["L'identifiant de l'élément", "Sa position dans la liste", "`Math.random()`", "Le mot « key »"]),
  q(58, "Un composant reçoit `valeur` en prop et doit la changer. Que fait-il ?", ["Il appelle une fonction reçue du parent", "Il écrit `valeur = 2`", "Il modifie `props.valeur`, React suivra tout seul", "Il recharge la page"]),
  q(59, "`n` vaut 0. Que vaut-il après ce clic ?", ["1", "2", "0", "3"], "onClick={() => {\n  setN(n + 1);\n  setN(n + 1);\n}}"),

  /* Mois 3 : React avancé, projets d'interface */
  q(61, "Pourquoi une variable ordinaire ne met-elle pas l'écran à jour ?", ["React ne sait pas qu'elle a changé", "Elle est en lecture seule", "Le JSX ne sait pas lire les variables ordinaires", "Elle est effacée par le navigateur"]),
  q(62, "Quand s'exécute un effet dont le tableau de dépendances est vide ?", ["Après le premier affichage", "À chaque affichage", "Avant le premier affichage", "Jamais"]),
  q(62, "Un effet pose un `setInterval`. Que doit-il rendre ?", ["Une fonction qui appelle `clearInterval`", "L'identifiant du minuteur, pour que React l'arrête", "`null`", "Une promesse"]),
  q(68, "Pour prévenir une course entre deux recherches, que fait-on ?", ["On ignore la réponse de la recherche précédente", "On envoie les deux en double", "On retire le tableau de dépendances de l'effet", "On attend une seconde avant d'afficher"]),
  q(67, "Quel nom est valable pour un hook que tu écris ?", ["`useCompteur`", "`compteurHook`", "`getCompteur`", "`HookCompteur`"]),
  q(61, "Où ne faut-il jamais appeler un hook ?", ["Dans un `if`", "En haut du composant", "Dans un autre hook", "Avant le `return`"]),
  q(66, "À quoi sert `<Link>` plutôt que `<a>` dans une application React ?", ["À changer de page sans tout recharger", "À ouvrir un nouvel onglet", "À charger plus d'images", "À empêcher le retour à la page précédente"]),
  q(87, "Deux composants voisins partagent une donnée. Où la mettre ?", ["Dans leur parent commun", "Dans chacun des deux", "Dans le plus grand", "Dans le CSS"]),
  q(67, "Quand un contexte est-il un bon choix ?", ["Pour une valeur lue à de nombreux niveaux", "Pour toute prop passée une seule fois à un enfant", "Pour remplacer `useState`", "Pour appeler une API"]),
  q(87, "Dans un réducteur, que doit rendre chaque action ?", ["Un nouvel état", "L'état modifié sur place", "Une promesse", "Un composant"]),
  q(77, "Un formulaire de connexion échoue. Quel message choisir ?", ["« E-mail ou mot de passe incorrect »", "« Cet e-mail n'existe pas »", "« Mot de passe faux pour ce compte »", "« Erreur 401 »"]),
  q(65, "Où afficher l'erreur d'un champ ?", ["Près du champ, reliée par `aria-describedby`", "Dans la console", "En haut de la page, sans rien d'autre", "Dans une fenêtre qui bloque tout l'écran jusqu'au clic"]),
  q(77, "Pendant l'envoi d'un formulaire, que faire du bouton ?", ["Le désactiver pour éviter un double envoi", "Le cacher définitivement", "Le laisser actif pour pouvoir recommencer", "Recharger la page"]),
  q(81, "Quel calcul mérite d'être un état à part ?", ["Aucun, s'il se déduit d'un autre état", "Le nombre de tâches faites", "Le total d'un panier", "La liste filtrée"]),
  q(68, "Une donnée arrive du réseau. Quels états d'écran prévoir ?", ["Attente, erreur, vide et rempli", "Rempli seulement", "Attente et rempli", "Erreur et rempli"]),
  q(70, "À quoi sert `useMemo` ?", ["À ne pas refaire un calcul coûteux sans raison", "À garder une valeur après la fermeture de la page", "À lancer un effet", "À partager un état"]),
  q(84, "Pourquoi garder les filtres d'un tableau dans l'adresse de la page ?", ["Le lien partagé rouvre la même vue", "Les filtres deviennent secrets", "Le tableau se trie plus vite", "React l'exige"]),
  q(89, "Que teste-t-on d'abord dans un composant ?", ["Ce que la personne voit et fait", "Le nom des variables", "Le nombre d'affichages", "La couleur exacte de chaque bouton"]),

  /* Mois 4 : Node, Express, comptes */
  q(91, "Qu'est-ce que Node.js ?", ["Un programme qui exécute du JavaScript hors du navigateur", "Une bibliothèque pour dessiner des interfaces web", "Une base de données", "Un remplaçant du HTML"]),
  q(91, "Où ranger une clé secrète d'un serveur ?", ["Dans une variable d'environnement", "Dans le code, en commentaire", "Dans le README", "Dans le JavaScript de la page"]),
  q(95, "Dans Express, que fait un middleware qui n'appelle ni `next()` ni une réponse ?", ["La requête reste sans réponse", "Express passe au suivant", "Express répond 200", "Le serveur redémarre"]),
  q(99, "Où placer le middleware qui gère les erreurs ?", ["Après toutes les routes", "Avant toutes les routes", "Dans chaque route", "Dans `package.json`"]),
  q(96, "Quel statut rendre après la création d'une ressource ?", ["`201`", "`200`", "`204`", "`301`"]),
  q(96, "Quelle route supprime l'article 7 ?", ["`DELETE /articles/7`", "`GET /articles/7/supprimer`", "`POST /supprimer?id=7`", "`PATCH /articles`"]),
  q(100, "Un client envoie un champ invalide. Quel statut rendre ?", ["`400`", "`500`", "`200`", "`404`"]),
  q(100, "Pourquoi valider sur le serveur si le formulaire valide déjà ?", ["Une requête peut arriver sans passer par le formulaire", "Pour afficher les erreurs plus vite", "Le navigateur ne sait pas valider un formulaire tout seul", "Pour économiser de la mémoire"]),
  q(104, "Comment garder un mot de passe ?", ["Haché avec un sel, par une fonction lente", "Chiffré avec une clé gardée sur le serveur", "En clair, dans une base privée", "Haché avec MD5"]),
  q(101, "Que garantit la signature d'un JWT ?", ["Que son contenu n'a pas été modifié", "Que son contenu est illisible pour les autres", "Qu'il n'expire jamais", "Que la personne est connectée"]),
  q(107, "Quelle option de cookie empêche JavaScript de le lire ?", ["`HttpOnly`", "`Secure`", "`SameSite`", "`Max-Age`"]),
  q(105, "Une personne connectée demande une page interdite à son rôle. Quel statut ?", ["`403`", "`401`", "`404`", "`500`"]),
  q(102, "Que veut dire `401` ?", ["Il faut d'abord prouver qui on est", "L'accès est interdit à ce rôle", "La ressource a disparu", "Le serveur est en panne"]),
  q(110, "À quoi sert une limite d'essais sur la connexion ?", ["À freiner ceux qui devinent les mots de passe", "À accélérer la page", "À obliger chacun à choisir un mot de passe plus long", "À éviter les doublons de comptes"]),
  q(107, "À la déconnexion, une session gardée côté serveur permet de…", ["la couper tout de suite", "garder l'accès une heure", "changer le mot de passe", "éviter les cookies"]),
  q(109, "« Mot de passe oublié » : que répondre pour un e-mail inconnu ?", ["La même chose que pour un e-mail connu", "« Ce compte n'existe pas, vérifie l'adresse »", "Une erreur 404", "Rien du tout"]),
  q(109, "Quelle durée donner à un lien de réinitialisation ?", ["Courte, et valable une seule fois", "Illimitée", "Un an", "Valable jusqu'à la prochaine connexion"]),
  q(120, "Que ne faut-il jamais écrire dans les journaux du serveur ?", ["Les mots de passe et les jetons", "Les statuts des réponses", "La durée des requêtes", "Les routes appelées"]),

  /* Mois 5 : MongoDB, application complète, tests */
  q(121, "Dans MongoDB, qu'est-ce qu'une collection ?", ["Un ensemble de documents", "Une ligne de tableau", "Un serveur", "Une copie de sauvegarde"]),
  q(123, "Que fait `updateOne({ _id }, { $set: { nom } })` ?", ["Il change `nom` et garde le reste", "Il remplace tout le document", "Il crée une collection", "Il efface les autres champs"]),
  q(122, "Quel filtre trouve les prix entre 100 et 500 compris ?", ["`{ prix: { $gte: 100, $lte: 500 } }`", "`{ prix: [100, 500] }`", "`{ prix: { $in: [100, 500] } }`", "`{ prix: \"100-500\" }`"]),
  q(129, "À quoi sert un index ?", ["À trouver des documents sans tout parcourir", "À chiffrer la collection", "À ranger les documents du plus petit au plus grand", "À éviter les sauvegardes"]),
  q(127, "Comment garantir qu'un e-mail ne serve qu'une fois ?", ["Un index unique sur `email`", "Un `find` avant chaque `insert`", "Un champ `required`", "Un tri sur `email`"]),
  q(126, "Un article a dix commentaires au plus, toujours lus avec lui. Où les mettre ?", ["Dans le document de l'article", "Dans une autre base", "Dans un fichier", "Dans l'index"]),
  q(122, "Que rend `findOne` quand rien ne correspond ?", ["`null`", "`[]`", "`undefined`", "Une erreur"]),
  q(123, "Deux achats du dernier article arrivent ensemble. Que faire ?", ["Vérifier et diminuer le stock en une seule opération", "Lire le stock, puis l'écrire", "Attendre une seconde entre les deux achats, puis recommencer", "Refuser les deux"]),
  q(124, "Dans une agrégation, pourquoi placer `$match` en premier ?", ["Les étapes suivantes traitent moins de documents", "C'est obligatoire, sinon la requête échoue", "Pour trier le résultat", "Pour relier deux collections"]),
  q(139, "Une requête veut modifier l'article 7. Que vérifie le serveur ?", ["Que l'article appartient à la personne connectée", "Que le bouton était visible", "Que l'article a un titre et un texte assez longs", "Que l'adresse contient 7"]),
  q(136, "Qui décide à qui appartient un nouvel article ?", ["Le serveur, d'après la session", "La page, dans le champ `auteur` qu'elle envoie", "Le premier qui l'ouvre", "Le navigateur"]),
  q(131, "Le site et l'API sont sur deux domaines. Que règle CORS ?", ["Quels sites peuvent lire les réponses de l'API", "Quelles personnes peuvent se connecter à l'API", "Le chiffrement des échanges", "La taille des réponses"]),
  q(140, "Que vérifie un test de bout en bout ?", ["Un parcours complet, comme une personne", "Une seule fonction, isolée du reste du code", "La forme du code", "La vitesse du serveur"]),
  q(140, "Un test échoue une fois sur dix sans changement du code. Que faire ?", ["Chercher ce qu'il n'attend pas et le corriger", "Le relancer jusqu'à ce qu'il passe trois fois de suite", "Le supprimer", "Allonger toutes les attentes"]),
  q(149, "Un bogue est corrigé. Que laisser derrière soi ?", ["Un test qui échouait avant la correction", "Un commentaire « ne pas toucher » dans le code", "Une copie de l'ancien code", "Rien"]),
  q(143, "Comment savoir qu'un message vient bien du service de paiement ?", ["En vérifiant sa signature", "En lisant son adresse d'envoi", "En regardant le montant", "En attendant un second message"]),
  q(142, "Pourquoi une clé d'idempotence sur un paiement ?", ["Pour qu'un double envoi ne débite qu'une fois", "Pour chiffrer le numéro de carte de l'acheteur", "Pour accélérer le paiement", "Pour rembourser plus vite"]),
  q(141, "Dans quelle unité garder un prix ?", ["En entier, dans la plus petite unité de la monnaie", "En nombre à virgule, arrondi à l'affichage seulement", "En texte avec la devise", "En pourcentage"]),

  /* Mois 6 : sécurité, boutique, mise en ligne */
  q(151, "Quelle est la première question d'une analyse de risque ?", ["Que veut-on protéger, et de qui ?", "Quel antivirus choisir ?", "Combien de pages a le site ?", "Quel langage de programmation est le plus sûr ?"]),
  q(153, "Quel code laisse passer une injection ?", ["`\"SELECT … WHERE nom = '\" + nom + \"'\"`", "`query(\"… WHERE nom = $1\", [nom])`", "`el.textContent = nom`", "`Number(req.params.id)`"]),
  q(152, "Un membre publie `<script>…</script>` et il s'exécute chez les autres. Quel nom ?", ["XSS", "CSRF", "DDoS", "CORS"]),
  q(153, "Un membre choisit la colonne de tri. Comment l'utiliser dans une requête SQL ?", ["En la comparant à une liste autorisée", "En la collant telle quelle", "En la mettant entre guillemets", "En la passant en majuscules"]),
  q(154, "Que limite une politique `Content-Security-Policy` ?", ["D'où la page peut charger et exécuter du code", "Le nombre de visiteurs qui ouvrent la page en même temps", "La taille des images", "Qui peut se connecter"]),
  q(151, "Un membre change `/factures/12` en `/factures/13` et voit celle d'un autre. Que manquait-il ?", ["La vérification du propriétaire sur le serveur", "Un identifiant plus long et tiré au hasard", "Le HTTPS", "Un bouton caché"]),
  q(155, "Que fait `npm audit` ?", ["Il signale les dépendances aux failles connues", "Il corrige ton code", "Il chiffre les secrets rangés dans le projet", "Il mesure la vitesse"]),
  q(159, "À l'envoi du code, les tests échouent dans la CI. Que se passe-t-il ?", ["La mise en ligne n'a pas lieu", "Elle a lieu sans les tests", "Le code est effacé", "Le site passe hors ligne"]),
  q(165, "La page envoie le prix du panier au serveur. Que fait le serveur ?", ["Il recalcule avec ses propres prix", "Il l'utilise tel quel", "Il l'arrondit", "Il demande confirmation à la page"]),
  q(163, "Un panier abandonné garde le dernier article réservé. Que prévoir ?", ["Une réservation qui expire", "Une seconde réservation", "Un stock négatif", "Un e-mail au fournisseur"]),
  q(156, "Pourquoi séparer les clés d'essai et celles de production ?", ["Un essai ne peut pas toucher aux vraies données", "Une clé utilisée trop souvent finit par expirer", "Le site se charge plus vite", "Git refuse les clés identiques"]),
  q(158, "Comment savoir qu'une sauvegarde est bonne ?", ["En la restaurant pour de vrai", "En regardant sa date", "En regardant sa taille", "En la copiant deux fois"]),
  q(175, "Quelle mesure dit en combien de temps le plus grand élément s'affiche ?", ["LCP", "CLS", "INP", "DNS"]),
  q(175, "Que mesure le CLS ?", ["Les déplacements imprévus de la page", "Le temps de réponse au clic", "Le poids total des images de la page", "Le nombre de requêtes"]),
  q(175, "Une image de 4 Mo ralentit la page. Quel premier geste ?", ["La réduire à la taille affichée, dans un format moderne", "L'envoyer deux fois, en petit puis en grand format", "Retirer son `alt`", "La mettre dans le JavaScript"]),
  q(170, "Comment vérifier vite qu'une page s'utilise sans souris ?", ["La parcourir avec la touche Tab", "La lire à voix haute", "L'imprimer", "Changer de navigateur"]),
  q(160, "Une mise en ligne casse le site. Quel premier geste ?", ["Revenir à la version précédente", "Corriger directement en production", "Attendre les plaintes", "Vider le cache des visiteurs"]),
  q(177, "Que doit dire un bon README ?", ["À quoi sert le projet et comment le lancer", "L'historique de chaque commit, du premier au dernier", "Les mots de passe d'essai en production", "La liste de tous les fichiers"]),
];

const count = new Map<number, number>();
/** Chaque question a un nom stable : `m1-1`, `m1-2`… */
export const QUESTIONS: Question[] = BANK.map((one) => {
  const month = Math.ceil(one.day / 30);
  const n = (count.get(month) ?? 0) + 1;
  count.set(month, n);
  return { ...one, id: `m${month}-${n}` };
});
