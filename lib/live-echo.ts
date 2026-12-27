/**
 * Repérer un téléphone qui rejoue le direct à côté de l'hôte.
 *
 * L'annulation d'écho du navigateur n'efface que ce que cet appareil joue
 * lui-même. Le téléphone d'un spectateur dans la même pièce lui échappe : sa
 * voix revient dans le micro une fraction de seconde plus tard, en boucle.
 *
 * On compare donc le micro à lui-même. Une voix qui revient laisse la même
 * empreinte, toujours avec le même retard ; une voix normale, non.
 */
export const FRAME_MS = 20;
const SPAN = 400;
const MIN_LAG = 6;
const MAX_LAG = 125;

/** Le retard (en images) où le son se répète, ou `null`. `frames[t][bande]` en décibels. */
export function echoLag(frames: Float32Array[]): number | null {
  if (frames.length < SPAN) return null;
  const bands = frames[0].length;
  // La variation d'une image à l'autre : le timbre et le bruit de fond s'annulent.
  const moves = frames.slice(1).map((frame, t) => frame.map((value, b) => Math.max(-12, Math.min(12, value - frames[t][b]))));
  const scores: number[] = [];
  for (let lag = MIN_LAG; lag <= MAX_LAG; lag++) {
    let sum = 0;
    let a2 = 0;
    let b2 = 0;
    for (let t = lag; t < moves.length; t++) {
      for (let b = 0; b < bands; b++) {
        const now = moves[t][b];
        const then = moves[t - lag][b];
        sum += now * then;
        a2 += now * now;
        b2 += then * then;
      }
    }
    scores.push(sum / Math.sqrt(a2 * b2 || 1));
  }
  const mean = scores.reduce((all, one) => all + one, 0) / scores.length;
  const spread = Math.sqrt(scores.reduce((all, one) => all + (one - mean) ** 2, 0) / scores.length) || 1;
  const best = scores.indexOf(Math.max(...scores));
  return scores[best] > 0.07 && (scores[best] - mean) / spread > 5 ? best + MIN_LAG : null;
}

/** Écoute le micro et prévient quand l'écho s'installe, puis quand il s'en va. */
export function watchEcho(track: MediaStreamTrack, onEcho: (heard: boolean) => void): () => void {
  const context = new AudioContext();
  const ear = context.createAnalyser();
  ear.fftSize = 1024;
  ear.smoothingTimeConstant = 0;
  context.createMediaStreamSource(new MediaStream([track])).connect(ear);
  void context.resume().catch(() => undefined);
  const bins = new Float32Array(ear.frequencyBinCount);
  const step = context.sampleRate / ear.fftSize;
  const edges = Array.from({ length: 13 }, (_, i) => Math.round((300 * (3800 / 300) ** (i / 12)) / step));
  const frames: Float32Array[] = [];
  let lags: (number | null)[] = [];
  let heard = false;
  const timer = setInterval(() => {
    ear.getFloatFrequencyData(bins);
    const frame = new Float32Array(12);
    for (let b = 0; b < 12; b++) {
      let sum = 0;
      for (let k = edges[b]; k <= Math.max(edges[b], edges[b + 1] - 1); k++) sum += 10 ** (Math.max(-100, bins[k]) / 10);
      frame[b] = 10 * Math.log10(sum + 1e-9);
    }
    frames.push(frame);
    if (frames.length < SPAN) return;
    lags = [...lags.slice(-2), track.enabled ? echoLag(frames) : null];
    frames.splice(0, 100);
    const [first, ...rest] = lags;
    const steady = lags.length === 3 && first !== null && rest.every((lag) => lag !== null && Math.abs(lag - first) <= 2);
    const gone = lags.length === 3 && lags.every((lag) => lag === null);
    if (heard ? gone : steady) onEcho((heard = !heard));
  }, FRAME_MS);
  return () => {
    clearInterval(timer);
    void context.close().catch(() => undefined);
  };
}
