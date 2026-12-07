/**
 * La sonnerie d'appel, sans fichier audio.
 *
 * Un appel doit s'entendre avant qu'on regarde l'écran. Trois notes en
 * cloche — deux montées, une qui retombe — répétées toutes les 2,4 s tant
 * que l'appel sonne, avec un vibreur long sur les appareils qui le
 * permettent. Le timbre est volontairement simple : deux oscillateurs par
 * note, une attaque courte, une extinction douce. Pas de boucle d'un
 * fichier compressé, pas de dépendance réseau.
 *
 * Le contexte audio naît au premier geste de la session (voir
 * `lib/device-notify.ts`). Si le navigateur le garde suspendu, la sonnerie
 * visuelle et la bannière restent ; on ne force jamais l'audio.
 */
import { unlockedAudioContext } from "@/lib/device-notify";

export type Ringtone = ReturnType<typeof createRingtone>;

export function createRingtone() {
  let context: AudioContext | null = null;
  let timer: number | null = null;
  let running = false;
  let ownsContext = false;

  function note(at: number, frequency: number, duration: number, volume: number): void {
    if (!context) return;
    // La fondamentale et son octave : une cloche, pas un bip de four.
    for (const [ratio, level] of [[1, 1], [2, 0.28]] as const) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency * ratio;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume * level, at + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.03);
    }
  }

  function buzz(): void {
    try {
      navigator.vibrate?.([220, 90, 220, 90, 340]);
    } catch {
      // iOS n'expose pas le vibreur aux pages web.
    }
  }

  function pattern(): void {
    if (!context) return;
    if (context.state === "suspended") void context.resume().catch(() => undefined);
    const now = context.currentTime + 0.02;
    note(now, 784, 0.30, 0.16);
    note(now + 0.36, 988, 0.30, 0.14);
    note(now + 0.74, 784, 0.42, 0.16);
    buzz();
  }

  return {
    start(): void {
      if (running) return;
      running = true;
      try {
        // Le contexte déjà débloqué par un geste est préféré : c'est le seul
        // qui sonne de façon fiable sur iOS. Sur un appareil où aucun geste
        // n'a encore eu lieu, on tente quand même un contexte neuf.
        const shared = unlockedAudioContext();
        context = shared ?? new AudioContext();
        ownsContext = !shared;
      } catch {
        running = false;
        return;
      }
      void context.resume().catch(() => undefined);
      pattern();
      timer = window.setInterval(pattern, 2_400);
    },

    stop(): void {
      running = false;
      if (timer) window.clearInterval(timer);
      timer = null;
      try {
        navigator.vibrate?.(0);
      } catch {
        // Rien à arrêter.
      }
      const current = context;
      context = null;
      // Le contexte partagé sert aussi aux carillons de messages : on ne le
      // ferme pas, on laisse les dernières notes s'éteindre.
      if (current && ownsContext) void current.close().catch(() => undefined);
      ownsContext = false;
    },
  };
}
