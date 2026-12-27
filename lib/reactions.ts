/** Réactions possibles sur une publication — seule source UI de vérité.
 *
 *  La base stocke l'emoji (contrainte de la migration 016) ; l'écran colle
 *  un sticker : un mot, une teinte (`--av-1…6`). Le
 *  libellé reste la vérité pour l'accessibilité (`aria-label`). */
export const POST_REACTIONS = [
  { emoji: "\u{1F525}", label: "Ça chauffe", word: "ça chauffe", tone: 6 },
  { emoji: "\u{2764}\u{FE0F}", label: "J'adore", word: "j'adore", tone: 3 },
  { emoji: "\u{1F44D}", label: "Validé", word: "validé", tone: 1 },
  { emoji: "\u{1F602}", label: "Mort de rire", word: "mdr", tone: 4 },
  { emoji: "\u{1F62E}", label: "Surpris", word: "attends quoi", tone: 2 },
  { emoji: "\u{1F622}", label: "Compatir", word: "courage", tone: 5 },
] as const;

export type PostReaction = (typeof POST_REACTIONS)[number]["emoji"];
