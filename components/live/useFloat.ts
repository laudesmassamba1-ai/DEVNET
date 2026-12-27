"use client";

import { useCallback, useEffect, useRef } from "react";
import { haptic } from "@/lib/haptics";
import { stillness } from "@/lib/ui/motion";

type Point = { x: number; y: number };
const MARGIN = 12;
/** Assez près d'un bord : on s'y range. */
const NEAR = 36;
const STEP = 32;

/**
 * Un panneau qu'on pose où l'on veut dans la fenêtre.
 *
 * Il suit le doigt par `transform`, sans passer par React. Lâché, il continue un
 * peu sur sa lancée, reste dans l'écran et se range au bord s'il en est près. Sa
 * place se garde en proportion : la fenêtre peut changer de taille.
 */
export function useFloat(key: string, { edge = false, foot = 0 }: {
  /** Toujours contre un côté : une pastille au milieu cacherait ce qu'on lit. */
  edge?: boolean;
  /** Ce qu'il ne doit pas couvrir en bas de l'écran. */
  foot?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const at = useRef<Point>({ x: 0, y: 0 });
  const share = useRef<Point>({ x: 1, y: 1 });
  const held = useRef<{ from: Point; start: Point; trail: { t: number; x: number; y: number }[]; moved: boolean } | null>(null);

  /** Quand le dernier glissé s'est terminé. */
  const moved = useRef(-1000);

  const room = useCallback(() => {
    const el = ref.current;
    return { w: Math.max(0, innerWidth - (el?.offsetWidth ?? 0) - MARGIN * 2), h: Math.max(0, innerHeight - (el?.offsetHeight ?? 0) - MARGIN * 2 - foot) };
  }, [foot]);

  const put = useCallback((point: Point) => {
    at.current = point;
    if (ref.current) ref.current.style.transform = `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)`;
  }, []);

  /** Range le panneau dans l'écran, et retient sa place. */
  const settle = useCallback(
    (to: Point, glide: boolean) => {
      const { w, h } = room();
      const within = (value: number, most: number) => {
        const inside = Math.min(MARGIN + most, Math.max(MARGIN, value));
        return inside - MARGIN < NEAR ? MARGIN : MARGIN + most - inside < NEAR ? MARGIN + most : inside;
      };
      const x = edge ? (to.x - MARGIN < w / 2 ? MARGIN : MARGIN + w) : within(to.x, w);
      const end = { x, y: within(to.y, h) };
      const from = at.current;
      put(end);
      share.current = { x: w ? (end.x - MARGIN) / w : 0, y: h ? (end.y - MARGIN) / h : 0 };
      try {
        localStorage.setItem(key, JSON.stringify(share.current));
      } catch {
        /* sans mémoire, il reprend sa place de départ */
      }
      if (!glide || stillness() || (from.x === end.x && from.y === end.y)) return;
      const line = (point: Point) => ({ transform: `translate(${point.x}px, ${point.y}px)` });
      ref.current?.animate([line(from), line(end)], { duration: 380, easing: "cubic-bezier(.22, .8, .25, 1)" });
    },
    [edge, key, put, room],
  );

  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(key) ?? "null") as Point | null;
      if (kept && Number.isFinite(kept.x) && Number.isFinite(kept.y)) share.current = kept;
    } catch {
      /* place de départ : en bas à droite */
    }
    const place = () => {
      if (held.current) return;
      const { w, h } = room();
      put({ x: MARGIN + w * Math.min(1, Math.max(0, share.current.x)), y: MARGIN + h * Math.min(1, Math.max(0, share.current.y)) });
    };
    place();
    const watch = new ResizeObserver(place);
    if (ref.current) watch.observe(ref.current);
    window.addEventListener("resize", place);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [key, put, room]);

  const drop = () => {
    const grab = held.current;
    held.current = null;
    if (!grab?.moved) return;
    moved.current = performance.now();
    delete ref.current?.dataset.held;
    // La lancée des derniers instants : le panneau finit son geste.
    const [first, last] = [grab.trail[0], grab.trail.at(-1)];
    const dt = first && last ? Math.max(16, last.t - first.t) : 16;
    const throwBy = (a = 0, b = 0) => ((b - a) / dt) * 140;
    settle({ x: at.current.x + throwBy(first?.x, last?.x), y: at.current.y + throwBy(first?.y, last?.y) }, true);
    haptic("light");
  };

  /** À poser sur la prise. Un bouton qui s'y trouve garde son clic. */
  const grip = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || (event.target as Element).closest("[data-still]")) return;
      held.current = { from: { x: event.clientX, y: event.clientY }, start: at.current, trail: [], moved: false };
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const grab = held.current;
      if (!grab) return;
      const [dx, dy] = [event.clientX - grab.from.x, event.clientY - grab.from.y];
      if (!grab.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        grab.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        if (ref.current) ref.current.dataset.held = "";
      }
      grab.trail.push({ t: event.timeStamp, x: event.clientX, y: event.clientY });
      while (grab.trail.length > 2 && event.timeStamp - grab.trail[0].t > 90) grab.trail.shift();
      put({ x: grab.start.x + dx, y: grab.start.y + dy });
    },
    onPointerUp: drop,
    onPointerCancel: drop,
    onClickCapture: (event: React.MouseEvent) => {
      // Un glissé n'est pas un clic.
      if (performance.now() - moved.current < 60) event.stopPropagation();
    },
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move) return;
    event.preventDefault();
    const far = event.shiftKey ? 4000 : edge && move[0] ? 4000 : STEP + (move[0] ? 0 : NEAR);
    settle({ x: at.current.x + move[0] * far, y: at.current.y + move[1] * far }, true);
  };

  return { ref, grip, onKeyDown };
}
