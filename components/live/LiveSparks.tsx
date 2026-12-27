"use client";

import { useEffect, useRef } from "react";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import type { LiveFeed } from "@/lib/live-feed";
import { stillness } from "@/lib/ui/motion";
import type { LiveReactionKind } from "@/lib/types";

export const REACTIONS: { kind: LiveReactionKind; icon: FxIconName; label: string }[] = [
  { kind: "flamme", icon: "flame", label: "Envoyer une flamme" },
  { kind: "coeur", icon: "heart", label: "Envoyer un cœur" },
  { kind: "eclair", icon: "zap", label: "Envoyer un éclair" },
];

/** Au-delà, une foule n'ajoute que du bruit. */
const MOST = 28;
const RISE_MS = 2600;

/**
 * Les réactions qui montent.
 *
 * Elles passent hors de React : une salle qui s'emballe en envoie des dizaines
 * par seconde, et chacune n'est qu'un clone animé par le compositeur. Chaque
 * trajet a sa propre ondulation.
 */
export function LiveSparks({ feed }: { feed: LiveFeed | null }) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layer.current;
    if (!el || !feed) return;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const rise = (kind: LiveReactionKind) => {
      const shape = el.querySelector(`[data-model="${kind}"]`);
      if (!shape || el.childElementCount > MOST + REACTIONS.length) return;
      const spark = shape.cloneNode(true) as HTMLElement;
      spark.removeAttribute("data-model");
      el.append(spark);
      const side = (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 26);
      const top = -(el.clientHeight * (0.72 + Math.random() * 0.28));
      const at = (part: number, x: number, scale: number, opacity: number): Keyframe => ({
        transform: `translate(${x.toFixed(1)}px, ${(top * part).toFixed(1)}px) scale(${scale})`,
        opacity,
        offset: part,
      });
      const run = spark.animate([at(0, 0, 0.6, 0), at(0.1, side * 0.3, 1, 1), at(0.36, side, 1, 1), at(0.68, -side * 0.8, 1, 0.9), at(1, side * 0.4, 0.9, 0)], {
        duration: RISE_MS * (0.85 + Math.random() * 0.4),
        easing: "cubic-bezier(.3, .55, .5, 1)",
      });
      run.onfinish = run.oncancel = () => spark.remove();
    };

    const stop = feed.onSparks((kind, n) => {
      if (stillness() || document.visibilityState !== "visible") return;
      for (let i = 0; i < Math.min(8, n); i++) {
        const timer = setTimeout(() => {
          timers.delete(timer);
          rise(kind);
        }, i * 150);
        timers.add(timer);
      }
    });
    return () => {
      stop();
      timers.forEach(clearTimeout);
    };
  }, [feed]);

  return (
    <div className="lv-fly" ref={layer} aria-hidden="true">
      {REACTIONS.map(({ kind, icon }) => (
        <span key={kind} data-model={kind} data-kind={kind}>
          <FxIcon name={icon} size={30} />
        </span>
      ))}
    </div>
  );
}
