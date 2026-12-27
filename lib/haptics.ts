/**
 * Le toucher de DevNet : une sensation par famille de gestes.
 *
 * Trois chemins, du plus fin au plus simple :
 * - l'application Android rend chaque sensation avec le moteur du téléphone,
 *   intensité comprise (`android/src/app/devnet/Haptics.java`) ;
 * - Android dans le navigateur n'a que la durée : une impulsion longue se sent
 *   plus fort qu'une courte ;
 * - iOS (17.4 et plus) n'expose aucun vibreur aux sites, mais son interrupteur
 *   natif « tape » quand il bascule : on en bascule un, invisible.
 *
 * Une vibration accompagne, elle n'informe jamais seule.
 */
import { isIos, native } from "@/lib/native";

export type HapticKind =
  | "select"
  | "light"
  | "medium"
  | "heavy"
  | "success"
  | "warning"
  | "error"
  | "rise"
  | "connect"
  | "end";

export const VIBRATION_KEY = "devnet:vibrations";

const PATTERNS: Record<HapticKind, number | number[]> = {
  select: 5,
  light: 9,
  medium: 18,
  heavy: 34,
  success: [12, 55, 22],
  warning: [22, 70, 22],
  error: [28, 45, 28, 45, 40],
  rise: [4, 26, 8, 22, 14, 18, 24],
  connect: [14, 60, 34],
  end: [40, 60, 16],
};

/** Moments des coups sur iOS, qui ne connaît qu'une seule force. */
const TAPS: Record<HapticKind, number[]> = {
  select: [0],
  light: [0],
  medium: [0],
  heavy: [0, 28],
  success: [0, 90],
  warning: [0, 120],
  error: [0, 80, 160],
  rise: [0, 60, 110],
  connect: [0, 90],
  end: [0, 110],
};

let last = 0;
let knob: HTMLLabelElement | null = null;

export function hapticsOn(): boolean {
  try {
    return localStorage.getItem(VIBRATION_KEY) !== "non";
  } catch {
    return true;
  }
}

function iosTap(): void {
  if (!knob) {
    knob = document.createElement("label");
    knob.setAttribute("aria-hidden", "true");
    knob.style.display = "none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    knob.append(input);
    document.head.append(knob);
  }
  knob.click();
}

export function haptic(kind: HapticKind = "light"): void {
  if (typeof window === "undefined" || !hapticsOn()) return;
  const now = Date.now();
  // Un geste déclenche parfois deux retours : le premier suffit.
  if (now - last < 45) return;
  last = now;
  try {
    const app = native();
    if (app) app.vibrer(kind);
    else if ("vibrate" in navigator) navigator.vibrate(PATTERNS[kind]);
    else if (isIos()) for (const at of TAPS[kind]) setTimeout(iosTap, at);
  } catch {
    /* un appareil qui refuse la vibration n'est pas une panne */
  }
}
