/**
 * Détection de parole pour les tuiles d'appel.
 *
 * Un seul `AudioContext` et un intervalle partagé : quatre participants ne
 * doivent pas ouvrir quatre contextes audio ni quatre minuteries. Le seuil est
 * volontairement bas mais lissé sur 220 ms pour ne pas allumer l'anneau au
 * moindre clic de clavier.
 */
export type SpeakingWatcher = ReturnType<typeof createSpeakingWatcher>;

export function createSpeakingWatcher() {
  let context: AudioContext | null = null;
  let timer: number | null = null;
  const analysers = new Map<string, AnalyserNode>();

  function ensureContext(): AudioContext | null {
    if (context) return context;
    try {
      context = new AudioContext();
      return context;
    } catch {
      return null;
    }
  }

  return {
    watch(userId: string, stream: MediaStream): void {
      const audio = ensureContext();
      if (!audio) return;
      void audio.resume().catch(() => undefined);
      try {
        const source = audio.createMediaStreamSource(stream);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        analysers.set(userId, analyser);
      } catch {
        /* piste audio absente : rien à mesurer */
      }
    },

    forget(userId: string): void {
      analysers.delete(userId);
    },

    start(onChange: (ids: string[]) => void): void {
      if (timer) return;
      timer = window.setInterval(() => {
        const active: string[] = [];
        for (const [userId, analyser] of analysers) {
          const data = new Uint8Array(analyser.fftSize);
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const value of data) {
            const centered = (value - 128) / 128;
            sum += centered * centered;
          }
          if (Math.sqrt(sum / data.length) > 0.055) active.push(userId);
        }
        onChange(active);
      }, 220);
    },

    stop(): void {
      if (timer) window.clearInterval(timer);
      timer = null;
      analysers.clear();
      const current = context;
      context = null;
      if (current) void current.close().catch(() => undefined);
    },
  };
}
