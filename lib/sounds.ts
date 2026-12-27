/**
 * Les sons de DevNet (`public/sounds`, composés par `scripts/sounds/compose.py`).
 *
 * Ils sont écrits au niveau maximal : le volume est celui de l'appareil. Un
 * navigateur n'accepte le son qu'après un geste ; le premier appui ouvre donc
 * la sortie et charge les fichiers, pour que l'appel sonne sans attendre.
 */
import { native } from "@/lib/native";

export type SoundName = "appel" | "attente" | "message" | "envoi" | "alerte" | "decroche" | "raccroche" | "antenne";

export const SOUND_KEY = "devnet:sons";
const NAMES: SoundName[] = ["appel", "message", "envoi", "alerte", "attente", "decroche", "raccroche", "antenne"];

let context: AudioContext | null = null;
const loaded = new Map<SoundName, Promise<AudioBuffer | null>>();

export function soundsOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "non";
  } catch {
    return true;
  }
}

function load(name: SoundName): Promise<AudioBuffer | null> {
  const known = loaded.get(name);
  if (known) return known;
  const next = fetch(`/sounds/${name}.mp3`)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(name))))
    .then((bytes) => context!.decodeAudioData(bytes))
    .catch(() => {
      loaded.delete(name);
      return null;
    });
  loaded.set(name, next);
  return next;
}

/** Ouvre la sortie audio. À appeler depuis un geste. */
export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      context = new Ctor({ latencyHint: "interactive" });
    } catch {
      return;
    }
  }
  if (context.state !== "running") void context.resume().catch(() => undefined);
}

/** Le premier geste ouvre le son, et chaque retour au premier plan le rouvre. */
export function armAudio(): () => void {
  let warm = false;
  const open = () => {
    unlockAudio();
    if (warm || !context) return;
    warm = true;
    // Les fichiers viennent après le geste : il ne doit rien attendre.
    setTimeout(() => NAMES.forEach((name) => void load(name)), 1200);
  };
  const events = ["pointerdown", "keydown", "touchend"] as const;
  events.forEach((name) => window.addEventListener(name, open, { passive: true, capture: true }));
  return () => events.forEach((name) => window.removeEventListener(name, open, { capture: true }));
}

/**
 * iOS tait les pages quand le bouton silencieux est mis. Un appel passe
 * outre, comme une vraie application ; un message, non.
 */
function session(type: "playback" | "ambient" | "auto"): void {
  const audio = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  try {
    if (audio) audio.type = type;
  } catch {
    /* Safari ancien */
  }
}

async function start(name: SoundName, loop: boolean): Promise<AudioBufferSourceNode | null> {
  if (!context) unlockAudio();
  if (!context) return null;
  const buffer = await load(name);
  if (!buffer || !context) return null;
  if (context.state !== "running") await context.resume().catch(() => undefined);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  source.connect(context.destination);
  source.start();
  return source;
}

export function play(name: SoundName): void {
  if (!soundsOn()) return;
  // Un son qui n'a pas pu partir tout de suite ne doit pas partir plus tard.
  if (context && context.state === "suspended") void context.resume().catch(() => undefined);
  void start(name, false).catch(() => undefined);
}

export type Loop = { start: () => void; stop: () => void };

/** Un son qui tourne jusqu'à ce qu'on l'arrête : l'appel entrant, l'attente. */
export function loop(name: "appel" | "attente"): Loop {
  let turn = 0;
  let source: AudioBufferSourceNode | null = null;
  let buzz: ReturnType<typeof setInterval> | null = null;
  const rings = name === "appel";
  return {
    start() {
      const mine = ++turn;
      const app = native();
      if (rings && app) {
        // Le volume et le mode silencieux sont ceux d'un appel téléphonique.
        app.sonner(true);
        return;
      }
      if (rings) {
        session("playback");
        const shake = () => {
          try {
            navigator.vibrate?.([420, 180, 420, 180, 700]);
          } catch {
            /* pas de vibreur */
          }
        };
        shake();
        buzz = setInterval(shake, 4650);
      }
      void start(name, true).then((node) => {
        if (turn !== mine) node?.stop();
        else source = node;
      }).catch(() => undefined);
    },
    stop() {
      turn += 1;
      if (rings) native()?.sonner(false);
      if (buzz) {
        clearInterval(buzz);
        try {
          navigator.vibrate?.(0);
        } catch {
          /* rien à arrêter */
        }
      }
      buzz = null;
      try {
        source?.stop();
      } catch {
        /* déjà arrêté */
      }
      source = null;
      if (rings) session("auto");
    },
  };
}
