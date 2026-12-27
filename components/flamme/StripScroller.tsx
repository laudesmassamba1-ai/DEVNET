"use client";

import { useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";

/**
 * Le défilement horizontal à la souris, pour toutes les bandes du site.
 *
 * Une bande (statuts, tags, jours, vignettes) se balaie au doigt ; avec une
 * souris, rien ne permettait d'atteindre ce qui dépasse. Un seul écouteur,
 * monté dans la coque, repère la bande survolée : deux flèches s'y posent
 * et on peut l'attraper pour la tirer. Aucune page n'a rien à brancher.
 *
 * Les écrans tactiles gardent leur geste natif.
 */
const DRAG_START = 6;

type Hover = { left: number; right: number; mid: number; back: boolean; next: boolean };

function stripOf(target: EventTarget | null): HTMLElement | null {
  let node = target instanceof Element ? (target as HTMLElement) : null;
  while (node && node !== document.body) {
    if (node.scrollWidth - node.clientWidth > 8 && node.clientHeight < 460) {
      const overflow = getComputedStyle(node).overflowX;
      if (overflow === "auto" || overflow === "scroll") return node;
    }
    node = node.parentElement;
  }
  return null;
}

export function StripScroller() {
  const [hover, setHover] = useState<Hover | null>(null);
  const strip = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    let drag: { x: number; from: number; moved: boolean } | null = null;

    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const node = strip.current;
        if (!node?.isConnected) return setHover(null);
        const box = node.getBoundingClientRect();
        /* Le repère glissant des onglets est le premier enfant, mais pas un onglet. */
        const child = node.querySelector(":scope > :not(.slide-mark)")?.getBoundingClientRect() ?? box;
        const max = node.scrollWidth - node.clientWidth;
        if (max <= 8) return setHover(null);
        setHover({
          left: Math.max(0, box.left),
          right: Math.min(window.innerWidth, box.right),
          mid: child.top + child.height / 2,
          back: node.scrollLeft > 4,
          next: node.scrollLeft < max - 4,
        });
      });
    };

    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || drag) return;
      const target = event.target as Element | null;
      if (target?.closest?.(".strip-arrow")) return;
      const next = stripOf(target);
      if (next === strip.current) return;
      strip.current = next;
      if (next) place();
      else setHover(null);
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      const node = stripOf(event.target);
      // Dans du code ou un champ, tirer sert à sélectionner du texte.
      if (!node || (event.target as Element).closest("pre, code, input, textarea, [contenteditable], table")) return;
      strip.current = node;
      drag = { x: event.clientX, from: node.scrollLeft, moved: false };
    };
    const onMove = (event: PointerEvent) => {
      if (!drag || !strip.current) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < DRAG_START) return;
      if (!drag.moved) {
        drag.moved = true;
        document.documentElement.classList.add("strip-dragging");
        strip.current.style.scrollSnapType = "none";
      }
      strip.current.scrollLeft = drag.from - dx;
    };
    const onUp = () => {
      if (drag?.moved) {
        // Le relâchement d'un tirer n'est pas un clic sur la vignette.
        const stop = (event: MouseEvent) => {
          event.preventDefault();
          event.stopPropagation();
        };
        window.addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
        document.documentElement.classList.remove("strip-dragging");
        if (strip.current) strip.current.style.scrollSnapType = "";
      }
      drag = null;
    };
    // Le navigateur déplace sinon le lien ou l'image au lieu de la bande.
    const onDragStart = (event: DragEvent) => {
      if (drag && !(event.target as Element).closest?.("[draggable='true']")) event.preventDefault();
    };

    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
      document.documentElement.classList.remove("strip-dragging");
    };
  }, []);

  if (!hover) return null;
  const go = (way: 1 | -1) => {
    const node = strip.current;
    if (!node) return;
    const calm =
      document.documentElement.dataset.reduceMotion === "true" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({ left: way * Math.max(160, node.clientWidth * 0.75), behavior: calm ? "auto" : "smooth" });
  };

  /* Les flèches doublent un geste déjà possible au clavier (la tabulation
     amène chaque élément à l'écran) : elles restent hors de l'ordre. */
  return (
    <>
      {hover.back ? (
        <button
          type="button"
          tabIndex={-1}
          className="strip-arrow"
          aria-label="Défiler vers la gauche"
          style={{ left: hover.left + 6, top: hover.mid }}
          onClick={() => go(-1)}
        >
          <FxIcon name="back" size={20} />
        </button>
      ) : null}
      {hover.next ? (
        <button
          type="button"
          tabIndex={-1}
          className="strip-arrow strip-arrow--next"
          aria-label="Défiler vers la droite"
          style={{ left: hover.right - 44, top: hover.mid }}
          onClick={() => go(1)}
        >
          <FxIcon name="back" size={20} />
        </button>
      ) : null}
    </>
  );
}
