"use client";

import { useCallback, useEffect, useState } from "react";
import { isDesktop, setWindowFullscreen } from "@/lib/desktop";

type Root = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
type Turning = ScreenOrientation & { lock?: (to: "landscape") => Promise<void> };

/**
 * Le plein écran d'un direct.
 *
 * C'est la page entière qui passe en plein écran, pas la vidéo : les feuilles et
 * les commandes restent utilisables. Là où le navigateur ne le permet pas
 * (iPhone), la salle prend quand même toute la fenêtre. Une image large sur un
 * téléphone tenu droit se couche : par l'appareil s'il l'accepte, sinon par nous.
 */
export function useFull(wide: boolean): { full: boolean; turned: boolean; toggle: () => void } {
  const [full, setFull] = useState(false);
  /** Vrai une fois que l'appareil a eu sa chance de tourner l'écran lui-même. */
  const [settled, setSettled] = useState(false);
  const [upright, setUpright] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(orientation: portrait) and (pointer: coarse)");
    const read = () => setUpright(media.matches);
    read();
    media.addEventListener("change", read);
    return () => media.removeEventListener("change", read);
  }, []);

  const leave = useCallback(() => {
    setFull(false);
    setSettled(false);
    screen.orientation?.unlock?.();
    if (isDesktop()) void setWindowFullscreen(false);
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);

  const enter = useCallback(async () => {
    setFull(true);
    if (isDesktop()) return void setWindowFullscreen(true);
    const root = document.documentElement as Root;
    const ask = root.requestFullscreen ?? root.webkitRequestFullscreen;
    try {
      await ask?.call(root);
      if (wide) await (screen.orientation as Turning | undefined)?.lock?.("landscape");
    } catch {
      /* refusé ou inconnu : la salle remplit la fenêtre */
    }
    setSettled(true);
  }, [wide]);

  useEffect(() => {
    if (!full) return;
    const onChange = () => {
      // Sorti par Échap ou par le geste du système : la salle suit.
      if (!document.fullscreenElement) leave();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("[role='dialog'], [role='alertdialog']")) leave();
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [full, leave]);

  // Quitter la salle quitte le plein écran.
  useEffect(
    () => () => {
      screen.orientation?.unlock?.();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  return { full, turned: full && settled && wide && upright, toggle: () => (full ? leave() : void enter()) };
}
