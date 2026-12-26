"use client";

import { useSyncExternalStore } from "react";
import { applyMode, DEFAULT_MODE, MODE_EVENT, MODE_KEY, type Mode } from "@/lib/apparence";

function subscribe(onChange: () => void): () => void {
  // Un autre onglet a changé d'apparence : celui-ci suit.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== MODE_KEY) return;
    document.documentElement.dataset.mode = event.newValue === "clair" ? "clair" : DEFAULT_MODE;
    onChange();
  };
  window.addEventListener(MODE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MODE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

const current = (): Mode =>
  document.documentElement.dataset.mode === "clair" ? "clair" : "sombre";

export function useMode(): [Mode, (mode: Mode) => void] {
  return [useSyncExternalStore(subscribe, current, () => DEFAULT_MODE), applyMode];
}
