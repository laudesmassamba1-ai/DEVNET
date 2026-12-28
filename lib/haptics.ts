/**
 * Le toucher de DevNet : une sensation par famille de gestes.
 *
 * Trois chemins, du plus fin au plus simple :
 * - l'application Android rend chaque sensation avec le moteur du téléphone,
 *   intensité comprise (`android/src/app/devnet/Haptics.java`) ; si le pont
 *   échoue, le navigateur prend le relais ;
 * - Android dans le navigateur n'a que la durée : une impulsion longue se sent
 *   plus fort qu'une courte ;
 * - iOS (17.4 et plus) n'expose aucun vibreur aux sites. Depuis iOS 26.5,
 *   seul un appui réel sur un interrupteur natif vibre : on pose donc un
 *   interrupteur invisible sur chaque commande (`armIosTaps`). Le clic par
 *   script reste un secours pour les gestes qui n'ont pas d'élément à couvrir.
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
  select: 12,
  light: 18,
  medium: 30,
  heavy: 50,
  success: [18, 60, 30],
  warning: [30, 70, 30],
  error: [35, 45, 35, 45, 50],
  rise: [8, 24, 10, 22, 14, 20, 26],
  connect: [20, 60, 40],
  end: [50, 60, 20],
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

const TRIGGER = "data-haptic-trigger";
const TARGETS = [
  "button",
  "summary",
  "[role='button']",
  "[role='tab']",
  "[role='switch']",
  "[role='radio']",
  "[role='option']",
  "[role='menuitem']",
  "[aria-pressed]",
  "[aria-expanded]",
  "[data-haptic]",
].join(",");

let last = 0;
let overlayTapAt = 0;
let armed = false;
let fallback: HTMLInputElement | null = null;

export function hapticsOn(): boolean {
  try {
    return localStorage.getItem(VIBRATION_KEY) !== "non";
  } catch {
    return true;
  }
}

function iosSwitch(): HTMLInputElement {
  if (fallback) return fallback;
  const label = document.createElement("label");
  label.setAttribute(TRIGGER, "");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText =
    "all:unset;position:fixed;left:-9999px;top:-9999px;width:2px;height:2px;overflow:hidden;pointer-events:none;";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  input.style.cssText = "position:absolute;width:1px;height:1px;margin:0;visibility:hidden;";
  input.addEventListener("click", (event) => event.stopPropagation());
  label.append(input);
  document.body.append(label);
  fallback = input;
  return input;
}

function iosTap(): void {
  iosSwitch().click();
}

/**
 * iOS ne joue le tic d'un interrupteur que si le doigt touche vraiment le
 * libellé qui le porte. On couvre donc chaque commande d'une étiquette
 * transparente reliée à un interrupteur caché : l'appui réel vibre, le clic
 * continue jusqu'au bouton, et le geste de défilement reste possible.
 */
function attachTap(element: HTMLElement): void {
  if (!element.matches(TARGETS)) return;
  if (element.dataset.haptic === "none") return;
  if (element.matches(":disabled, [aria-disabled='true']")) return;
  if (element.getAttribute("aria-hidden") === "true") return;
  if (element.querySelector(`:scope > [${TRIGGER}]`)) return;
  if (element.closest("[aria-hidden='true'], [inert]")) return;
  // Un conteneur qui porte d'autres commandes garde ses enfants cliquables :
  // seules les commandes terminales reçoivent un interrupteur.
  if (
    element.querySelector(
      "a[href], button, input, select, textarea, summary, [role='button'], [role='tab'], [role='switch'], [role='radio'], [role='option'], [role='menuitem']",
    )
  ) {
    return;
  }
  const label = document.createElement("label");
  label.setAttribute(TRIGGER, "");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText =
    "all:unset;position:absolute;inset:0;display:block;z-index:1;touch-action:manipulation;-webkit-tap-highlight-color:transparent;";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  input.style.cssText =
    "all:unset;position:absolute;width:1px;height:1px;margin:0;visibility:hidden;";
  // L'activation du libellé renvoie un clic vers l'interrupteur : il ne doit
  // pas remonter une seconde fois jusqu'à la commande.
  input.addEventListener("click", (event) => event.stopPropagation());
  label.addEventListener("click", (event) => {
    if (element.matches(":disabled, [aria-disabled='true']") || element.dataset.haptic === "none") {
      label.remove();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!hapticsOn()) event.preventDefault();
  });
  label.append(input);
  if (getComputedStyle(element).position === "static") element.style.position = "relative";
  element.append(label);
}

function sweep(root: Element): void {
  const control = root.closest(TARGETS);
  if (control instanceof HTMLElement) attachTap(control);
  if (root.matches(TARGETS)) attachTap(root as HTMLElement);
  root.querySelectorAll<HTMLElement>(TARGETS).forEach(attachTap);
}

/** Couvre les commandes de la page, y compris celles rendues plus tard. */
export function armIosTaps(): () => void {
  if (typeof window === "undefined" || !isIos() || native()) return () => {};
  if (armed) return () => {};
  armed = true;

  const seen = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (target?.closest?.(`[${TRIGGER}]`)) overlayTapAt = Date.now();
  };
  document.addEventListener("click", seen, true);
  sweep(document.body);

  let queued = false;
  const pending = new Set<Element>();
  const watch = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element && !node.hasAttribute(TRIGGER)) pending.add(node);
      }
    }
    if (!pending.size || queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      const roots = [...pending];
      pending.clear();
      for (const root of roots) if (root.isConnected) sweep(root);
    });
  });
  watch.observe(document.body, { childList: true, subtree: true });

  return () => {
    watch.disconnect();
    document.removeEventListener("click", seen, true);
    for (const node of document.querySelectorAll(`[${TRIGGER}]`)) {
      node.remove();
    }
    fallback = null;
    armed = false;
  };
}

export function haptic(kind: HapticKind = "light"): void {
  if (typeof window === "undefined" || !hapticsOn()) return;
  const now = Date.now();
  // Un geste déclenche parfois deux retours : le premier suffit.
  if (now - last < 45) return;
  last = now;

  const app = native();
  if (app) {
    try {
      app.vibrer(kind);
      return;
    } catch {
      /* application plus ancienne ou pont refusé : le navigateur prend le relais */
    }
  }

  if (isIos()) {
    try {
      // L'interrupteur posé sur la commande a déjà joué le tic de l'appui.
      if (now - overlayTapAt < 150) return;
      for (const at of TAPS[kind]) {
        if (at === 0) iosTap();
        else setTimeout(iosTap, at);
      }
    } catch {
      /* un appareil qui refuse la vibration n'est pas une panne */
    }
    return;
  }

  try {
    if (typeof navigator.vibrate === "function") navigator.vibrate(PATTERNS[kind]);
  } catch {
    /* un appareil qui refuse la vibration n'est pas une panne */
  }
}
