"use client";

import { useEffect } from "react";
import { notePress } from "@/lib/ui/bloom";
import { settle, stillness } from "@/lib/ui/motion";

/** Les boutons pleins : ceux qui engagent une action. */
const TARGETS = ".btn, .ev-cta, .lv-cta, .fab, .btn-flamme, .btn-out, .fx-btn, .s18-go";
const SVG = "http://www.w3.org/2000/svg";
const MS = 520;

/**
 * La réponse d'un bouton : un trait part du point touché, fait le tour de sa
 * forme par les deux côtés et se referme à l'opposé.
 *
 * Le bouton, lui, ne bouge pas : ni enfoncement, ni inclinaison. Un seul
 * écouteur pour toute l'application, et un seul trait à la fois.
 */
export function Trace() {
  useEffect(() => {
    let live: SVGSVGElement | null = null;
    let follow: ResizeObserver | null = null;
    const clear = () => {
      follow?.disconnect();
      live?.remove();
      live = null;
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      notePress(event.target);
      const button = event.target.closest<HTMLElement>(TARGETS);
      if (!button || button.matches(":disabled,[aria-disabled='true']") || stillness()) return;
      clear();
      const box = button.getBoundingClientRect();
      const gap = 3.5;
      const round = parseFloat(getComputedStyle(button).borderTopLeftRadius) || 0;
      const svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("class", "trace");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(SVG, "path");
      /* Un bouton qui change d'état change souvent de largeur : le trait le suit. */
      const fit = () => {
        const at = button.getBoundingClientRect();
        const w = at.width + gap * 2;
        const h = at.height + gap * 2;
        const r = Math.min(round + gap, w / 2, h / 2);
        svg.style.cssText = `left:${at.left - gap - 2}px;top:${at.top - gap - 2}px;width:${w + 4}px;height:${h + 4}px`;
        path.setAttribute(
          "d",
          `M${2 + r} 2H${2 + w - r}A${r} ${r} 0 0 1 ${2 + w} ${2 + r}V${2 + h - r}A${r} ${r} 0 0 1 ${2 + w - r} ${2 + h}H${2 + r}A${r} ${r} 0 0 1 2 ${2 + h - r}V${2 + r}A${r} ${r} 0 0 1 ${2 + r} 2Z`,
        );
      };
      fit();
      svg.append(path);
      document.body.append(svg);
      live = svg;
      follow = new ResizeObserver(fit);
      follow.observe(button);
      const length = path.getTotalLength();
      path.setAttribute("pathLength", "1000");
      const total = 1000;
      const x = event.clientX - box.left + gap + 2;
      const y = event.clientY - box.top + gap + 2;
      let from = 0;
      let least = Infinity;
      for (let i = 0; i < 48; i++) {
        const p = path.getPointAtLength((length * i) / 48);
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < least) {
          least = d;
          from = (total * i) / 48;
        }
      }
      const steps = 14;
      const run = path.animate(
        Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps;
          const size = total * settle(Math.min(1, t * 1.3));
          return {
            strokeDasharray: `${size.toFixed(1)}px ${(total - size + 0.1).toFixed(1)}px`,
            strokeDashoffset: `${(size / 2 - from).toFixed(1)}px`,
            opacity: t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45,
          };
        }),
        { duration: MS, easing: "linear", fill: "both" },
      );
      run.onfinish = () => {
        if (live === svg) clear();
      };
    };
    document.addEventListener("pointerdown", onDown, { passive: true, capture: true });
    // Le trait est posé sur l'écran : si la page défile, il ne suit pas.
    document.addEventListener("scroll", clear, { passive: true, capture: true });
    return () => {
      clear();
      document.removeEventListener("pointerdown", onDown, { capture: true });
      document.removeEventListener("scroll", clear, { capture: true });
    };
  }, []);
  return null;
}
