"use client";

import { useEffect, useRef } from "react";
import { haptic } from "@/lib/haptics";
import { invalidateCache } from "@/lib/queryCache";

export const REFRESH_EVENT = "devnet:actualiser";
const FAR = 76;
const REACH = 118;

/**
 * Tirer vers le bas pour actualiser.
 *
 * Une corde est tendue en haut de l'écran. Le doigt la plie ; à bout de course
 * elle vibre et la page se relit quand on lâche. Elle ne prend la main qu'en
 * haut du défilement, et rend le geste dès que le doigt remonte.
 */
export function PullLine({ screen }: { screen: React.RefObject<HTMLElement | null> }) {
  const line = useRef<SVGPathElement>(null);
  const box = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = screen.current;
    const path = line.current;
    const svg = box.current;
    if (!el || !path || !svg || !window.matchMedia("(pointer: coarse)").matches) return;
    let from: { x: number; y: number } | null = null;
    let pulled = 0;
    let armed = false;
    let frame = 0;

    const draw = (depth: number, at = 0.5) => {
      const w = el.clientWidth;
      svg.style.opacity = String(Math.min(1, depth / 24));
      path.setAttribute("d", `M0 2Q${(w * at).toFixed(1)} ${(depth * 1.7 + 2).toFixed(1)} ${w} 2`);
      path.style.strokeWidth = String(depth > FAR ? 5 : 3);
    };
    /** La corde lâchée oscille deux fois, de moins en moins fort. */
    const release = (depth: number, at: number) => {
      const start = performance.now();
      const step = (now: number) => {
        const t = (now - start) / 420;
        if (t >= 1) return draw(0);
        draw(Math.abs(depth * Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2), at);
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const onStart = (event: TouchEvent) => {
      const [touch] = event.touches;
      // Une liste ou un volet qui défile sous le doigt garde son geste.
      let node = event.target as HTMLElement | null;
      while (node && node !== el) {
        if (node.scrollTop > 0 || node.closest("textarea, input, [contenteditable='true']")) return;
        node = node.parentElement;
      }
      if (event.touches.length !== 1 || el.scrollTop > 0) return;
      from = { x: touch.clientX, y: touch.clientY };
      armed = false;
    };
    const onMove = (event: TouchEvent) => {
      if (!from) return;
      const [touch] = event.touches;
      const dy = touch.clientY - from.y;
      if (dy <= 0 || Math.abs(touch.clientX - from.x) > dy * 0.9 || el.scrollTop > 0) {
        if (pulled) release(pulled, 0.5);
        pulled = 0;
        from = null;
        return;
      }
      cancelAnimationFrame(frame);
      pulled = REACH * (1 - Math.exp(-dy / 150));
      draw(pulled, touch.clientX / el.clientWidth);
      const ready = pulled > FAR;
      if (ready !== armed) haptic(ready ? "medium" : "select");
      armed = ready;
    };
    const onEnd = (event: TouchEvent) => {
      if (!from) return;
      from = null;
      const depth = pulled;
      pulled = 0;
      if (!depth) return;
      release(depth, (event.changedTouches[0]?.clientX ?? 0) / el.clientWidth);
      if (!armed) return;
      invalidateCache();
      window.dispatchEvent(new Event(REFRESH_EVENT));
      window.dispatchEvent(new Event("devnet:unread-changed"));
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [screen]);

  return (
    <svg ref={box} className="pull-line" aria-hidden="true">
      <path ref={line} d="" />
    </svg>
  );
}
