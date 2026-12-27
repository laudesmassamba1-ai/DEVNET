/** Les couleurs du thème, en valeurs : la toile de la régie n'a pas de CSS. */
export function cardColors(): { paper: string; ink: string } {
  return { paper: solid("var(--regie-papier)", "white"), ink: solid("var(--regie-encre)", "black") };
}

/** `var(--nom)` lu dans le thème courant ; une couleur déjà écrite reste telle quelle. */
export function solid(color: string, otherwise = "black"): string {
  const name = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
  if (!name) return color;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || otherwise;
}
