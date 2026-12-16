/**
 * Les leviers de progression de DevNet — et ceux qu'on refuse de tirer.
 *
 * ## Le principe
 *
 * Une app qui récompense peut aider quelqu'un à prendre une habitude, ou
 * l'enfermer dans une boucle. La différence n'est pas dans l'intensité du
 * mécanisme : elle est dans **le rapport entre ce qu'on affirme et ce qui
 * est vrai**, et dans **ce qu'on laisse faire à celui qui reçoit**.
 *
 * Ce module porte ce partage, en un seul endroit qu'on peut relire :
 *
 * - Ce qu'on tire, et pourquoi c'est honnête → `nudgesFor()`.
 * - Ce qu'on refuse, et pourquoi c'est du levier sur autrui → `REFUSED`.
 *
 * Un levier dont on ne peut pas écrire la preuve dans une phrase n'entre
 * pas ici. C'est la règle d'admission, et c'est aussi le test.
 *
 * ## Pourquoi un module plutôt qu'un commentaire
 *
 * Parce qu'un commentaire ne se rejoue pas. Une fonction pure, testée
 * (`scripts/test-gamification-nudges.ts`), refuse de publier un compte à
 * rebours faux, ou un rappel au moment où la personne a explicitement
 * demandé le silence. Le jour où quelqu'un « améliorera » le calcul, le test
 * tombera avant que l'utilisateur ne le voie.
 *
 * Ce module ne lit rien, n'écrit rien, ne connaît ni React ni le réseau.
 */

import type { Challenge } from "./challenges";
import { challengeDeadline, challengeUngained } from "./challenges";
import type { Streak } from "./gamification";
import { streakGrace } from "./gamification";

/* ------------------------------------------------------------------ */
/* Le registre : ce qu'on refuse                                     */
/* ------------------------------------------------------------------ */

/**
 * Les leviers qu'on n'utilise pas.
 *
 * Chacun marche — c'est pour ça qu'il est listé. Ce n'est pas une liste de
 * choses impossibles, c'est une liste de choses qu'on sait faire et qu'on
 * choisit de ne pas faire. Le jour où l'une d'elles serait ajoutée, `test-
 * gamification-nudges.ts` échoue en la nommant.
 */
export const REFUSED = {
  /** « Plus que 3 personnes… » : fabrique une rareté pour accélérer une décision. */
  fausseRareté:
    "Un compteur de rareté qui ne vient pas d'une contrainte réelle pousse à décider vite, " +
    "pas à décider juste. Les défis sont réellement quotidiens : on dit cette vraie fin, " +
    "on n'ajoute pas un « il ne reste que » qui n'existe pas.",
  /** Notifier quand la personne a coupé les notifications, ou la nuit. */
  relanceNonVoulue:
    "Un rappel qui ignore un réglage n'est pas un rappel, c'est un contournement. " +
    "Le créneau et le canal viennent de `quietHours`, et une demande de silence gagne toujours.",
  /** Une série qui s'affiche « en danger » sans délai réel derrière. */
  fauxCompteÀRebours:
    "Un minuteur qui survit à minuit apprend à ignorer nos compteurs. " +
    "`streakGrace()` et `challengeDeadline()` dérivent leur échéance du même calcul que " +
    "la progression : si la série est morte, aucun décompte n'est affiché.",
  /** Classement par XP total, qui fige les premiers arrivés en tête pour toujours. */
  classementDéfinitif:
    "Un classement cumulatif récompense l'ancienneté, pas le travail, et décourage " +
    "d'entrer. La fenêtre reste glissante (7 jours), donc tout le monde peut y apparaître.",
  /** « Ton ami t'a dépassé » : la comparaison sociale adressée à une personne. */
  pressionSocialeNominative:
    "Comparer deux personnes nommément fabrique de la honte, et la honte fait quitter " +
    "un produit, pas qu'on y revient. On montre un repère de groupe, jamais un adversaire.",
} as const;

export type RefusedLever = keyof typeof REFUSED;

/* ------------------------------------------------------------------ */
/* Les entrées                                                        */
/* ------------------------------------------------------------------ */

export interface NudgeContext {
  streak: Streak;
  challenges: Challenge[];
  /** Réglage explicite : la personne a demandé qu'on ne la relance pas. */
  remindersOff?: boolean;
  /** Fenêtre de silence locale `[début, fin)` en heures (22 → 7 par défaut). */
  quietHours?: readonly [number, number];
  /** L'instant du calcul. Paramètre explicite : le module reste pur. */
  now?: Date;
}

export type NudgeKind =
  /** « Il te reste N h » — série menacée, échéance réelle. */
  | "streak-deadline"
  /** « +X XP en jeu, jusqu'à minuit » — défis du jour non entamés. */
  | "challenges-open"
  /** Étape suivante du palier — le prochain seuil, pas une flatterie. */
  | "next-level";

export interface Nudge {
  kind: NudgeKind;
  /** Ce qu'on dit. Impératif, une phrase, aucun superlatif. */
  message: string;
  /** La preuve : d'où vient le chiffre. Affichée, jamais décorative. */
  source: string;
  /** Priorité : 1 = le plus important. Déterministe, jamais aléatoire. */
  priority: number;
  /** Échéance réelle, s'il y en a une. */
  deadline?: Date;
}

/* ------------------------------------------------------------------ */
/* Le calcul                                                          */
/* ------------------------------------------------------------------ */

/** Dans la fenêtre de silence ? Gère le passage de minuit (22 → 7). */
export function isQuiet(now: Date, window: readonly [number, number] = [22, 7]): boolean {
  const [from, to] = window;
  const hour = now.getHours();
  // Fenêtre qui enjambe minuit : [22, 24) ∪ [0, 7).
  return from > to ? hour >= from || hour < to : hour >= from && hour < to;
}

/** « 3 h 12 » ou « 45 min » — jamais « 0.13 heure ». */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return "0 min";
  const totalMin = Math.floor(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  if (h === 0) return `${min} min`;
  if (min === 0) return `${h} h`;
  return `${h} h ${`${min}`.padStart(2, "0")}`;
}

/**
 * Les leviers à montrer maintenant, du plus utile au moins utile.
 *
 * L'ordre est **déterministe** : même contexte, même liste. C'est
 * volontaire — un ordre tiré au hasard est un levier de plus, et il rend
 * l'écran imprévisible pour celle qui le consulte.
 *
 * Renvoie une liste vide quand rien n'est vrai : c'est le cas normal, pas
 * l'échec d'un calcul. Un écran calme est un écran honnête.
 */
export function nudgesFor(ctx: NudgeContext): Nudge[] {
  const now = ctx.now ?? new Date();
  const out: Nudge[] = [];

  // 1. La série. Ce n'est pas une relance : c'est l'état du compteur, et
  //    l'heure affichée est celle où il meurt vraiment.
  const grace = streakGrace(ctx.streak, now);
  if (grace) {
    out.push({
      kind: "streak-deadline",
      message: ctx.streak.inGrace
        ? `Série de ${ctx.streak.current} jours : le gel qui la couvre expire ${formatRemaining(grace.remainingMs)}.`
        : `Série de ${ctx.streak.current} jours : elle tient encore ${formatRemaining(grace.remainingMs)}.`,
      source: ctx.streak.inGrace
        ? `${ctx.streak.freezes - ctx.streak.freezesUsed} gel en réserve, jour manqué couvert`
        : "dernier jour d'activité + le gel qui suit",
      priority: 1,
      deadline: grace.deadline,
    });
  }

  // 2. Les défis. Ils sont réellement quotidiens : ce qui n'est pas fait à
  //    minuit est perdu. On le dit une fois, avec le montant exact.
  const open = ctx.challenges.filter((c) => !c.done);
  if (open.length > 0) {
    const { deadline, remainingMs } = challengeDeadline(now);
    const gain = challengeUngained(ctx.challenges);
    out.push({
      kind: "challenges-open",
      message: `${open.length} défi${open.length > 1 ? "s" : ""} du jour — ${gain} XP en jeu, ${formatRemaining(remainingMs)}.`,
      source: "le tirage change à minuit : il ne se reporte pas",
      priority: 2,
      deadline,
    });
  }

  return out.sort((a, b) => a.priority - b.priority);
}

/**
 * Faut-il relancer, et comment ?
 *
 * Renvoie `null` s'il faut se taire — et se taire est le résultat le plus
 * fréquent. Trois raisons de se taire, dans cet ordre :
 *
 * 1. la personne a coupé les rappels : c'est un réglage, pas une
 *    suggestion ;
 * 2. on est dans sa fenêtre de silence (la nuit, par défaut) ;
 * 3. il n'y a rien de vrai à dire — pas de série, pas de défi en cours.
 *
 * Un digest e-mail ne s'envoie jamais pour deux défis à 3 h du matin juste
 * parce que le job tourne : il s'envoie quand la personne est censée lire.
 */
export function reminderFor(ctx: NudgeContext): Nudge | null {
  const now = ctx.now ?? new Date();
  if (ctx.remindersOff) return null;
  if (isQuiet(now, ctx.quietHours)) return null;
  const [first] = nudgesFor(ctx);
  return first ?? null;
}

/**
 * Le rang d'une personne parmi ses pairs — sans en nommer aucune.
 *
 * Renvoie `null` quand il n'y a rien d'utile à dire, et notamment quand le
 * groupe est trop petit : « 1er sur 2 » est une flatterie, pas une
 * information.
 */
export function peerRank(
  myWeeklyXp: number,
  peersWeeklyXp: readonly number[],
): { rank: number; total: number; percentile: number } | null {
  const all = [...peersWeeklyXp, myWeeklyXp];
  if (all.length < MIN_PEERS) return null;
  const better = all.filter((x) => x > myWeeklyXp).length;
  return {
    rank: better + 1,
    total: all.length,
    percentile: Math.round(((all.length - better) / all.length) * 100),
  };
}

/** En dessous, un classement dit plus du hasard que du travail. */
export const MIN_PEERS = 5;
