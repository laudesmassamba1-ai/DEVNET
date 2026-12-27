import { LEVELS, levelFor } from "@/lib/gamification";

export type Perk = {
  id: string;
  level: number;
  title: string;
  description: string;
  icon: string;
  accent: string;
};

const PERKS: Perk[] = [
  { id: "p1", level: 1, title: "Identité affirmée", description: "Accès au profil public et aux publications.", icon: "user", accent: "ember" },
  { id: "p2", level: 2, title: "Filtrage express", description: "Ton nom est plus visible dans le fil.", icon: "eye", accent: "sage" },
  { id: "p3", level: 3, title: "Code mis en avant", description: "Tes posts avec du code sont mis en avant.", icon: "code", accent: "teal" },
  { id: "p4", level: 4, title: "Réputation bâtie", description: "Ton palier s'affiche dans les discussions.", icon: "branch", accent: "slate" },
  { id: "p5", level: 5, title: "Atelier renforcé", description: "Plus d'options pour publier.", icon: "package", accent: "amber" },
  { id: "p6", level: 6, title: "Pédagogue distingué", description: "Tes réponses remontent dans les discussions.", icon: "groups", accent: "gold" },
  { id: "p7", level: 7, title: "Voix architecte", description: "Accès à des espaces de réflexion et visibilité renforcée.", icon: "layers", accent: "violet" },
  { id: "p8", level: 8, title: "Bouclier de confiance", description: "Tes signalements sont traités en priorité.", icon: "lock", accent: "ruby" },
  { id: "p9", level: 9, title: "Mainteneur", description: "Tu es mis en avant dans l'annuaire.", icon: "globe", accent: "cyan" },
  { id: "p10", level: 10, title: "Ancien", description: "C'est le palier le plus haut.", icon: "trophy", accent: "legend" },
];

export function perksForXp(xp: number): { level: number; unlocked: Perk[]; next?: Perk } {
  const lv = levelFor(xp).level;
  const unlocked = PERKS.filter((p) => p.level <= lv);
  const next = PERKS.find((p) => p.level === lv + 1);
  return { level: lv, unlocked, next };
}

export function allPerks(): Perk[] {
  return PERKS;
}

export { LEVELS };
