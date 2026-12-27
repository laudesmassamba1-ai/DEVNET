"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { CurvePoint } from "@/lib/shift180/course";

const W = 600;
const H = 180;
const DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

/** Un haut d'échelle rond, jamais collé à la dernière valeur. */
function ceiling(max: number) {
  return [4, 6, 10, 20, 30, 50, 60, 90, 120, 150, 180].find((one) => one > max) ?? Math.ceil((max + 1) / 30) * 30;
}

/**
 * Les jours validés, au fil du temps. Une seule ligne, qui se dessine de
 * gauche à droite ; on la parcourt au doigt, à la souris ou aux flèches. Les
 * mêmes valeurs se lisent dans l'historique, sous la courbe.
 */
export function Courbe({ points }: { points: CurvePoint[] }) {
  const [at, setAt] = useState<number | null>(null);
  const last = points.length - 1;
  const top = ceiling(points[last].count);
  const x = (i: number) => (i / last) * W;
  const y = (count: number) => H - (count / top) * H;
  const line = points.map((point, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(point.count).toFixed(1)}`).join("");
  const seen = at ?? last;
  const point = points[seen];
  const words = `${point.count} jour${point.count > 1 ? "s" : ""}, ${DAY.format(point.at)}`;

  function aim(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * last))));
  }
  function step(event: KeyboardEvent<HTMLDivElement>) {
    const next = { ArrowLeft: seen - 1, ArrowRight: seen + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setAt(Math.max(0, Math.min(last, next)));
  }

  return (
    <div className="s18-curve">
      <span className="s18-curve__top" aria-hidden="true">{top}</span>
      <div
        className="s18-curve__plot"
        role="slider"
        tabIndex={0}
        aria-label="Jours validés au fil du temps"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={seen}
        aria-valuetext={words}
        onPointerMove={aim}
        onPointerDown={aim}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={step}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="s18-curve__wash" d={`${line}L${W} ${H}L0 ${H}Z`} />
          <path className="s18-curve__line" d={line} />
        </svg>
        <i className="s18-curve__hair" data-on={at !== null || undefined} style={{ left: `${(seen / last) * 100}%` }} />
        <i className="s18-curve__dot" style={{ left: `${(seen / last) * 100}%`, top: `${(y(point.count) / H) * 100}%` }} />
        <output className="s18-curve__tip" data-side={seen > last / 2 ? "left" : "right"} style={{ left: `${(seen / last) * 100}%`, top: `${(y(point.count) / H) * 100}%` }}>
          <b>{point.count}</b> {DAY.format(point.at)}
        </output>
      </div>
      <p aria-hidden="true">
        <span>{DAY.format(points[0].at)}</span>
        <span>Aujourd’hui</span>
      </p>
    </div>
  );
}
