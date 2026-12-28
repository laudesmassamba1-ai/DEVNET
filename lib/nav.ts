import type { IconName } from "@/components/Icon";

/**
 * L'arborescence de DevNet.
 *
 * Le problème : 37 routes, et une colonne qui essayait de toutes les
 * nommer. Onze entrées de navigation, dont « Découvrir » qui n'ouvrait
 * rien de différent du fil. Une colonne qui liste des pages est une
 * colonne qui n'a pas de pensée.
 *
 * La règle retenue : **le rail porte des intentions, pas des pages.**
 * Ce qu'on vient faire, pas ce qui existe. Tout le reste s'emboîte —
 * dans la page, à l'étage d'en dessous.
 *
 *   Niveau 1 · le rail         cinq intentions + la porte d'écriture
 *   Niveau 2 · les onglets     les sections d'une intention
 *   Niveau 3 · dans la page    des sections qui s'ouvrent, des boutons
 *   Le chrome · barre du haut  recherche, cloche, compte
 *
 * Où sont passées les onze entrées :
 *
 *   Découvrir     → retirée : la page répétait le fil sous un autre nom.
 *   Signets       → Profil · Signets
 *   Paramètres    → Profil · Paramètres
 *   Notifications → la cloche de la barre du haut, qui ouvre un panneau.
 *   Aide          → le menu du compte
 *   Recherche     → le champ de la barre du haut
 *   Communautés   → Cercles · Communautés
 *   Projets       → Code · Projets
 *   Admin, Modération → le menu du compte, si le rôle les ouvre
 *
 * Un onglet de niveau 2 ne nomme jamais un sous-dossier : il nomme une
 * section qu'on comprend sans l'avoir ouverte.
 */

export type NavTab = {
  href: string;
  label: string;
  /** Routes qui rallument cet onglet, sous-pages comprises. */
  match?: string[];
};

export type NavNode = {
  href: string;
  label: string;
  icon: IconName;
  /** Index monospace, pendu dans la marge de titre. Seul un nœud du rail
      en a un : le groupe du compte n'est pas dans la tranche. */
  n?: string;
  /** Absent quand l'intention n'a qu'une vue — c'est le cas le plus rare. */
  tabs?: NavTab[];
  /** Compteur réel uniquement ; `undefined` ne dessine rien. */
  countKey?: "message" | "unread";
};

export const RAIL: NavNode[] = [
  {
    href: "/feed",
    label: "Fil",
    icon: "feed",
    n: "01",
    tabs: [
      { href: "/feed", label: "Pour toi", match: ["/feed"] },
      { href: "/feed?tri=annonces", label: "Annonces" },
      { href: "/feed?tri=suivis", label: "Suivis" },
      { href: "/feed?tri=populaire", label: "Populaire" },
      { href: "/feed?tri=recents", label: "Récents" },
    ],
  },
  {
    href: "/github",
    label: "Code",
    icon: "fork",
    n: "02",
    tabs: [
      { href: "/github", label: "Dépôts", match: ["/github", "/ide", "/preview-code"] },
      { href: "/projects", label: "Projets", match: ["/projects"] },
    ],
  },
  {
    href: "/groups",
    label: "Cercles",
    icon: "groups",
    n: "03",
    tabs: [
      { href: "/groups", label: "Groupes", match: ["/groups"] },
      { href: "/communities", label: "Communautés", match: ["/communities"] },
    ],
  },
  {
    href: "/messages",
    label: "Messages",
    icon: "messages",
    n: "04",
    countKey: "message",
  },
];

/**
 * Le groupe du compte — Profil, Signets, Paramètres. Il n'a **pas** de
 * place dans la tranche : l'avatar, en haut de la barre et en bas de la
 * tranche, y mène déjà. Ce nœud n'existe que pour que ses trois pages
 * conservent leur barre de niveau 2.
 */
const COMPTES: NavNode = {
  href: "/profile",
  label: "Profil",
  icon: "profile",
  tabs: [
    { href: "/profile", label: "Profil", match: ["/profile", "/u"] },
    { href: "/signets", label: "Signets", match: ["/signets"] },
    { href: "/settings", label: "Paramètres", match: ["/settings"] },
  ],
};

/** Le menu du compte : ce qui ne mérite pas une place dans le rail. */
export type AccountEntry = {
  href?: string;
  label: string;
  icon: IconName;
  /** Réservé à un rôle ; sinon l'entrée n'existe pas. */
  role?: "admin" | "moderateur";
  /** Une action plutôt qu'un lien. */
  action?: "signOut";
};

/**
 * Le groupe du bas de la tranche : ce qui attend, ce qu'on a gardé.
 *
 * Ces deux entrées ne sont pas des intentions — on ne vient pas « faire
 * des notifications ». Elles pendent sous un vide de 40 px, comme sur
 * l'écran de référence, parce qu'elles signalent un état et ne décrivent
 * pas une destination.
 */
export const UTILITAIRES: { href: string; label: string; icon: IconName; countKey?: "notification" }[] = [
  { href: "/notifications", label: "Notifications", icon: "notifications", countKey: "notification" },
  { href: "/signets", label: "Signets", icon: "bookmark" },
  { href: "/settings", label: "Paramètres", icon: "settings" },
];

export const COMPTE: AccountEntry[] = [
  { href: "/profile", label: "Profil", icon: "profile" },
  { href: "/signets", label: "Signets", icon: "bookmark" },
  { href: "/settings", label: "Paramètres", icon: "settings" },
  { href: "/aide", label: "Aide", icon: "help" },
  { href: "/admin", label: "Console", icon: "shield", role: "admin" },
  { href: "/moderation", label: "Modération", icon: "flag", role: "moderateur" },
  { action: "signOut", label: "Déconnexion", icon: "logout" },
];

/** Le chemin sans la chaîne de requête ni les sous-pages profondes. */
export function chemin(pathname: string): string {
  return pathname.split("?")[0];
}

/**
 * La destination du rail qui s'allume. Une sous-page rallume son
 * intention : `/ide/mon-projet` éclaire « Code », pas « Profil ».
 */
export function destinationActive(pathname: string): NavNode | undefined {
  const p = chemin(pathname);
  const couvre = (node: NavNode) => {
    const base = node.href;
    return p === base || p.startsWith(`${base}/`) ||
      (node.tabs ?? []).some((t) => (t.match ?? [t.href]).some((m) => {
        const cible = chemin(m);
        return p === cible || p.startsWith(`${cible}/`);
      }));
  };
  return RAIL.find(couvre) ?? (couvre(COMPTES) ? COMPTES : undefined);
}

/**
 * L'onglet de niveau 2 retenu, le cas échéant.
 *
 * Le fil a cinq vues dans une même route : sans lire la requête,
 * « Populaire », « Suivis » et « Récents » renvoyaient tous vers
 * « Mixte » allumé. Le paramètre est optionnel pour les autres
 * intentions, qui n'ont que des chemins.
 */
export function ongletActif(
  node: NavNode | undefined,
  pathname: string,
  search = "",
): NavTab | undefined {
  if (!node?.tabs) return undefined;
  const p = chemin(pathname);

  if (node.href === "/feed" && (p === "/feed" || p === "/")) {
    const tri = new URLSearchParams(search).get("tri") ?? "mixte";
    return node.tabs.find((tab) => {
      const query = tab.href.split("?")[1] ?? "";
      return (new URLSearchParams(query).get("tri") ?? "mixte") === tri;
    });
  }

  return node.tabs.find((t) =>
    (t.match ?? [t.href]).some((m) => {
      const cible = chemin(m);
      return p === cible || p.startsWith(`${cible}/`);
    }),
  );
}
