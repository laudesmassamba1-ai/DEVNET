/**
 * Détection de parole et niveau des tuiles d'appel.
 *
 * Un seul `AudioContext` et un intervalle partagé : quatre participants ne
 * doivent pas ouvrir quatre contextes audio ni quatre minuteries. Le seuil est
 * volontairement bas mais lissé sur 200 ms pour ne pas allumer l'anneau au
 * moindre clic de clavier.
 *
 * Le module rend deux choses au lieu d'une :
 *
 *  - **qui parle** (`ids`), pour l'anneau et le nom mis en avant ;
 *  - **à quel niveau** (`levels`, 0–1), pour les barres qui suivent la voix.
 *
 * Le niveau est lissé à la montée comme à la descente. Sans lissage, une
 * syllabe fait clignoter la barre et l'animation devient du bruit ; avec un
 * lissage trop lent, la tuile reste allumée après la phrase. La constante de
 * temps retenue (montée immédiate, descente en ~400 ms) suit l'oreille.
 */
export type SpeakingWatcher = ReturnType<typeof createSpeakingWatcher>;

/** Seuil de parole : en dessous, on considère que la personne se tait. */
const SPEAKING_LEVEL = 0.16;
/** Part du niveau conservée d'un tour à l'autre (descente douce). */
const DECAY = 0.55;

function levelOf(analyser: AnalyserNode, data: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let index = 0; index < data.length; index += 1) {
    const centered = (data[index] - 128) / 128;
    sum += centered * centered;
  }
  // La racine du carré moyen est l'amplitude efficace : elle suit la voix
  // mieux que le maximum, qui sature sur un claquement de porte.
  return Math.min(1, Math.sqrt(sum / data.length) * 4.2);
}

export function createSpeakingWatcher() {
  let context: AudioContext | null = null;
  let timer: number | null = null;
  const analysers = new Map<string, AnalyserNode>();
  const levels = new Map<string, number>();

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
      // Une piste remplacée (changement de micro) laisse un analyseur muet
      // branché sur l'ancienne source : on le retire avant d'en poser un.
      analysers.delete(userId);
      levels.delete(userId);
      try {
        const source = audio.createMediaStreamSource(stream);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        analysers.set(userId, analyser);
      } catch {
        /* piste audio absente : rien à mesurer */
      }
    },

    forget(userId: string): void {
      analysers.delete(userId);
      levels.delete(userId);
    },

    /**
     * Démarre la mesure partagée. Le rappel reçoit les identifiants qui
     * parlent et les niveaux lissés de tout le monde.
     */
    start(
      onChange: (ids: string[], levels: Record<string, number>) => void,
      intervalMs = 120,
    ): void {
      if (timer) return;
      timer = window.setInterval(() => {
        const active: string[] = [];
        const snapshot: Record<string, number> = {};
        for (const [userId, analyser] of analysers) {
          const data = new Uint8Array(analyser.fftSize);
          const raw = levelOf(analyser, data);
          const previous = levels.get(userId) ?? 0;
          // Montée immédiate, descente amortie : la barre ne clignote pas
          // sur une syllabe et ne reste pas allumée après la phrase.
          const next = raw >= previous ? raw : previous * DECAY + raw * (1 - DECAY);
          levels.set(userId, next);
          snapshot[userId] = Math.round(next * 100) / 100;
          if (next > SPEAKING_LEVEL) active.push(userId);
        }
        onChange(active, snapshot);
      }, intervalMs);
    },

    /** Dernier niveau connu, sans attendre le prochain tour. */
    levels(): Record<string, number> {
      const snapshot: Record<string, number> = {};
      for (const [userId, value] of levels) {
        snapshot[userId] = Math.round(value * 100) / 100;
      }
      return snapshot;
    },

    stop(): void {
      if (timer) window.clearInterval(timer);
      timer = null;
      analysers.clear();
      levels.clear();
      const current = context;
      context = null;
      if (current) void current.close().catch(() => undefined);
    },
  };
}
