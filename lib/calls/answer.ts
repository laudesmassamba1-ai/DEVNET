import { native } from "@/lib/native";

/**
 * « Répondre », touché dans la notification.
 *
 * Le choix ne passe jamais par l'adresse de la page : un lien piégé pourrait
 * sinon décrocher, micro ouvert, à la place du membre. Il vient du service
 * worker ou de l'application Android, et ne vaut que pour cet appel.
 */
let wished = "";

export function wishAnswer(callId: string): void {
  wished = callId;
}

export function takeAnswer(callId: string): boolean {
  if ((wished || native()?.repondre() || "") !== callId) return false;
  wished = "";
  return true;
}
