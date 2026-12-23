"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Clair ou sombre, pour le thème flamme. Le clair est la lecture par
 * défaut ; le sombre se choisit et se garde dans `localStorage`. Le script
 * d'avant-peinture de `app/layout.tsx` pose `data-mode` sur `<html>` avant
 * le premier rendu : pas de flash blanc pour qui a choisi le sombre.
 */
export const MODE_KEY = "devnet:mode";
const MODE_EVENT = "devnet:mode";

export type FlammeMode = "clair" | "sombre";

function read(): FlammeMode {
  if (typeof document === "undefined") return "clair";
  return document.documentElement.dataset.mode === "sombre" ? "sombre" : "clair";
}

function subscribe(onChange: () => void) {
  window.addEventListener(MODE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MODE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useFlammeMode(): [FlammeMode, () => void] {
  const mode = useSyncExternalStore(subscribe, read, () => "clair" as FlammeMode);
  const toggle = useCallback(() => {
    const next: FlammeMode = read() === "sombre" ? "clair" : "sombre";
    const root = document.documentElement;
    if (next === "sombre") root.dataset.mode = "sombre";
    else delete root.dataset.mode;
    const color = next === "sombre" ? "#0D0E10" : "#F6F5F3";
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      /* stockage refusé : le choix vaut pour cette page seulement */
    }
    window.dispatchEvent(new Event(MODE_EVENT));
  }, []);
  return [mode, toggle];
}
