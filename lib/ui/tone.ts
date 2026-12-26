/**
 * Les six teintes vives de la maquette : fond franc, encre foncée.
 *
 * Une personne garde la couleur qu'elle a choisie (`avatar_color`), sinon
 * celle de son pseudo. Une communauté, un groupe ou un projet garde celle
 * de son identifiant. Même entrée, même couleur, sur tous les écrans.
 */
export type Tone = { bg: string; fg: string };

const ROSE: Tone = { bg: "var(--av-3)", fg: "var(--av-3-fg)" };
const AMBRE: Tone = { bg: "var(--av-4)", fg: "var(--av-4-fg)" };
const CIEL: Tone = { bg: "var(--av-2)", fg: "var(--av-2-fg)" };
const VERT: Tone = { bg: "var(--av-1)", fg: "var(--av-1-fg)" };
const BRIQUE: Tone = { bg: "var(--av-6)", fg: "var(--av-6-fg)" };
const DRAGEE: Tone = { bg: "var(--av-5)", fg: "var(--av-5-fg)" };

const PALETTE = [ROSE, AMBRE, CIEL, VERT, BRIQUE, DRAGEE];

/** `users.avatar_color` → teinte. L'ordre des jetons suit `AVATARS`. */
const CHOSEN: Record<string, Tone> = {
  "av-lime": VERT,
  "av-sage": CIEL,
  "av-pink": ROSE,
  "av-orange": AMBRE,
  "av-violet": DRAGEE,
};

export function toneFor(seed: string, chosen?: string | null): Tone {
  if (chosen && CHOSEN[chosen]) return CHOSEN[chosen];
  let h = 0;
  for (const c of seed.trim().toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
