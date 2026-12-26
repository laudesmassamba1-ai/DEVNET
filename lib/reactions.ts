/** Réactions possibles sur une publication — seule source UI de vérité.
 *
 *  La base stocke l'emoji (contrainte de la migration 016) ; l'écran colle
 *  un sticker : un mot, une teinte (`--av-1…6`), une inclinaison. Le
 *  libellé reste la vérité pour l'accessibilité (`aria-label`). */
export const POST_REACTIONS = [
  { emoji: "\u{1F525}", label: "Ça chauffe", word: "ça chauffe", tone: 6, tilt: -4 },
  { emoji: "\u{2764}\u{FE0F}", label: "J'adore", word: "j'adore", tone: 3, tilt: 3 },
  { emoji: "\u{1F44D}", label: "Validé", word: "validé", tone: 1, tilt: -2 },
  { emoji: "\u{1F602}", label: "Mort de rire", word: "mdr", tone: 4, tilt: 5 },
  { emoji: "\u{1F62E}", label: "Surpris", word: "attends quoi", tone: 2, tilt: -3 },
  { emoji: "\u{1F622}", label: "Compatir", word: "courage", tone: 5, tilt: 2 },
] as const;

export type PostReaction = (typeof POST_REACTIONS)[number]["emoji"];

/** Le sticker d'une réaction enregistrée, ou `null` si elle est inconnue. */
export function stickerFor(emoji: string) {
  return POST_REACTIONS.find((r) => r.emoji === emoji) ?? null;
}
