/**
 * Une vidéo publiable (plus de 3 Mo) vit sur le stockage objet et seule son
 * URL est retenue : on la reconnaît à son extension.
 */
export function isVideoUrl(url: string): boolean {
  return /\.(mp4|webm|ogv|mov|m4v)(?:$|[?#])/i.test(url);
}

/** Le temps de lire : un mot reste 5 s, un long texte jusqu'à 12 s. */
export function readingMs(caption: string, media: boolean): number {
  if (media) return 6000;
  return Math.min(12_000, Math.max(5000, 2500 + caption.trim().length * 55));
}

/** Le geste qui ferme : un glissement vertical franc, pas un frôlement. */
export const CLOSE_SWIPE_PX = 110;
/** Le geste qui change de personne : horizontal, et plus long que haut. */
export const PAGE_SWIPE_PX = 60;
/** Au-delà, c'est un appui maintenu (pause), plus un toucher (page). */
export const HOLD_MS = 260;

/** Le ton d'un statut sans image : tiré de son identifiant, donc stable. */
export function storyTone(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return (hash % 6) + 1;
}

/** Un mot s'affiche en grand, un paragraphe reste lisible. */
export function captionSize(caption: string): "xl" | "l" | "m" | "s" {
  const n = caption.trim().length;
  return n <= 40 ? "xl" : n <= 110 ? "l" : n <= 220 ? "m" : "s";
}
