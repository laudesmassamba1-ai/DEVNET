/**
 * Les quatre natures de contenu, et la règle qui les nomme.
 *
 * Écrite une fois. Elle sert à la carte (la puce de gouttière), au filtre
 * du panneau (les quatre carreaux) et à la grille d'activité (la couleur
 * du jour). Écrite trois fois, elle divergerait trois fois — et le
 * lecteur verrait un carreau « code » qui n'allume rien.
 *
 * L'ordre des tests est la règle : un projet d'abord, parce qu'un dépôt
 * publié contient du code et reste un projet ; le code avant le lien,
 * parce qu'une trouvaille peut citer un extrait.
 */
export type Nature = "code" | "projet" | "trouvaille" | "texte";

/** Les quatre natures, dans l'ordre de la charte. */
export const NATURES: { value: Nature; label: string }[] = [
  { value: "code", label: "Code" },
  { value: "projet", label: "Projet" },
  { value: "trouvaille", label: "Trouvaille" },
  { value: "texte", label: "Texte" },
];

/** Ce qui s'exécute, ce qui se construit, ce qu'on a découvert, ce qui se dit. */
export function natureDe(
  /* Les champs sont optionnels et peuvent être null : une publication
     sans code n'est pas une publication dont le code est inconnu. La
     règle doit lire aussi bien une carte jointe qu'une ligne brute de la
     table, sans qu'on recopie les colonnes dans un type parallèle. */
  post: {
    has_code?: boolean | null;
    code?: string | null;
    diff?: string | null;
    output?: string | null;
    link_url?: string | null;
  },
  aUnProjet = false,
): Nature {
  if (aUnProjet) return "projet";
  if (post.has_code || post.code || post.diff || post.output) return "code";
  if (post.link_url) return "trouvaille";
  return "texte";
}
