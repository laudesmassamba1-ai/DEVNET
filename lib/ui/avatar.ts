const PALETTE = ["var(--av-1)", "var(--av-2)", "var(--av-3)", "var(--av-4)", "var(--av-5)"];

/**
 * `avatar_color` (le choix du profil, hérité de l'ancien système pastel)
 * fixe le fond de la composition géométrique : changer de couleur
 * change l'avatar affiché, sinon le sélecteur du profil ne servait à
 * rien. L'ordre suit `AVATARS` de `lib/types.ts`.
 */
const COLOR_BG: Record<string, number> = {
  "av-lime": 0,
  "av-sage": 1,
  "av-pink": 2,
  "av-orange": 3,
  "av-violet": 4,
};

function hash(value: string): number {
  let h = 2166136261;
  for (const character of value) {
    h ^= character.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Le même handle produit toujours le même avatar : deux écrans qui
 * affichent `@aminata_dev` ne peuvent pas montrer deux figures
 * différentes. C'est une identité, pas une décoration aléatoire.
 * `color`, quand il est renseigné, fixe le fond (le choix du profil) ;
 * la graine garde la composition et l'accent, donc deux comptes de
 * même couleur restent distincts.
 */
export function avatarSpec(seed: string, color?: string | null) {
  const h = hash(seed.trim().toLowerCase() || "devnet");
  const forced = color != null ? COLOR_BG[color] : undefined;
  const bg = forced ?? h % PALETTE.length;
  const accent = (bg + 1 + ((h >> 4) % (PALETTE.length - 1))) % PALETTE.length;
  return {
    bg: PALETTE[bg],
    accent: PALETTE[accent],
    ink: "var(--ink)",
    composition: (h >> 8) % 4,
  };
}

export type AvatarSpec = ReturnType<typeof avatarSpec>;
