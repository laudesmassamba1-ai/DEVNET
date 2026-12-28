"use client";

import { useEffect } from "react";
import { armIosTaps, haptic, type HapticKind } from "@/lib/haptics";
import { native } from "@/lib/native";
import { armAudio } from "@/lib/sounds";

/**
 * Le son s'ouvre au premier geste, et les commandes répondent sous le doigt :
 * un onglet ou un interrupteur effleure, une action principale appuie. Un
 * composant qui veut autre chose appelle `haptic` lui-même, ou pose
 * `data-haptic` ; son retour passe avant celui-ci.
 */
export function Senses() {
  useEffect(() => {
    const disarm = armAudio();
    const releaseTaps = armIosTaps();
    const onClick = (event: MouseEvent) => {
      const el = (event.target as Element | null)?.closest?.<HTMLElement>("button, a, [role], summary, label:not([data-haptic-trigger])");
      if (!el || el.matches(":disabled, [aria-disabled='true']")) return;
      const asked = el.dataset.haptic as HapticKind | "none" | undefined;
      if (asked === "none") return;
      if (asked) return haptic(asked);
      if (el.matches("[role='tab'], [role='switch'], [role='radio'], [role='option'], [role='menuitem'], [aria-pressed], [aria-expanded], summary")) return haptic("select");
      if (el.matches("button[type='submit'], .btn.pri")) haptic("medium");
    };
    window.addEventListener("click", onClick);

    // La barre d'état de l'application Android suit l'apparence choisie.
    const root = document.documentElement;
    const bars = () => native()?.barres(root.dataset.mode !== "clair");
    bars();
    const watch = new MutationObserver(bars);
    watch.observe(root, { attributes: true, attributeFilter: ["data-mode"] });
    return () => {
      disarm();
      releaseTaps();
      watch.disconnect();
      window.removeEventListener("click", onClick);
    };
  }, []);
  return null;
}
