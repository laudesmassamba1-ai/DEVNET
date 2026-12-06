/**
 * Sonnerie discrète, sans fichier audio.
 *
 * Deux notes courtes, très douces, espacées de trois secondes. Le contexte
 * est fermé dès que l'appel quitte la sonnerie : aucun minuteur ni moteur
 * audio ne survit à l'écran. Un navigateur qui bloque l'audio avant tout
 * geste laisse simplement la sonnerie visuelle faire son travail.
 */
export type Ringtone = ReturnType<typeof createRingtone>;

export function createRingtone() {
  let context: AudioContext | null = null;
  let timer: number | null = null;
  let running = false;

  function note(at: number, frequency: number, duration: number): void {
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.045, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
  }

  function pattern(): void {
    if (!context) return;
    if (context.state === "suspended") void context.resume().catch(() => undefined);
    const now = context.currentTime + 0.02;
    note(now, 660, 0.18);
    note(now + 0.24, 880, 0.22);
  }

  return {
    start(): void {
      if (running) return;
      running = true;
      try {
        context = new AudioContext();
      } catch {
        running = false;
        return;
      }
      void context.resume().catch(() => undefined);
      pattern();
      timer = window.setInterval(pattern, 3_200);
    },

    stop(): void {
      running = false;
      if (timer) window.clearInterval(timer);
      timer = null;
      const current = context;
      context = null;
      if (current) void current.close().catch(() => undefined);
    },
  };
}
