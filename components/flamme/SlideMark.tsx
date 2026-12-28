"use client";

import { useLayoutEffect, useRef } from "react";
import { settle, smooth, stillness } from "@/lib/ui/motion";

/**
 * Le repère d'une barre : un aplat qui file de l'onglet quitté à l'onglet
 * ouvert, en laissant un sillage de la couleur qu'il quitte.
 *
 * Il se pose en premier enfant de la barre et cherche lui-même l'élément
 * retenu (`aria-selected`, `aria-current` ou `aria-pressed`).
 *
 * Il est fait de trois pièces (deux bouts ronds et un milieu) et d'une
 * traînée, déplacées par `transform` seulement : le compositeur les anime
 * sans le fil principal. Le trajet reste fluide pendant que la page suivante
 * se construit, et les coins ne s'écrasent jamais, ce qu'un `scaleX` de
 * l'ensemble ferait.
 *
 * Au repos, l'onglet ouvert peint lui-même son fond (`--mark`) : son mot ne
 * dépend jamais d'un voisin pour être lisible. Le repère ne le relaie que le
 * temps du trajet (`data-moving`). Sans script, rien ne manque.
 */

type Box = { l: number; t: number; w: number; h: number; round: number; color: string };

const SELECTED = '[aria-selected="true"],[aria-current="page"],[aria-pressed="true"],[aria-checked="true"]';
const STEPS = 24;
/** Dernière place connue d'un repère dont la barre peut être remontée. */
const memory = new Map<string, Box>();

/** Le bord de tête a une avance ; le bord de queue rattrape. */
const lead = (t: number) => settle(Math.min(1, t * 1.12));
const trail = (t: number) => smooth(Math.max(0, t * 1.2 - 0.2));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function between(from: Box, to: Box, t: number): Box {
  const right = to.l >= from.l;
  const l = mix(from.l, to.l, right ? trail(t) : lead(t));
  const r = mix(from.l + from.w, to.l + to.w, right ? lead(t) : trail(t));
  // D'une ligne à l'autre, la pastille garde sa hauteur : elle glisse.
  return { ...to, l, w: r - l, t: mix(from.t, to.t, settle(t)) };
}

export function SlideMark({
  on,
  id,
  line = 0,
  tone,
  within,
}: {
  /** L'onglet ouvert : tout changement fait voyager le repère. */
  on: string | number | boolean | null | undefined;
  /** Nomme une barre qui peut être remontée (la colonne de gauche). */
  id?: string;
  /** Épaisseur du trait, pour des onglets soulignés au lieu de pastilles. */
  line?: number;
  /** Couleur de l'aplat, si ce n'est pas celle de l'onglet ou de la marque. */
  tone?: string;
  /** Pièce de l'onglet à suivre, si ce n'est pas l'onglet entier. */
  within?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const trip = useRef<{ from: Box; to: Box; at: number; ms: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    host.dataset.mark = line ? "line" : "fill";
    const [wake, left, middle, right] = el.children as unknown as HTMLElement[];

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

    const pieces = (box: Box) => {
      const cap = Math.max(1, Math.min(box.round, box.w / 2));
      /* Le milieu passe sous les bouts : posés bord à bord, un arrondi de
         pixel laissait voir le fond entre eux, en trait vertical. */
      const under = Math.min(3, cap / 3);
      return {
        left: `translate(${box.l.toFixed(2)}px, ${box.t.toFixed(2)}px)`,
        middle: `translate(${(box.l + cap - under).toFixed(2)}px, ${box.t.toFixed(2)}px) scaleX(${Math.max(0, box.w - (cap - under) * 2).toFixed(2)})`,
        right: `translate(${(box.l + box.w - cap).toFixed(2)}px, ${box.t.toFixed(2)}px)`,
      };
    };

    const stop = () => {
      for (const piece of [wake, left, middle, right]) for (const run of piece.getAnimations()) run.cancel();
    };

    const place = (travel: boolean) => {
      const tab = host.querySelector<HTMLElement>(SELECTED);
      const target = (within && tab?.querySelector<HTMLElement>(within)) || tab;
      if (!target || !target.offsetWidth) {
        el.style.opacity = "0";
        trip.current = null;
        return;
      }
      el.style.opacity = "1";
      const { l, t } = offset(target);
      const own = getComputedStyle(target);
      const h = line || target.offsetHeight;
      const to: Box = {
        l,
        t: line ? t + target.offsetHeight - line : t,
        w: target.offsetWidth,
        h,
        round: line ? line / 2 : Math.min(parseFloat(own.borderTopLeftRadius) || 0, h / 2, target.offsetWidth / 2),
        color: tone ?? (own.getPropertyValue("--bgc").trim() || "var(--p, var(--or))"),
      };
      const same = (a: Box) => a.l === to.l && a.t === to.t && a.w === to.w && a.h === to.h;

      /* Un simple recalcul (police chargée, compteur arrivé) qui retombe sur
         la même place ne doit pas couper le voyage en cours. */
      if (!travel && trip.current && same(trip.current.to)) return;

      const now = performance.now();
      const last = trip.current;
      const from = last ? between(last.from, last.to, Math.min(1, (now - last.at) / last.ms)) : id ? memory.get(id) : undefined;
      if (from && last) from.color = last.to.color;

      const cap = Math.max(1, Math.min(to.round, to.w / 2));
      el.style.setProperty("--h", `${to.h}px`);
      el.style.setProperty("--cap", `${cap}px`);
      el.style.setProperty("--tone", to.color);
      const rest = pieces(to);
      left.style.transform = rest.left;
      middle.style.transform = rest.middle;
      right.style.transform = rest.right;
      if (id) memory.set(id, to);
      stop();
      host.style.setProperty("--mark", to.color);
      delete host.dataset.moving;

      const far = from ? Math.hypot(to.l - from.l, to.t - from.t) : 0;
      const ms = Math.min(560, 300 + far * 0.55);
      trip.current = { from: travel && from ? from : to, to, at: now, ms };
      if (!travel || !from || same(from) || stillness()) return;
      host.dataset.moving = "";

      const frames = Array.from({ length: STEPS + 1 }, (_, i) => pieces(i === STEPS ? to : between(from, to, i / STEPS)));
      const timing = { duration: ms, easing: "linear" };
      left.animate(frames.map((f) => ({ transform: f.left })), timing);
      middle.animate(frames.map((f) => ({ transform: f.middle })), timing);
      const run = right.animate(frames.map((f) => ({ transform: f.right })), timing);
      run.onfinish = () => {
        delete host.dataset.moving;
      };

      /* Le sillage : une pointe posée au départ, que la tête étire et que
         la queue rattrape. */
      const upright = Math.abs(to.t - from.t) > Math.abs(to.l - from.l);
      const start = upright ? from.t + from.h / 2 : from.l + from.w / 2;
      const end = upright ? to.t + to.h / 2 : to.l + to.w / 2;
      const ahead = end > start;
      wake.dataset.dir = upright ? (ahead ? "down" : "up") : ahead ? "right" : "left";
      wake.style.setProperty("--w", `${upright ? to.w : 100}px`);
      wake.style.setProperty("--hw", `${upright ? 100 : to.h}px`);
      wake.style.setProperty("--was", from.color);
      wake.animate(
        Array.from({ length: STEPS + 1 }, (_, i) => {
          const at = i / STEPS;
          const head = mix(start, end, settle(Math.min(1, at * 1.45)));
          const tail = mix(start, end, smooth(Math.max(0, at * 1.35 - 0.35)));
          const low = Math.min(head, tail);
          const size = Math.abs(head - tail) / 100;
          return {
            transform: upright
              ? `translate(${to.l}px, ${low.toFixed(2)}px) scaleY(${size.toFixed(4)})`
              : `translate(${low.toFixed(2)}px, ${to.t}px) scaleX(${size.toFixed(4)})`,
            opacity: at < 0.45 ? 0.75 : 0.75 * (1 - (at - 0.45) / 0.55),
          };
        }),
        { duration: ms * 1.4, easing: "linear" },
      );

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
  }, [on, id, line, tone, within]);

  return (
    <span ref={ref} aria-hidden="true" role="presentation" className="slide-mark">
      <i className="slide-mark__wake" />
      <i className="slide-mark__cap" />
      <i className="slide-mark__mid" />
      <i className="slide-mark__cap slide-mark__cap--end" />
    </span>
  );
}
