/**
 * Tests de la forme d'onde et de l'analyse locale des notes vocales.
 *
 * Exécuter avec :  npx tsx scripts/test-voice.ts
 *
 * Ce que ces tests protègent, et pourquoi ils existent :
 *
 *  - **La forme tient en 48 caractères.** Elle part dans la colonne `text`
 *    d'une ligne de message à chaque note. Une régression qui la ferait
 *    sérialiser en JSON de flottants multiplierait le poids par cent, et
 *    rien ne le signalerait : la note s'afficherait toujours.
 *  - **Une chaîne invalide rend un dessin vide, pas un `NaN`.** Une barre
 *    dont la hauteur vient d'un `NaN` disparaît du DOM sans erreur.
 *  - **Le verdict ne censure pas.** Un refus automatique de note vocale
 *    serait une atteinte à la parole de quelqu'un ; l'analyse conseille.
 */

import {
  WAVEFORM_BARS,
  averageOf,
  compressWaveform,
  durationSeconds,
  expandWaveform,
  isWaveform,
  mergePeaks,
  peakOf,
  resamplePeaks,
  silenceRatioOf,
  voiceClock,
} from "../lib/voice/waveform";
import {
  analyseVoice,
  noiseLabel,
  sampleAmplitude,
} from "../lib/voice/analysis";
import { noteFields } from "../lib/voice/note";
import { attachmentColumns } from "../lib/message-media";

let passed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail?: unknown): void {
  if (cond) passed++;
  else failures.push(`${name}${detail !== undefined ? ` → ${JSON.stringify(detail)}` : ""}`);
}

/** Une forme lisible : une montée puis une descente. */
function arch(count: number, top = 1): number[] {
  return Array.from({ length: count }, (_, index) => {
    const half = (count - 1) / 2 || 1;
    return Math.max(0, top * (1 - Math.abs(index - half) / half));
  });
}

function main() {
  /* ── Rééchantillonnage ───────────────────────────────────────── */

  check("une série vide rend une forme plate",
    resamplePeaks([], 8).every((value) => value === 0), resamplePeaks([], 8));
  check("la largeur demandée est respectée",
    resamplePeaks(arch(100), 16).length === 16, resamplePeaks(arch(100), 16).length);
  check("une série de 3 points s'étire à 48 colonnes",
    resamplePeaks([0.2, 1, 0.2], WAVEFORM_BARS).length === WAVEFORM_BARS);
  check("les valeurs restent dans [0, 1]",
    resamplePeaks([-3, 0.5, 40, Number.NaN], 4).every((v) => v >= 0 && v <= 1),
    resamplePeaks([-3, 0.5, 40, Number.NaN], 4));
  check("la moyenne d'une série constante est cette constante",
    Math.abs(averageOf(new Array(10).fill(0.45)) - 0.45) < 1e-9,
    averageOf(new Array(10).fill(0.45)));
  check("le pic d'une série constante est cette constante",
    peakOf([0.3, 0.3, 0.3]) === 0.3, peakOf([0.3, 0.3, 0.3]));
  check("une série vide n'a pas de silence mesurable",
    silenceRatioOf([]) === 1, silenceRatioOf([]));
  check("le silence se compte sous le seuil",
    silenceRatioOf([0, 0, 0.5, 0.9], 0.06) === 0.5, silenceRatioOf([0, 0, 0.5, 0.9], 0.06));
  check("la fusion garde la largeur cible",
    mergePeaks(arch(500), 32).length === 32);

  /* ── Compression ────────────────────────────────────────────── */

  const wide = arch(240);
  const compressed = compressWaveform(wide);
  check("une note tient en exactement 48 caractères",
    compressed.length === WAVEFORM_BARS, compressed.length);
  check("la forme est en hexadécimal minuscule",
    /^[0-9a-f]{48}$/.test(compressed), compressed);

  // Le poids compte : c'est la raison d'être du format.
  check("la forme compressée pèse moins de 96 octets",
    new TextEncoder().encode(compressed).length <= 96);

  const expanded = expandWaveform(compressed);
  check("la forme se relit", expanded.length === WAVEFORM_BARS, expanded.length);
  check("les niveaux relus restent dans [0, 1]",
    expanded.every((v) => v >= 0 && v <= 1), expanded.slice(0, 4));

  // Un aller-retour doit conserver l'allure : le centre reste plus haut
  // que les bords. Sans cette vérification, un décalage d'indice passerait
  // inaperçu — la forme serait simplement inversée.
  const middle = expanded[Math.floor(WAVEFORM_BARS / 2)];
  const edge = expanded[0];
  check("le sommet de la forme reste au milieu", middle > edge, { middle, edge });

  check("une chaîne vide n'est pas une forme", !isWaveform(""), expandWaveform(""));
  check("une lettre inconnue invalide la forme",
    expandWaveform("zzzz").length === 0, expandWaveform("zzzz"));
  check("« g » n'est pas un chiffre hexadécimal",
    expandWaveform("0g").length === 0, expandWaveform("0g"));
  check("une chaîne trop longue est refusée",
    expandWaveform("a".repeat(97)).length === 0);
  check("un non-texte est refusé sans lever",
    expandWaveform(null).length === 0 && expandWaveform(42).length === 0);
  check("le silence produit une forme valide", isWaveform(compressWaveform([0, 0, 0])));

  /* ── Durée ──────────────────────────────────────────────────── */

  check("zéro seconde se dit 0:00", voiceClock(0) === "0:00", voiceClock(0));
  check("quarante-cinq secondes", voiceClock(45) === "0:45", voiceClock(45));
  check("soixante secondes passent la minute", voiceClock(60) === "1:00", voiceClock(60));
  check("une durée négative ne s'affiche pas en négatif",
    voiceClock(-5) === "0:00", voiceClock(-5));
  check("une durée inconnue vaut zéro", durationSeconds(undefined) === 0);
  check("une durée en millisecondes devient des secondes",
    Math.abs(durationSeconds(2500) - 2.5) < 1e-9, durationSeconds(2500));
  check("une durée absurde est bornée à dix minutes",
    durationSeconds(9_999_999) === 600, durationSeconds(9_999_999));

  /* ── Analyse locale ─────────────────────────────────────────── */

  const empty = analyseVoice({ peaks: [], seconds: 0 });
  check("une note sans signal est vide", empty.verdict === "empty", empty.verdict);
  check("une note vide a un score nul", empty.score === 0, empty.score);

  const flat = analyseVoice({ peaks: new Array(48).fill(0.001), seconds: 4 });
  check("un signal plat sous le plancher est vide aussi",
    flat.verdict === "empty", flat.verdict);

  const short = analyseVoice({ peaks: arch(12, 0.5), seconds: 0.4 });
  check("une note trop courte est signalée", short.verdict === "short", short.verdict);

  const quiet = analyseVoice({ peaks: new Array(48).fill(0.05), seconds: 6 });
  check("une voix faible est signalée", quiet.verdict === "quiet", quiet.verdict);

  const clipped = analyseVoice({
    peaks: arch(48, 1),
    seconds: 6,
    peakLevel: 1,
  });
  check("une saturation est signalée", clipped.verdict === "clipped", clipped.verdict);

  const noisy = analyseVoice({
    peaks: arch(48, 0.6),
    seconds: 6,
    noiseFloor: 0.4,
  });
  check("un fond sonore est signalé", noisy.verdict === "noisy", noisy.verdict);

  const silent = analyseVoice({
    peaks: [...new Array(10).fill(0.5), ...new Array(38).fill(0.02)],
    seconds: 8,
  });
  check("une note trop silencieuse est signalée", silent.verdict === "silent", silent.verdict);

  const good = analyseVoice({ peaks: arch(48, 0.5), seconds: 7 });
  check("une bonne note est acceptée", good.verdict === "good", good.verdict);
  check("une bonne note est notée au-dessus de la moyenne", good.score >= 70, good.score);
  check("le score ne dépasse jamais 100", good.score <= 100, good.score);

  // Aucun verdict ne doit être un refus : chaque cas rend une phrase.
  for (const verdict of [empty, short, quiet, clipped, noisy, silent, good]) {
    check(`le verdict « ${verdict.verdict} » explique quoi faire`,
      verdict.advice.length > 10, verdict.advice);
    check(`le verdict « ${verdict.verdict} » a un titre court`,
      verdict.label.length > 2 && verdict.label.length < 60, verdict.label);
  }

  check("le bruit calme se dit calme", noiseLabel(0.02) === "calme", noiseLabel(0.02));
  check("un bruit très présent se dit bruyant", noiseLabel(0.4) === "bruyant", noiseLabel(0.4));

  /* ── Échantillon temps réel ─────────────────────────────────── */

  check("un échantillon neutre (128) est muet", sampleAmplitude(new Uint8Array([128, 128])) === 0);
  check("le silence absolu (0) donne une amplitude forte",
    sampleAmplitude(new Uint8Array([0, 0])) > 0.9, sampleAmplitude(new Uint8Array([0, 0])));
  check("l'amplitude reste bornée à 1",
    sampleAmplitude(new Uint8Array([0, 255, 0, 255])) <= 1,
    sampleAmplitude(new Uint8Array([0, 255, 0, 255])));
  check("un échantillon vide vaut zéro", sampleAmplitude(new Uint8Array(0)) === 0);

  /* ── Champs du message ──────────────────────────────────────── */

  const voice = attachmentColumns({
    kind: "media",
    url: "https://exemple.test/note.webm",
    mediaType: "audio",
    waveform: compressed,
    durationMs: 4250.4,
  });
  check("une note garde sa forme dans les colonnes média",
    voice.media_waveform === compressed, voice.media_waveform);
  check("une note garde sa durée arrondie",
    voice.media_duration_ms === 4250, voice.media_duration_ms);
  check("une forme invalide n'est pas rangée",
    attachmentColumns({
      kind: "media",
      url: "https://exemple.test/note.webm",
      mediaType: "audio",
      waveform: "pas-une-forme",
      durationMs: 1000,
    }).media_waveform === "");
  check("une image n'hérite pas d'une forme audio",
    attachmentColumns({
      kind: "media",
      url: "https://exemple.test/photo.jpg",
      mediaType: "image",
      waveform: compressed,
      durationMs: 1000,
    }).media_waveform === "");
  check("une durée absurde est bornée",
    attachmentColumns({
      kind: "media",
      url: "https://exemple.test/note.webm",
      mediaType: "audio",
      waveform: compressed,
      durationMs: 99_999_999,
    }).media_duration_ms === 600_000);

  const fields = noteFields({
    file: new File([""], "note.webm", { type: "audio/webm" }),
    waveform: compressed,
    durationMs: 4250.6,
  });
  check("noteFields arrondit la durée", fields.durationMs === 4251, fields.durationMs);
  check("noteFields garde la forme", fields.waveform === compressed);
  check("noteFields sans note rend des champs vides",
    noteFields(null).waveform === "" && noteFields(null).durationMs === 0);

  console.log(`\n${passed} vérification(s) passée(s), ${failures.length} échec(s)\n`);
  if (failures.length) {
    for (const failure of failures) console.log(`  ✗ ${failure}`);
    process.exit(1);
  }
  console.log("  ✓ La forme d'onde et l'analyse locale restent cohérentes\n");
}

main();
