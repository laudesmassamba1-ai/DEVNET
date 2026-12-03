/**
 * Identité visuelle des profils.
 *
 * Un avatar n'est pas un motif aléatoire : c'est la seule figure qui
 * représente une personne dans une liste. Trois règles le rendent
 * lisible plutôt qu'arbitraire :
 *
 * 1. **paires de couleurs fermées.** Cinq fonds, chacun marié à un seul
 *    accent, choisi pour le contraste (WCAG 3:1 entre les deux aplats).
 *    Deux aplats pris au hasard dans la palette produisaient des
 *    mélanges illisibles — ocre sur crème, vert sur orange.
 * 2. **six compositions dessinées**, chacune équilibrée dans un cadre de
 *    68 avec une marge minimale de 10 unités : à 32 px à l'écran, un
 *    motif trop fin disparaît et un motif trop plein bégaie.
 * 3. **déterminisme.** La même graine donne la même figure, sur tous les
 *    écrans, pour toujours.
 */

/** Fond + accent + encre : la paire est fixe, pas tirée. */
const PAIRS = [
  { bg: "var(--av-1)", fg: "var(--av-1-fg)", ink: "var(--av-1-ink)" }, // ocre
  { bg: "var(--av-2)", fg: "var(--av-2-fg)", ink: "var(--av-2-ink)" }, // émeraude
  { bg: "var(--av-3)", fg: "var(--av-3-fg)", ink: "var(--av-3-ink)" }, // vermillon
  { bg: "var(--av-4)", fg: "var(--av-4-fg)", ink: "var(--av-4-ink)" }, // cobalt
  { bg: "var(--av-5)", fg: "var(--av-5-fg)", ink: "var(--av-5-ink)" }, // crème
] as const;

function hash(value: string): number {
  let h = 2166136261;
  for (const character of value) {
    h ^= character.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Le sélecteur de couleur du profil (`avatar_color`, hérité de l'ancien
 * système pastel) fixe la paire : changer de couleur change l'avatar
 * affiché, sinon le réglage ne servait à rien. L'ordre suit `AVATARS`
 * de `lib/types.ts`.
 */
const COLOR_INDEX: Record<string, number> = {
  "av-lime": 0,
  "av-sage": 1,
  "av-pink": 2,
  "av-orange": 3,
  "av-violet": 4,
};

export function avatarSpec(seed: string, color?: string | null) {
  const h = hash(seed.trim().toLowerCase() || "devnet");
  const forced = color != null ? COLOR_INDEX[color] : undefined;
  const pair = forced != null ? PAIRS[forced] : PAIRS[h % PAIRS.length];
  return {
    ...pair,
    /* Six figures, et un miroir : 12 apparences par paire, assez pour
       qu'une liste de vingt profils ne se répète pas à l'identique. */
    composition: (h >>> 8) % 6,
    flip: ((h >>> 13) & 1) === 1,
  };
}

export type AvatarSpec = ReturnType<typeof avatarSpec>;
