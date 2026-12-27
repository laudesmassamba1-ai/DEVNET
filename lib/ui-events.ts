export const OPEN_POST_COMPOSER_EVENT = "devnet:open-post-composer";
/** Ouvre la feuille « Nouvelle conversation » depuis une commande globale. */
export const OPEN_NEW_MESSAGE_EVENT = "devnet:open-new-message";

/**
 * Ouvre le composeur du fil avec un texte déjà posé, d'où qu'on vienne.
 * Sur le fil, l'événement suffit ; ailleurs, l'adresse le porte.
 */
export function composePost(text: string, go: (href: string) => void): void {
  if (window.location.pathname === "/feed") {
    window.dispatchEvent(new CustomEvent(OPEN_POST_COMPOSER_EVENT, { detail: { text } }));
  } else go(`/feed?compose=1&texte=${encodeURIComponent(text)}`);
}
