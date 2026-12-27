import type { IconName } from "@/components/Icon";

/**
 * Prise en main de DevNet — le contenu, séparé de la mécanique.
 *
 * Ce fichier ne décrit que **ce qu'on dit et ce qu'on montre**. Le
 * défilement, la surimpression, la navigation entre écrans et la mémoire
 * du passage vivent dans `components/TourOverlay.tsx` et
 * `components/TourProvider.tsx`. Ajouter une étape ne demande donc aucune
 * ligne de logique : une entrée ici, et un `data-tour="…"` sur l'élément
 * visé.
 *
 * Chaque arrêt porte une **route** et, si possible, une **cible** (la
 * valeur d'un attribut `data-tour`). Quand la cible n'existe pas encore
 * sur l'écran — un compte sans projet, une liste vide — la bulle se
 * pose au centre et explique quand même la section : la visite ne casse
 * jamais sur une donnée manquante.
 */

export interface TourSlide {
  icon: IconName;
  eyebrow: string;
  title: string;
  body: string;
}

export interface TourStop {
  id: string;
  /** Écran où se joue l'arrêt. */
  route: string;
  /** Attribut `data-tour` visé. Absent : bulle centrée. */
  target?: string;
  /** Où poser la bulle. `auto` choisit selon la place. */
  placement?: "auto" | "top" | "bottom" | "left" | "right";
  icon: IconName;
  title: string;
  body: string;
}

/** L'intro illustrée — deux écrans avant la visite des vraies pages. */
export const INTRO_SLIDES: TourSlide[] = [
  {
    icon: "compass",
    eyebrow: "Bienvenue",
    title: "Bienvenue sur DevNet",
    body: "Un réseau social pour les développeurs africains. Tu peux publier du texte ou du code, écrire aux autres membres, suivre les cours de Shift180 et travailler sur des projets.",
  },
  {
    icon: "target",
    eyebrow: "Visite",
    title: "On te montre où tout se trouve ?",
    body: "La visite dure environ deux minutes. Tu peux la quitter quand tu veux et la relancer depuis ton profil.",
  },
];

/**
 * Le parcours complet — une station par section.
 *
 * L'ordre suit le trajet naturel : on arrive, on lit le fil, on cherche
 * des gens, on discute, on garde, on se présente, puis on construit.
 */
export const TOUR_STOPS: TourStop[] = [
  {
    id: "nav",
    route: "/feed",
    target: "nav-main",
    placement: "auto",
    icon: "menu",
    title: "Le menu",
    body: "Il est en bas de l'écran sur téléphone, à gauche sur ordinateur.",
  },
  {
    id: "fil",
    route: "/feed",
    target: "feed-scope",
    icon: "feed",
    title: "Le fil",
    body: "« Tout » montre les publications de tout le monde. « Abonnements » montre seulement celles des personnes que tu suis.",
  },
  {
    id: "stories",
    route: "/feed",
    target: "feed-stories",
    icon: "bolt",
    title: "Les stories",
    body: "Elles disparaissent au bout de 24 heures. Touche une photo de profil pour la regarder.",
  },
  {
    id: "composer",
    route: "/feed",
    target: "composer",
    icon: "edit",
    title: "Publier",
    body: "Touche ici pour écrire. Tu peux joindre une photo, une vidéo ou du code.",
  },
  {
    id: "search",
    route: "/search",
    target: "search-input",
    icon: "search",
    title: "La recherche",
    body: "Cherche un membre, une publication ou un #hashtag.",
  },
  {
    id: "search-tabs",
    route: "/search",
    target: "search-tabs",
    placement: "bottom",
    icon: "hash",
    title: "Les onglets",
    body: "Choisis ce que tu cherches : des personnes, des publications ou des tags.",
  },
  {
    id: "groups",
    route: "/groups",
    target: "groups-list",
    icon: "groups",
    title: "Les groupes",
    body: "Des salons pour discuter à plusieurs, par exemple avec ta promo. Tu choisis ceux que tu rejoins.",
  },
  {
    id: "group-new",
    route: "/groups",
    target: "groups-new",
    placement: "auto",
    icon: "plus",
    title: "Créer un groupe",
    body: "Donne-lui un nom, puis invite des membres.",
  },
  {
    id: "messages",
    route: "/messages",
    target: "messages-list",
    icon: "messages",
    title: "Les messages",
    body: "Tes conversations privées. Tu peux envoyer du texte, des photos, des notes vocales et des stickers.",
  },
  {
    id: "signets",
    route: "/signets",
    target: "signets-list",
    icon: "bookmark",
    title: "Les signets",
    body: "Les publications que tu as enregistrées. Personne d'autre ne les voit.",
  },
  {
    id: "profil",
    route: "/profile",
    target: "profile-header",
    icon: "profile",
    title: "Ton profil",
    body: "C'est la page que les autres membres voient.",
  },
  {
    id: "profil-tabs",
    route: "/profile",
    target: "profile-tabs",
    icon: "layers",
    title: "Les onglets du profil",
    body: "Tes publications, tes projets et ta progression. Les réglages sont dans la roue, en haut.",
  },
  {
    id: "projets",
    route: "/projects",
    target: "projects-list",
    icon: "package",
    title: "Les projets",
    body: "Chaque projet contient des fichiers de code et leur historique. Tu peux y inviter d'autres membres.",
  },
  {
    id: "ide",
    route: "/projects",
    target: "projects-new",
    placement: "bottom",
    icon: "code",
    title: "L'éditeur de code",
    body: "Ouvre un projet pour modifier son code et le lancer. Tu n'as rien à installer.",
  },
  {
    id: "communautes",
    route: "/communities",
    target: "communities-list",
    icon: "globe",
    title: "Les communautés",
    body: "Des espaces publics par thème, comme Python ou le web. Rejoins-en une pour voir ses publications.",
  },
  {
    id: "notifications",
    route: "/notifications",
    target: "notifications-list",
    icon: "notifications",
    title: "Les notifications",
    body: "Les réponses, les mentions, les nouveaux abonnés et les défis du jour.",
  },
  {
    id: "bell",
    route: "/feed",
    target: "bell",
    placement: "bottom",
    icon: "notifications",
    title: "La cloche",
    body: "Le chiffre indique tes notifications non lues.",
  },
  {
    id: "fin",
    route: "/feed",
    icon: "check-double",
    title: "C'est tout",
    body: "Tu peux revoir cette visite depuis ton profil, avec « Revoir la visite ».",
  },
];
