/**
 * Forme d'onde d'une note vocale : mesurée, compressée, rejouable.
 *
 * ## Pourquoi la garder
 *
 * Un lecteur audio natif affiche une barre de progression. Une note vocale
 * mérite mieux : on veut **voir** où l'on parle, sauter au passage qui
 * compte, et reconnaître une note nulle à sa forme avant de l'écouter. On
 * mesure donc l'amplitude pendant l'enregistrement, on la range avec le
 * message, et le lecteur la dessine.
 *
 * ## Pourquoi la compresser
 *
 * Cent mesures par seconde, en flottants JSON, pèseraient plus lourd que
 * l'audio lui-même sur les longues notes. La forme est réduite à
 * `WAVEFORM_BARS` colonnes, chacune quantifiée sur 16 niveaux — un
 * caractère hexadécimal — puis concaténée en une chaîne. Une note d'une
 * minute tient donc en 48 caractères, et la colonne `text` de PostgreSQL
 * la garde sans TOAST.
 *
 * Le format est volontairement pauvre et sans état : une chaîne invalide
 * est ignorée (`[]`), jamais interprétée. Un message ancien, qui n'a pas
 * de forme, retombe sur un lecteur sans barres.
 */

/** Colonnes dessinées par le lecteur. */
export const WAVEFORM_BARS = 48;

/** Bornes dures : au-delà, la chaîne est refusée, pas tronquée. */
const MAX_BARS = 96;
const ALPHABET = "0123456789abcdef";

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Ramène une série de mesures à `target` colonnes, par moyenne.
 *
 * Une note de deux secondes et une note d'une minute doivent produire la
 * même largeur : c'est la **forme** qui compte, pas l'échantillonnage. Une
 * série vide rend des zéros, ce qui dessine un lecteur plat plutôt qu'un
 * lecteur cassé.
 */
export function resamplePeaks(peaks: ArrayLike<number>, target = WAVEFORM_BARS): number[] {
  const width = Math.max(1, Math.min(MAX_BARS, Math.floor(target)));
  const length = peaks?.length ?? 0;
  if (length === 0) return new Array(width).fill(0);
  const out: number[] = [];
  for (let index = 0; index < width; index += 1) {
    const start = Math.floor((index * length) / width);
    const end = Math.max(start + 1, Math.floor(((index + 1) * length) / width));
    let sum = 0;
    let count = 0;
    for (let cursor = start; cursor < end && cursor < length; cursor += 1) {
      sum += clamp01(peaks[cursor]);
      count += 1;
    }
    out.push(count === 0 ? 0 : clamp01(sum / count));
  }
  return out;
}

/** Quantifie une amplitude en un caractère hexadécimal (16 niveaux). */
function quantize(value: number): string {
  const level = Math.round(clamp01(value) * 15);
  return ALPHABET[level];
}

/**
 * Compresse une forme d'onde en une chaîne de `WAVEFORM_BARS` caractères.
 *
 * Un pic est gardé audible même à zéro : le lecteur dessine une barre
 * minimale, sinon le silence d'une note paraît être un bug d'affichage.
 */
export function compressWaveform(peaks: ArrayLike<number>): string {
  const columns = resamplePeaks(peaks, WAVEFORM_BARS);
  return columns.map(quantize).join("");
}

/**
 * Relit une forme compressée. Toute chaîne invalide rend `[]`.
 *
 * Le contrôle porte sur la longueur **et** sur l'alphabet : accepter un
 * caractère inconnu ferait dessiner une barre dont la hauteur dépendrait
 * d'un `NaN` silencieux.
 */
export function expandWaveform(serialized: unknown): number[] {
  if (typeof serialized !== "string") return [];
  const raw = serialized.trim().toLowerCase();
  if (raw.length === 0 || raw.length > MAX_BARS) return [];
  const out: number[] = [];
  for (const character of raw) {
    const value = ALPHABET.indexOf(character);
    if (value < 0) return [];
    out.push(value / 15);
  }
  return out;
}

/** Vrai si la chaîne est une forme d'onde exploitable. */
export function isWaveform(serialized: unknown): boolean {
  return expandWaveform(serialized).length > 0;
}

/**
 * Concatène des tranches de mesures en gardant la même largeur.
 *
 * L'enregistreur produit une mesure toutes les 80 ms ; la forme doit
 * rester stable à l'écran pendant la capture, donc on rééchantillonne au
 * fil de l'eau au lieu d'accumuler des milliers de points.
 */
export function mergePeaks(chunks: ArrayLike<number>, target = WAVEFORM_BARS): number[] {
  return resamplePeaks(chunks, target);
}

/** Niveau maximal d'une forme, pour l'analyse locale. */
export function peakOf(peaks: ArrayLike<number>): number {
  let max = 0;
  for (let index = 0; index < (peaks?.length ?? 0); index += 1) {
    const value = clamp01(peaks[index]);
    if (value > max) max = value;
  }
  return max;
}

/** Niveau moyen d'une forme, pour l'analyse locale. */
export function averageOf(peaks: ArrayLike<number>): number {
  const length = peaks?.length ?? 0;
  if (length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < length; index += 1) sum += clamp01(peaks[index]);
  return sum / length;
}

/** Part de la note sous le seuil de silence (6 % d'amplitude). */
export function silenceRatioOf(peaks: ArrayLike<number>, threshold = 0.06): number {
  const length = peaks?.length ?? 0;
  if (length === 0) return 1;
  let silent = 0;
  for (let index = 0; index < length; index += 1) {
    if (clamp01(peaks[index]) < threshold) silent += 1;
  }
  return silent / length;
}

/** Durée d'une note, en `m:ss`. */
export function voiceClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** Millisecondes → secondes, bornées ; 0 quand la valeur est inconnue. */
export function durationSeconds(durationMs: unknown): number {
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs <= 0) return 0;
  return Math.min(600, durationMs / 1000);
}
