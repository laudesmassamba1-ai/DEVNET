"use client";

import { useRef } from "react";
import { haptic } from "@/lib/haptics";

const TAKEN = 56;

/**
 * Au doigt : tirer un message vers la droite pour y répondre, le tenir pour
 * ouvrir ses actions. Le déplacement s'écrit sur l'élément, sans rendu.
 */
export function useSwipe({ live, onReply, onHold, off }: { live: boolean; onReply: () => void; onHold: () => void; off?: boolean }) {
  const line = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; on: boolean; timer: number } | null>(null);
  const drop = (reply: boolean) => {
    const state = drag.current;
    if (!state) return;
    window.clearTimeout(state.timer);
    drag.current = null;
    const el = line.current;
    if (!el) return;
    el.style.transition = "";
    el.style.transform = "";
    el.style.removeProperty("--pull");
    if (reply && state.dx >= TAKEN) onReply();
  };
  const handlers = off ? {} : {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" || !e.isPrimary) return;
      drag.current = {
        x: e.clientX, y: e.clientY, dx: 0, on: false,
        timer: window.setTimeout(() => { drop(false); haptic("medium"); onHold(); }, 420),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const state = drag.current;
      const el = line.current;
      if (!state || !el) return;
      const dx = e.clientX - state.x;
      const dy = Math.abs(e.clientY - state.y);
      if (!state.on) {
        if (dy > 10 || dx < -10) return drop(false);
        if (dx < 10 || dy > dx || !live) return;
        state.on = true;
        window.clearTimeout(state.timer);
        el.setPointerCapture(e.pointerId);
        el.style.transition = "none";
      }
      const before = state.dx;
      state.dx = Math.max(0, dx - 10);
      // Passé le seuil, le message résiste : on sent que le geste est pris.
      const shown = state.dx < TAKEN ? state.dx : TAKEN + (state.dx - TAKEN) * 0.25;
      el.style.transform = `translateX(${shown}px)`;
      el.style.setProperty("--pull", String(Math.min(1, state.dx / TAKEN)));
      if (before < TAKEN && state.dx >= TAKEN) haptic("light");
    },
    onPointerUp: () => drop(true),
    onPointerCancel: () => drop(false),
  };
  return { line, handlers };
}
