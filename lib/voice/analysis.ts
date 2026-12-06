/**
 * Analyse locale d'une note vocale — aucune image, aucun son ne sort de
 * l'appareil.
 *
 * L'intention est explicite : ce n'est pas un modèle de langage qui écoute
 * les conversations. C'est une **mesure** de la forme d'onde déjà capturée
 * par l'enregistreur, lue sur place par des règles déterministes. Elle
 * répond à trois questions qu'un enregistreur muet laisse sans réponse :
 *
 *  - est-ce que quelque chose a été capté ?
 *  - est-ce que je vais être audible (trop bas, saturé) ?
 *  - est-ce que le fond sonore va noyer ma voix ?
 *
 * Le verdict est rendu avec une phrase qui dit **quoi faire**, jamais un
 * code. Un refus n'existe pas : une note imparfaite part quand même si
 * l'auteur le décide — l'analyse conseille, elle ne censure pas.
 */
import { averageOf, peakOf, silenceRatioOf } from "./waveform";

export type VoiceVerdict = "empty" | "short" | "quiet" | "clipped" | "noisy" | "silent" | "good";

export type VoiceAnalysis = {
  verdict: VoiceVerdict;
  /** Qualité globale, 0–100, pour la jauge du panneau. */
  score: number;
  /** Titre court, affiché en tête du verdict. */
  label: string;
  /** Ce qu'il faut faire, ou pourquoi c'est bon. */
  advice: string;
  /** Niveau moyen (0–1). */
  average: number;
  /** Niveau maximal (0–1). */
  peak: number;
  /** Part de silence (0–1). */
  silence: number;
};

export type VoiceInput = {
  /** Forme d'onde mesurée (0–1), telle qu'envoyée au lecteur. */
  peaks: ArrayLike<number>;
  /** Durée réelle de l'enregistrement. */
  seconds: number;
  /**
   * Plancher de bruit mesuré pendant la capture (0–1) : l'amplitude la
   * plus basse observée hors parole. Absent = non mesuré, et donc ignoré.
   */
  noiseFloor?: number;
  /** Amplitude crête observée sur l'échantillon brut (0–1). */
  peakLevel?: number;
};

const QUIET_AVERAGE = 0.11;
const NOISY_FLOOR = 0.24;
const CLIP_LEVEL = 0.985;
const SILENT_PEAK = 0.04;
const MIN_SECONDS = 1;

/**
 * Rend un verdict lisible.
 *
 * L'ordre des règles est celui de la gravité : une note vide n'est pas
 * « trop courte », une note saturée n'est pas « trop basse ». Chaque cas
 * décrit un geste concret, pas un diagnostic technique.
 */
export function analyseVoice(input: VoiceInput): VoiceAnalysis {
  const peaks = input.peaks ?? [];
  const average = averageOf(peaks);
  const peak = peakOf(peaks);
  const silence = silenceRatioOf(peaks);
  const seconds = Number.isFinite(input.seconds) ? Math.max(0, input.seconds) : 0;
  const noiseFloor =
    typeof input.noiseFloor === "number" && Number.isFinite(input.noiseFloor)
      ? Math.min(1, Math.max(0, input.noiseFloor))
      : 0;
  const peakLevel =
    typeof input.peakLevel === "number" && Number.isFinite(input.peakLevel)
      ? Math.min(1, Math.max(0, input.peakLevel))
      : peak;

  const base = { average, peak, silence };

  if ((peaks as ArrayLike<number>).length === 0 || peak < SILENT_PEAK) {
    return {
      ...base,
      verdict: "empty",
      score: 0,
      label: "Rien n'a été capté",
      advice: "Vérifie que le micro n'est pas coupé, puis réenregistre.",
    };
  }

  if (seconds > 0 && seconds < MIN_SECONDS) {
    return {
      ...base,
      verdict: "short",
      score: 35,
      label: `Trop court (${seconds.toFixed(1)} s)`,
      advice: "Un mot de moins d'une seconde ne dit rien. Reprends la phrase.",
    };
  }

  // Le plafond atteint **et** un niveau moyen élevé : c'est la signature
  // d'un micro qui sature. Un seul clic sur une note calme touche le
  // plafond sans saturer la voix, et ne doit donc pas être signalé.
  if (peakLevel >= CLIP_LEVEL && average >= 0.28) {
    return {
      ...base,
      verdict: "clipped",
      score: 45,
      label: "Son saturé",
      advice: "Éloigne le micro ou baisse le volume de la pièce, puis réenregistre.",
    };
  }

  if (noiseFloor >= NOISY_FLOOR) {
    return {
      ...base,
      verdict: "noisy",
      score: 55,
      label: "Fond sonore trop présent",
      advice: "Ton micro capte l'air ambiant. Rapproche-le de la bouche et coupe les ventilateurs.",
    };
  }

  if (average < QUIET_AVERAGE) {
    return {
      ...base,
      verdict: "quiet",
      score: 60,
      label: "Voix trop basse",
      advice: "Parle un peu plus fort, ou rapproche-toi du micro.",
    };
  }

  if (silence > 0.72) {
    return {
      ...base,
      verdict: "silent",
      score: 65,
      label: "Beaucoup de silence",
      advice: "Une grande partie de la note est muette. Reprends-la sans les pauses.",
    };
  }

  // La qualité se lit à la fois sur le volume moyen et sur la tenue de la
  // voix : une note forte mais hachée reste moins bonne qu'une note calme
  // et continue.
  const presence = Math.min(1, average / 0.34);
  const continuity = 1 - silence;
  const score = Math.round(Math.min(99, 55 + presence * 30 + continuity * 14));
  return {
    ...base,
    verdict: "good",
    score,
    label: score >= 85 ? "Note nette" : "Note correcte",
    advice:
      score >= 85
        ? "Voix claire et continue : tu peux envoyer."
        : "C'est audible. Tu peux envoyer, ou réenregistrer pour plus de netteté.",
  };
}

/** Libellé court du niveau de bruit ambiant, pour la jauge latérale. */
export function noiseLabel(floor: number): string {
  if (!Number.isFinite(floor) || floor <= 0.06) return "calme";
  if (floor < 0.16) return "léger";
  if (floor < NOISY_FLOOR) return "présent";
  return "bruyant";
}

/**
 * Microlagage : convertit un échantillon temps réel en amplitude 0–1.
 *
 * Le signal `getByteTimeDomainData` est centré sur 128 ; on lit sa valeur
 * absolue moyenne, qui suit la voix mieux que le maximum (un clic isolé ne
 * doit pas remplir la barre).
 */
export function sampleAmplitude(samples: Uint8Array): number {
  if (!samples || samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    sum += Math.abs(samples[index] - 128) / 128;
  }
  return Math.min(1, (sum / samples.length) * 3.2);
}
