"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";

/**
 * La marque de la barre du haut.
 *
 * Le signe est une chaîne continue de quatre tracés. Le carré s'ouvre en
 * chevrons de code, se resserre en dièse, puis se redresse en crochets,
 * se creuse en accolades et s'arrondit en parenthèses — avant de revenir
 * au carré. Les quatre quarts restent solidaires deux à deux : chaque
 * trait a une destination, aucune forme n'apparaît par substitution.
 *
 * Aucun mot n'entre dans le mouvement : « DevNet » reste immobile à côté
 * du signe. Le geste est réservé à l'ouverture de la session, au survol
 * et au focus. Mouvement réduit et petits écrans gardent le carré.
 */

type Point = { x: number; y: number };
type Segment = [Point, Point, Point, Point];
type Quarter = "TL" | "TR" | "BL" | "BR";
type StateName = "rest" | "code" | "hash" | "bracket" | "brace" | "paren";

type BrandState = {
  paths: Record<Quarter, Point[]>;
  red: { x1: number; y1: number; x2: number; y2: number; w: number };
  blackWidth: number;
};

type Step = {
  at: number;
  from: StateName;
  to: StateName;
  duration: number;
};

const K = 0.5522847498307936;
const L = 4.5;
const R = 59.5;
const T = 4.5;
const B = 59.5;
const CR = 14;
const TOTAL = 6340;
const CLE_SESSION = "devnet.brand.morph.v4";

const pt = (x: number, y: number): Point => ({ x, y });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

const lineSeg = (a: Point, b: Point): Segment => [
  a,
  pt(a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3),
  pt(a.x + ((b.x - a.x) * 2) / 3, a.y + ((b.y - a.y) * 2) / 3),
  b,
];

const curveFrom = (segments: Segment[]): Point[] => {
  const out: Point[] = [segments[0][0]];
  for (const seg of segments) out.push(seg[1], seg[2], seg[3]);
  return out;
};

const lineCurve = (anchors: Point[]): Point[] =>
  curveFrom(anchors.slice(1).map((b, i) => lineSeg(anchors[i], b)));

/* Le carré n'est pas quatre morceaux : ce sont deux moitiés ouvertes,
   chacune d'un seul trait. Chaque moitié est ensuite fendue en deux
   quarts, pour que le dièse puisse exister sans rupture. */
const REST_L = curveFrom([
  [pt(32.35, T), pt(27.73, T), pt(23.07, T), pt(18.5, T)],
  [pt(18.5, T), pt(18.5 - K * CR, T), pt(L, 18.5 - K * CR), pt(L, 18.5)],
  [pt(L, 18.5), pt(L, 23), pt(L, 27.5), pt(L, 32)],
  [pt(L, 32), pt(L, 36.5), pt(L, 41), pt(L, 45.5)],
  [pt(L, 45.5), pt(L, 45.5 + K * CR), pt(18.5 - K * CR, B), pt(18.5, B)],
  [pt(18.5, B), pt(23.07, B), pt(27.73, B), pt(32.35, B)],
]);
const REST_R = curveFrom([
  [pt(32.35, T), pt(36.73, T), pt(41.07, T), pt(45.5, T)],
  [pt(45.5, T), pt(45.5 + K * CR, T), pt(R, 18.5 - K * CR), pt(R, 18.5)],
  [pt(R, 18.5), pt(R, 23), pt(R, 27.5), pt(R, 32)],
  [pt(R, 32), pt(R, 36.5), pt(R, 41), pt(R, 45.5)],
  [pt(R, 45.5), pt(R, 45.5 + K * CR), pt(45.5 + K * CR, B), pt(45.5, B)],
  [pt(45.5, B), pt(41.07, B), pt(36.73, B), pt(32.35, B)],
]);

const CODE_L = lineCurve([
  pt(24, 6),
  pt(18, 14.67),
  pt(12, 23.33),
  pt(6, 32),
  pt(12, 40.67),
  pt(18, 49.33),
  pt(24, 58),
]);
const CODE_R = lineCurve([
  pt(40, 6),
  pt(46, 14.67),
  pt(52, 23.33),
  pt(58, 32),
  pt(52, 40.67),
  pt(46, 49.33),
  pt(40, 58),
]);

const BRACKET_L = curveFrom([
  [pt(20, 8), pt(17.5, 8), pt(15, 8), pt(13, 8)],
  [pt(13, 8), pt(11, 8), pt(10, 9), pt(10, 12)],
  [pt(10, 12), pt(10, 16), pt(10, 21), pt(10, 25)],
  [pt(10, 25), pt(10, 29), pt(10, 35), pt(10, 39)],
  [pt(10, 39), pt(10, 43), pt(10, 48), pt(10, 52)],
  [pt(10, 52), pt(10, 55), pt(15, 56), pt(20, 56)],
]);
const BRACKET_R = curveFrom([
  [pt(44, 8), pt(46.5, 8), pt(49, 8), pt(51, 8)],
  [pt(51, 8), pt(53, 8), pt(54, 9), pt(54, 12)],
  [pt(54, 12), pt(54, 16), pt(54, 21), pt(54, 25)],
  [pt(54, 25), pt(54, 29), pt(54, 35), pt(54, 39)],
  [pt(54, 39), pt(54, 43), pt(54, 48), pt(54, 52)],
  [pt(54, 52), pt(54, 55), pt(49, 56), pt(44, 56)],
]);

const BRACE_L = curveFrom([
  [pt(24, 8), pt(23, 8), pt(20, 10.5), pt(20, 13)],
  [pt(20, 13), pt(20, 16), pt(20, 19), pt(20, 22)],
  [pt(20, 22), pt(20, 26), pt(15, 32), pt(9, 32)],
  [pt(9, 32), pt(15, 32), pt(20, 38), pt(20, 42)],
  [pt(20, 42), pt(20, 45), pt(20, 48), pt(20, 51)],
  [pt(20, 51), pt(20, 54), pt(23, 56), pt(24, 56)],
]);
const BRACE_R = curveFrom([
  [pt(40, 8), pt(41, 8), pt(44, 10.5), pt(44, 13)],
  [pt(44, 13), pt(44, 16), pt(44, 19), pt(44, 22)],
  [pt(44, 22), pt(44, 26), pt(49, 32), pt(55, 32)],
  [pt(55, 32), pt(49, 32), pt(44, 38), pt(44, 42)],
  [pt(44, 42), pt(44, 45), pt(44, 48), pt(44, 51)],
  [pt(44, 51), pt(44, 54), pt(41, 56), pt(40, 56)],
]);

const splitAt = (curve: Segment, t: number) => {
  const [p0, p1, p2, p3] = curve;
  const a = { x: mix(p0.x, p1.x, t), y: mix(p0.y, p1.y, t) };
  const b = { x: mix(p1.x, p2.x, t), y: mix(p1.y, p2.y, t) };
  const c = { x: mix(p2.x, p3.x, t), y: mix(p2.y, p3.y, t) };
  const d = { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
  const e = { x: mix(b.x, c.x, t), y: mix(b.y, c.y, t) };
  const f = { x: mix(d.x, e.x, t), y: mix(d.y, e.y, t) };
  return { left: [p0, a, d, f] as Segment, right: [f, e, c, p3] as Segment };
};

const splitN = (curve: Segment, n: number): Segment[] => {
  if (n === 1) return [curve];
  const { left, right } = splitAt(curve, 1 / n);
  return [left, ...splitN(right, n - 1)];
};

const PAREN_L = curveFrom(
  splitN([pt(20, 8), pt(0, 18), pt(0, 46), pt(20, 56)], 6),
);
const PAREN_R = curveFrom(
  splitN([pt(44, 8), pt(64, 18), pt(64, 46), pt(44, 56)], 6),
);

const segmentsOf = (curve: Point[]): Segment[] => {
  const segments: Segment[] = [];
  for (let i = 1; i < curve.length; i += 3) {
    segments.push([curve[i - 1], curve[i], curve[i + 1], curve[i + 2]]);
  }
  return segments;
};

/* Six segments par quart, donc dix-neuf points : toutes les formes
   partagent exactement la même charpente, condition d'une interpolation
   sans à-coups. On fend la moitié en son milieu puis on subdivise chaque
   segment une fois — la courbe ne bouge pas, seul le nombre de points
   augmente. */
const splitQuarter = (curve: Point[]) => {
  const segments = segmentsOf(curve);
  const middle = Math.floor(segments.length / 2);
  const refine = (list: Segment[]) => {
    const out: Segment[] = [];
    for (const segment of list) {
      const { left, right } = splitAt(segment, 0.5);
      out.push(left, right);
    }
    return curveFrom(out);
  };
  return {
    head: refine(segments.slice(0, middle)),
    tail: refine(segments.slice(middle)),
  };
};

const quartersOf = (left: Point[], right: Point[]): Record<Quarter, Point[]> => {
  const l = splitQuarter(left);
  const r = splitQuarter(right);
  return { TL: l.head, BL: l.tail, TR: r.head, BR: r.tail };
};

const state = (
  left: Point[],
  right: Point[],
  red: BrandState["red"],
  blackWidth: number,
): BrandState => ({ paths: quartersOf(left, right), red, blackWidth });

/* Une barre du dièse, décrite avec la même charpente que les autres
   symboles : six segments, dix-neuf points. */
const bar = (x1: number, y1: number, x2: number, y2: number): Point[] =>
  lineCurve(
    Array.from({ length: 7 }, (_, i) =>
      pt(mix(x1, x2, i / 6), mix(y1, y2, i / 6)),
    ),
  );

const HASH_TL = bar(13, 22, 51, 22);
const HASH_TR = bar(41, 12, 41, 52);
const HASH_BR = bar(51, 42, 13, 42);
const HASH_BL = bar(23, 52, 23, 12);

const STATES: Record<StateName, BrandState> = {
  rest: state(REST_L, REST_R, { x1: 32, y1: 32, x2: 32.12, y2: 32, w: 16 }, 9),
  code: state(CODE_L, CODE_R, { x1: 30.5, y1: 47, x2: 33.5, y2: 17, w: 5.2 }, 6.8),
  hash: {
    paths: { TL: HASH_TL, TR: HASH_TR, BL: HASH_BL, BR: HASH_BR },
    red: { x1: 32, y1: 32, x2: 32.12, y2: 32, w: 10 },
    blackWidth: 6.6,
  },
  bracket: state(BRACKET_L, BRACKET_R, { x1: 32, y1: 32, x2: 32.12, y2: 32, w: 12 }, 5.4),
  brace: state(BRACE_L, BRACE_R, { x1: 32, y1: 27, x2: 32, y2: 37, w: 4.6 }, 4.8),
  paren: state(PAREN_L, PAREN_R, { x1: 32, y1: 32, x2: 32.12, y2: 32, w: 12 }, 5.6),
};

/* La somme des trois partitions : le carré devient code, le code devient
   dièse, le dièse se redresse en crochets, puis accolades et parenthèses
   referment la boucle. Les temps morts laissent chaque symbole se lire. */
const TIMELINE: readonly Step[] = [
  { at: 0, from: "rest", to: "rest", duration: 0 },
  { at: 400, from: "rest", to: "code", duration: 620 },
  { at: 1020, from: "code", to: "code", duration: 0 },
  { at: 1380, from: "code", to: "hash", duration: 540 },
  { at: 1920, from: "hash", to: "hash", duration: 0 },
  { at: 2440, from: "hash", to: "bracket", duration: 620 },
  { at: 3060, from: "bracket", to: "bracket", duration: 0 },
  { at: 3500, from: "bracket", to: "brace", duration: 620 },
  { at: 4120, from: "brace", to: "brace", duration: 0 },
  { at: 4600, from: "brace", to: "paren", duration: 560 },
  { at: 5160, from: "paren", to: "paren", duration: 0 },
  { at: 5580, from: "paren", to: "rest", duration: 760 },
];

const cubicBezier = (x1: number, y1: number, x2: number, y2: number) => {
  const A = (a: number, b: number) => 1 - 3 * b + 3 * a;
  const B = (a: number, b: number) => 3 * b - 6 * a;
  const C = (a: number) => 3 * a;
  const calc = (t: number, a: number, b: number) =>
    ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
  const slope = (t: number, a: number, b: number) =>
    3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 5; i++) {
      const dx = calc(t, x1, x2) - x;
      const d = slope(t, x1, x2);
      if (Math.abs(dx) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= dx / d;
    }
    return calc(clamp(t), y1, y2);
  };
};

const EASE_MORPH = cubicBezier(0.62, 0, 0.2, 1);
const EASE_RETURN = cubicBezier(0.5, 0, 0.18, 1);

const toPath = (curve: Point[]) => {
  let d = "M" + curve[0].x.toFixed(2) + " " + curve[0].y.toFixed(2);
  for (let i = 1; i < curve.length; i += 3) {
    d += " C" + curve[i].x.toFixed(2) + " " + curve[i].y.toFixed(2);
    d += " " + curve[i + 1].x.toFixed(2) + " " + curve[i + 1].y.toFixed(2);
    d += " " + curve[i + 2].x.toFixed(2) + " " + curve[i + 2].y.toFixed(2);
  }
  return d;
};

const REST_PATHS = STATES.rest.paths;
const QUARTERS: readonly Quarter[] = ["TL", "TR", "BL", "BR"];

export function DaBrand() {
  const pathRefs = useRef<Record<Quarter, SVGPathElement | null>>({
    TL: null,
    TR: null,
    BL: null,
    BR: null,
  });
  const redRef = useRef<SVGLineElement>(null);
  const frameRef = useRef(0);
  const startRef = useRef(0);
  const runningRef = useRef(false);

  const drawState = useCallback((name: StateName) => {
    const target = STATES[name];
    for (const quarter of QUARTERS) {
      const path = pathRefs.current[quarter];
      if (!path) continue;
      path.setAttribute("d", toPath(target.paths[quarter]));
      path.setAttribute("stroke-width", target.blackWidth.toFixed(2));
    }
    const red = redRef.current;
    if (!red) return;
    red.setAttribute("x1", target.red.x1.toFixed(2));
    red.setAttribute("y1", target.red.y1.toFixed(2));
    red.setAttribute("x2", target.red.x2.toFixed(2));
    red.setAttribute("y2", target.red.y2.toFixed(2));
    red.setAttribute("stroke-width", target.red.w.toFixed(2));
  }, []);

  const renderAt = useCallback(
    (milliseconds: number) => {
      const time = clamp(milliseconds, 0, TOTAL);
      let step = TIMELINE[0];
      for (const candidate of TIMELINE) {
        if (time >= candidate.at) step = candidate;
      }

      if (!step.duration || time >= step.at + step.duration) {
        drawState(step.to);
        return;
      }

      const raw = clamp((time - step.at) / step.duration);
      const p = (step.to === "rest" ? EASE_RETURN : EASE_MORPH)(raw);
      const pr = EASE_MORPH(clamp((raw - 0.045) / 0.955));
      const from = STATES[step.from];
      const to = STATES[step.to];
      const width = mix(from.blackWidth, to.blackWidth, p).toFixed(2);

      for (const quarter of QUARTERS) {
        const element = pathRefs.current[quarter];
        if (!element) continue;
        const curve = from.paths[quarter].map((point, i) => ({
          x: mix(point.x, to.paths[quarter][i].x, p),
          y: mix(point.y, to.paths[quarter][i].y, p),
        }));
        element.setAttribute("d", toPath(curve));
        element.setAttribute("stroke-width", width);
      }

      const red = redRef.current;
      if (!red) return;
      red.setAttribute("x1", mix(from.red.x1, to.red.x1, pr).toFixed(2));
      red.setAttribute("y1", mix(from.red.y1, to.red.y1, pr).toFixed(2));
      red.setAttribute("x2", mix(from.red.x2, to.red.x2, pr).toFixed(2));
      red.setAttribute("y2", mix(from.red.y2, to.red.y2, pr).toFixed(2));
      red.setAttribute(
        "stroke-width",
        mix(from.red.w, to.red.w, pr).toFixed(2),
      );
    },
    [drawState],
  );

  const play = useCallback(() => {
    if (runningRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(max-width: 819px)").matches) return;

    runningRef.current = true;
    try {
      sessionStorage.setItem(CLE_SESSION, "1");
    } catch {
      /* Le stockage peut être refusé : le geste reste disponible. */
    }

    cancelAnimationFrame(frameRef.current);
    startRef.current = performance.now();

    const tick = (now: number) => {
      const time = now - startRef.current;
      renderAt(time);
      if (time >= TOTAL) {
        runningRef.current = false;
        drawState("rest");
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
  }, [drawState, renderAt]);

  useEffect(() => {
    drawState("rest");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 819px)");

    const settle = () => {
      if (!reduce.matches && !small.matches) return;
      runningRef.current = false;
      cancelAnimationFrame(frameRef.current);
      drawState("rest");
    };

    reduce.addEventListener("change", settle);
    small.addEventListener("change", settle);
    settle();

    let seen = false;
    try {
      seen = sessionStorage.getItem(CLE_SESSION) === "1";
    } catch {
      /* Le stockage peut être refusé : le geste reste disponible. */
    }

    const intro =
      !seen && !reduce.matches && !small.matches
        ? window.setTimeout(play, 1000)
        : 0;

    return () => {
      if (intro) window.clearTimeout(intro);
      cancelAnimationFrame(frameRef.current);
      runningRef.current = false;
      reduce.removeEventListener("change", settle);
      small.removeEventListener("change", settle);
    };
  }, [drawState, play]);

  return (
    <Link
      href="/feed"
      className="da-brandm"
      aria-label="DevNet, retour au fil"
      onPointerEnter={play}
      onFocus={play}
    >
      <svg
        className="da-brandm__mark"
        viewBox="0 0 64 64"
        aria-hidden="true"
        focusable="false"
      >
        {QUARTERS.map((quarter) => (
          <path
            key={quarter}
            ref={(node) => {
              pathRefs.current[quarter] = node;
            }}
            className="da-brandm__ink"
            strokeWidth={9}
            d={toPath(REST_PATHS[quarter])}
          />
        ))}
        <line
          ref={redRef}
          className="da-brandm__accent"
          x1="32"
          y1="32"
          x2="32.12"
          y2="32"
          strokeWidth={16}
        />
      </svg>
      <span className="da-brandm__word" aria-hidden="true">
        Dev<span className="da-brandm__net">Net</span>
      </span>
    </Link>
  );
}

/* ── Le même signe, pour l'attente ────────────────────────────────
   Un chargement ne peut pas montrer le logo posé : il exprime une
   durée, et une marque immobile n'exprime rien. Il reprend donc le
   geste de la barre du haut — la même géométrie, les mêmes états, la
   même courbe — en boucle, à la taille de son propre usage.

   La boucle est la seule du produit (MO-05 ne l'interdit qu'hors
   indicateur de chargement). En mouvement réduit, le signe reste au
   carré : c'est encore le logo, simplement immobile.
   ─────────────────────────────────────────────────────────────── */

const CYCLE = TOTAL;

export function BrandMorph({
  size = 26,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  /* Jamais réinitialisés par React : un `ref` qui se rebranche à chaque
     rendu remet tout à zéro, et la boucle repartirait du début sans
     qu'on la voie. Ce sont donc les nœuds qui se posent eux-mêmes. */
  const pathRefs = useRef<Record<Quarter, SVGPathElement | null>>({
    TL: null,
    TR: null,
    BL: null,
    BR: null,
  });
  const redRef = useRef<SVGLineElement>(null);
  const frameRef = useRef(0);
  const runningRef = useRef(false);

  const drawState = useCallback((name: StateName) => {
    const target = STATES[name];
    for (const quarter of QUARTERS) {
      const path = pathRefs.current[quarter];
      if (!path) continue;
      path.setAttribute("d", toPath(target.paths[quarter]));
      path.setAttribute("stroke-width", target.blackWidth.toFixed(2));
    }
    const red = redRef.current;
    if (!red) return;
    red.setAttribute("x1", target.red.x1.toFixed(2));
    red.setAttribute("y1", target.red.y1.toFixed(2));
    red.setAttribute("x2", target.red.x2.toFixed(2));
    red.setAttribute("y2", target.red.y2.toFixed(2));
    red.setAttribute("stroke-width", target.red.w.toFixed(2));
  }, []);

  /* Le tracé se réécrit à chaque image : une interpolation de 6340 ms qui
     ne change que d'un frame donne une forme qui se transforme, pas qui
     saute. L'encre, elle, ne change de largeur qu'aux paliers — la même
     mécanique que la barre du haut, pour le même dessin. */
  const paint = useCallback(
    (milliseconds: number) => {
      /* La boucle n'a pas de fin : le temps est ramené dans le cycle, et
         le début du cycle est le carré — la jonction est donc invisible. */
      const time = ((milliseconds % CYCLE) + CYCLE) % CYCLE;
      let step = TIMELINE[0];
      for (const candidate of TIMELINE) {
        if (time >= candidate.at) step = candidate;
      }

      if (!step.duration || time >= step.at + step.duration) {
        drawState(step.to);
        return;
      }

      const raw = clamp((time - step.at) / step.duration);
      const p = (step.to === "rest" ? EASE_RETURN : EASE_MORPH)(raw);
      const pr = EASE_MORPH(clamp((raw - 0.045) / 0.955));
      const from = STATES[step.from];
      const to = STATES[step.to];
      const width = mix(from.blackWidth, to.blackWidth, p).toFixed(2);

      for (const quarter of QUARTERS) {
        const element = pathRefs.current[quarter];
        if (!element) continue;
        const curve = from.paths[quarter].map((point, i) => ({
          x: mix(point.x, to.paths[quarter][i].x, p),
          y: mix(point.y, to.paths[quarter][i].y, p),
        }));
        /* Un `setAttribute` par frame fait recalculer le nœud : quand la
           valeur ne change pas, on ne l'écrit pas. Le signe garde alors
           son tracé, au lieu d'être redessiné soixante fois par seconde. */
        const value = toPath(curve);
        if (value !== element.getAttribute("d")) {
          element.setAttribute("d", value);
        }
        if (element.getAttribute("stroke-width") !== width) {
          element.setAttribute("stroke-width", width);
        }
      }

      const red = redRef.current;
      if (!red) return;
      red.setAttribute("x1", mix(from.red.x1, to.red.x1, pr).toFixed(2));
      red.setAttribute("y1", mix(from.red.y1, to.red.y1, pr).toFixed(2));
      red.setAttribute("x2", mix(from.red.x2, to.red.x2, pr).toFixed(2));
      red.setAttribute("y2", mix(from.red.y2, to.red.y2, pr).toFixed(2));
      red.setAttribute("stroke-width", mix(from.red.w, to.red.w, pr).toFixed(2));
    },
    [drawState],
  );

  useEffect(() => {
    drawState("rest");

    /* Une seule boucle vivante, quel que soit le nombre de remontages :
       `runningRef` est la porte, `frameRef` le seul identifiant à annuler.
       Sans elle, deux effets pouvaient tourner ensemble et se disputer le
       même tracé — le signe semblait figé alors qu'il était dessiné deux fois. */
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const stop = () => {
      runningRef.current = false;
      cancelAnimationFrame(frameRef.current);
    };

    const run = () => {
      stop();
      if (reduce.matches) {
        drawState("rest");
        return;
      }
      runningRef.current = true;
      const started = performance.now();
      const tick = (now: number) => {
        if (!runningRef.current) return;
        paint(now - started);
        frameRef.current = requestAnimationFrame(tick);
      };
      frameRef.current = requestAnimationFrame(tick);
    };

    const settle = () => run();
    reduce.addEventListener("change", settle);
    run();

    return () => {
      reduce.removeEventListener("change", settle);
      stop();
    };
  }, [drawState, paint]);

  return (
    <svg
      className={className}
      /* La taille vient du parent quand il en a une : un chargement peut
         donc poser le signe à la mesure de son bloc sans recréer de
         géométrie pour chaque contexte. */
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      {QUARTERS.map((quarter) => (
        <path
          key={quarter}
          ref={(node) => {
            pathRefs.current[quarter] = node;
          }}
          className="da-brandm__ink"
          strokeWidth={9}
          d={toPath(REST_PATHS[quarter])}
        />
      ))}
      <line
        ref={redRef}
        className="da-brandm__accent"
        x1="32"
        y1="32"
        x2="32.12"
        y2="32"
        strokeWidth={16}
      />
    </svg>
  );
}
