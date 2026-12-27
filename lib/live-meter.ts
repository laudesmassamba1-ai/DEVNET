/** La forme d'onde d'un flux, pour la dessiner. Rien n'est joué ni enregistré. */
export type Meter = { analyser: AnalyserNode; close: () => void };

export function openMeter(stream: MediaStream): Meter {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  context.createMediaStreamSource(stream).connect(analyser);
  void context.resume().catch(() => undefined);
  return { analyser, close: () => void context.close().catch(() => undefined) };
}
