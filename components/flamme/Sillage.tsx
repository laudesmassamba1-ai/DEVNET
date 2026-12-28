"use client";

import { useLayoutEffect, useRef } from "react";
import { settle, stillness } from "@/lib/ui/motion";

/**
 * Le sillage : ce que laisse le passage d'une section à une autre.
 *
 * Un voile de la couleur de la section où l'on arrive traverse l'écran, vers
 * l'avant ou vers l'arrière selon l'ordre de la colonne, puis se dissout. Il
 * n'a aucun bord franc : sur un téléphone, une arête se voyait comme un trait
 * vertical. Il passe au-dessus d'un contenu déjà là : rien n'attend.
 *
 * `transform` et `opacity` seulement : il court pendant que la page se monte.
 */
export function Sillage({ section, tone }: { section: number; tone: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const before = useRef(section);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = section;
    const el = ref.current;
    if (!el || from === section || from < 0 || section < 0 || stillness()) return;
    const forward = section > from;
    el.dataset.dir = forward ? "next" : "prev";
    const wide = el.clientWidth;
    const runs = [...el.children].map((band, i) => {
      for (const run of band.getAnimations()) run.cancel();
      const size = (band as HTMLElement).offsetWidth;
      const steps = 20;
      return band.animate(
        Array.from({ length: steps + 1 }, (_, k) => {
          const t = k / steps;
          const x = -size + (wide + size) * settle(t);
          return {
            transform: `translateX(${(forward ? x : wide - size - x).toFixed(1)}px) scaleX(${forward ? 1 : -1})`,
            opacity: t < 0.12 ? t / 0.12 : 1 - Math.max(0, (t - 0.4) / 0.6) ** 1.4,
          };
        }),
        { duration: 720 + i * 130, delay: i * 45, easing: "linear", fill: "backwards" },
      );
    });
    return () => runs.forEach((run) => run.cancel());
  }, [section]);

  return (
    <div
      ref={ref}
      className="sillage"
      aria-hidden="true"
      style={{ "--bgc": `var(--av-${tone})` } as React.CSSProperties}
    >
      <i />
      <i />
    </div>
  );
}
