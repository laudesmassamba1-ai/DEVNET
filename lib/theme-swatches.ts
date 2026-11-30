/**
 * Les trois couleurs qui font un thème — fond de page, texte, accent —
 * relevées dans `globals.css` pour chaque bloc `data-theme`. Une table et
 * pas une lecture calculée : le rail doit montrer les CINQ thèmes à la
 * fois, alors que la page n’en rend qu’un.
 *
 * Ces valeurs sont des échantillons de marque, pas des couleurs d’interface :
 * elles restent hors des composants pour que la règle « aucune couleur en dur »
 * continue de protéger le reste de l’application.
 */
export const THEME_SWATCHES: Record<string, [string, string, string]> = {
  dark: ["#11110E", "#ECE9DF", "#FF7A45"],
  light: ["#FBFAF7", "#16150F", "#C2410C"],
  savane: ["#0F211C", "#F4F1E8", "#20BFA9"],
  "savane-clair": ["#FBFAF3", "#0B1715", "#0A7263"],
  "bleu-nuit": ["#FFFFFF", "#14213D", "#20BFA9"],
};