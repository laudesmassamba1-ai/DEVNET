/** Les deux couleurs de la régie, lues dans le thème : la toile n'a pas de CSS. */
export function cardColors(): { paper: string; ink: string } {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, otherwise: string) => style.getPropertyValue(name).trim() || otherwise;
  return { paper: read("--regie-papier", "white"), ink: read("--regie-encre", "black") };
}
