/**
 * L'apparence de DevNet : une seule direction artistique, deux lumières.
 *
 *   sombre — le noir de la maquette. C'est la lecture par défaut.
 *   clair  — la même maquette, fond clair, pour lire dehors.
 *
 * Le choix vit sur l'appareil. Le script de `app/layout.tsx` le pose sur
 * `<html data-mode>` avant la première peinture : aucun clignotement.
 *
 * La clé a changé le 26/12 avec le retour du noir par défaut : un ancien
 * « clair » enregistré avant cette date ne doit pas masquer la nouvelle DA.
 */
import { PWA_MODE_COLORS } from "@/lib/pwa";

export type Mode = "sombre" | "clair";

export const DEFAULT_MODE: Mode = "sombre";
export const MODE_KEY = "devnet:apparence";
export const MODE_EVENT = "devnet:apparence";

function setMode(mode: Mode): void {
  document.documentElement.dataset.mode = mode;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", PWA_MODE_COLORS[mode]);
  }
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* stockage indisponible : le choix tient pour la session. */
  }
  window.dispatchEvent(new Event(MODE_EVENT));
}

/** Bascule la lumière ; un thème se fond dans l'autre. */
export function applyMode(mode: Mode): void {
  const root = document.documentElement;
  const calm =
    root.dataset.reduceMotion === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || mode === root.dataset.mode || typeof document.startViewTransition !== "function") {
    setMode(mode);
    return;
  }
  root.dataset.vt = "mode";
  const run = document.startViewTransition(() => setMode(mode));
  void run.finished.finally(() => delete root.dataset.vt);
}
