"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Le repère d'une barre d'onglets : un aplat qui voyage de l'onglet quitté à
 * l'onglet ouvert.
 *
 * Il se pose en premier enfant de la barre et cherche lui-même l'élément
 * retenu (`aria-selected`, `aria-current` ou `aria-pressed`). Il occupe toute
 * la barre et n'en montre qu'une fenêtre (`clip-path`) : le bord de tête a une
 * courte avance, la pastille s'allonge à peine puis reprend sa
 * forme — sans jamais écraser ses coins, ce qu'un `scaleX` ferait.
 *
 * Au repos, l'onglet ouvert peint lui-même son fond (`--mark`) : son mot ne
 * dépend jamais d'un voisin pour être lisible. Le repère ne le relaie que le
 * temps du trajet (`data-moving`).
 *
 * Tant qu'il n'a pas mesuré, la barre garde son style d'onglet actif
 * habituel (`[data-mark]` n'est posé qu'après) : sans script, rien ne manque.
 */

type Box = { l: number; t: number; r: number; b: number; round: number; color: string };

const SELECTED = '[aria-selected="true"],[aria-current="page"],[aria-pressed="true"],[aria-checked="true"]';
const TRAVEL = 380;
/** Dernière place connue d'un repère dont la barre est remontée à chaque page. */
const memory = new Map<string, Box>();

/** Départ et arrivée doux, sans dépassement : le bord de tête a une courte avance. */
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10));
const lead = (t: number) => ease(Math.min(1, t * 1.16));
const trail = (t: number) => ease(Math.max(0, t * 1.16 - 0.16));

function between(from: Box, to: Box, t: number): Box {
  const right = to.l + to.r >= from.l + from.r;
  const down = to.t + to.b >= from.t + from.b;
  const mix = (a: number, b: number, first: boolean) => a + (b - a) * (first ? lead(t) : trail(t));
  return {
    l: mix(from.l, to.l, !right),
    r: mix(from.r, to.r, right),
    t: mix(from.t, to.t, !down),
    b: mix(from.b, to.b, down),
    round: from.round + (to.round - from.round) * Math.min(1, t * 2),
    color: to.color,
  };
}

function reduced() {
  return (
    document.documentElement.dataset.reduceMotion === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function SlideMark({
  on,
  id,
  line = 0,
  tone,
}: {
  /** L'onglet ouvert : tout changement fait voyager le repère. */
  on: string | number | boolean | null | undefined;
  /** Nomme une barre remontée à chaque page (la colonne de gauche). */
  id?: string;
  /** Épaisseur du trait, pour des onglets soulignés au lieu de pastilles. */
  line?: number;
  /** Couleur de l'aplat, si ce n'est pas celle de la marque. */
  tone?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const trip = useRef<{ from: Box; to: Box; at: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    host.dataset.mark = line ? "line" : "fill";

    const offset = (node: HTMLElement) => {
      let l = 0;
      let t = 0;
      let at: HTMLElement | null = node;
      while (at && at !== host) {
        l += at.offsetLeft;
        t += at.offsetTop;
        at = at.offsetParent as HTMLElement | null;
      }
      return { l, t };
    };

    const place = (travel: boolean) => {
      const target = host.querySelector<HTMLElement>(SELECTED);
      if (!target || !target.offsetWidth) {
        el.style.opacity = "0";
        trip.current = null;
        return;
      }
      let w = host.clientWidth;
      let h = host.clientHeight;
      for (const child of host.children) {
        if (child === el || !(child instanceof HTMLElement)) continue;
        w = Math.max(w, child.offsetLeft + child.offsetWidth);
        h = Math.max(h, child.offsetTop + child.offsetHeight);
      }
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.opacity = "1";

      const { l, t } = offset(target);
      const b = t + target.offsetHeight;
      const to: Box = {
        l,
        r: l + target.offsetWidth,
        t: line ? b - line : t,
        b,
        round: line ? line : Math.min(parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0, target.offsetHeight / 2),
        color: getComputedStyle(el).backgroundColor,
      };
      const css = (box: Box) =>
        `inset(${box.t.toFixed(1)}px ${(w - box.r).toFixed(1)}px ${(h - box.b).toFixed(1)}px ${box.l.toFixed(1)}px round ${box.round.toFixed(1)}px)`;
      const same = (a: Box) => a.l === to.l && a.r === to.r && a.t === to.t && a.b === to.b;

      /* Un simple recalcul (police chargée, compteur arrivé) qui retombe sur
         la même place ne doit pas couper le voyage en cours. */
      if (!travel && trip.current && same(trip.current.to)) return;

      const now = performance.now();
      const last = trip.current;
      const from = last
        ? between(last.from, last.to, Math.min(1, (now - last.at) / TRAVEL))
        : id
          ? memory.get(id)
          : undefined;

      el.style.clipPath = css(to);
      if (id) memory.set(id, to);
      for (const run of el.getAnimations()) run.cancel();
      trip.current = { from: travel && from ? from : to, to, at: now };
      host.style.setProperty("--mark", to.color);
      delete host.dataset.moving;
      if (!travel || !from || same(from) || reduced()) return;
      host.dataset.moving = "";

      const steps = 26;
      const run = el.animate(
        Array.from({ length: steps + 1 }, (_, i) => ({
          clipPath: css(i === steps ? to : between(from, to, i / steps)),
          ...(i === 0 ? { backgroundColor: from.color } : i === 10 ? { backgroundColor: to.color } : null),
        })),
        { duration: TRAVEL, easing: "linear" },
      );
      run.onfinish = () => {
        delete host.dataset.moving;
      };

      /* La barre qui défile amène l'onglet ouvert sous les yeux. */
      if (host.scrollWidth > host.clientWidth + 1) {
        host.scrollTo({ left: l - (host.clientWidth - target.offsetWidth) / 2, behavior: "smooth" });
      }
    };

    place(true);
    const watch = new ResizeObserver(() => place(false));
    watch.observe(host);
    for (const child of host.children) if (child !== el) watch.observe(child);
    return () => watch.disconnect();
  }, [on, id, line, tone]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      role="presentation"
      className="slide-mark"
      style={tone ? { backgroundColor: tone } : undefined}
    />
  );
}
