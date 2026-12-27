/** L'écho d'un téléphone voisin se repère ; une voix seule, non. */
import { echoLag } from "../lib/live-echo";

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Une parole simulée : des syllabes de durée et de timbre variables, des silences. */
function speech(frames: number): number[][] {
  const out: number[][] = [];
  let tone = Array.from({ length: 12 }, random);
  let left = 0;
  let loud = 0;
  let level = 0;
  while (out.length < frames) {
    if (left-- <= 0) {
      left = 4 + Math.floor(random() * 14);
      loud = random() < 0.3 ? 0 : 0.3 + random();
      tone = Array.from({ length: 12 }, () => random() ** 3);
    }
    level += (loud - level) * 0.45;
    out.push(tone.map((part) => part * level * (0.7 + random() * 0.6)));
  }
  return out;
}

function heard(source: number[][], lag: number, gain: number): Float32Array[] {
  return source.slice(200, 600).map((frame, t) =>
    Float32Array.from(frame, (value, b) => 10 * Math.log10(value + gain * source[t + 200 - lag][b] + 0.002 + random() * 0.002)),
  );
}

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok " : "NON"} ${name}`, detail);
};
let found = 0;
let wrong = 0;
const rounds = 20;
for (let i = 0; i < rounds; i++) {
  const lag = 15 + Math.floor(random() * 90);
  const lagSeen = echoLag(heard(speech(620), lag, 0.12));
  if (lagSeen !== null && Math.abs(lagSeen - lag) <= 1) found++;
  if (echoLag(heard(speech(620), 0, 0)) !== null) wrong++;
}
check("un écho à −9 dB est trouvé, au bon retard", found >= rounds * 0.9, `${found}/${rounds}`);
check("une voix seule ne déclenche rien", wrong <= 1, `${wrong}/${rounds}`);
check("trop peu de son : pas de réponse", echoLag([]) === null, "");
process.exit(failed ? 1 : 0);
