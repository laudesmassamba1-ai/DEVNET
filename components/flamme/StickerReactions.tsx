"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sticker } from "@/components/flamme/Sticker";
import { Swap } from "@/components/flamme/Swap";
import { haptic } from "@/lib/haptics";
import { POST_REACTIONS } from "@/lib/reactions";
import { fetchReactionsOf } from "@/lib/social";
import { settle, stillness } from "@/lib/ui/motion";

/**
 * Réagir à une publication en y collant un sticker.
 *
 * Les stickers déjà posés sont lus en base (table `reactions`) ; toucher
 * l'un d'eux colle le même, toucher le sien le décolle. Une personne, un
 * sticker : la clé `(post_id, user_id)` le garantit.
 */
export function StickerReactions({
  postId,
  me,
  mine,
  onReact,
}: {
  postId: string;
  me: string | null;
  mine: string | null;
  onReact?: (id: string, emoji: string | null) => void;
}) {
  const [others, setOthers] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  /** D'où part le sticker choisi : il vole du plateau à sa place. */
  const flight = useRef<{ emoji: string; from: DOMRect } | null>(null);

  useLayoutEffect(() => {
    const trip = flight.current;
    const home = trip && row.current?.querySelector<HTMLElement>(`[data-posed="${trip.emoji}"] > span`);
    if (!trip || !home) return;
    flight.current = null;
    if (stillness()) return;
    const to = home.getBoundingClientRect();
    const dx = trip.from.left + trip.from.width / 2 - (to.left + to.width / 2);
    const dy = trip.from.top + trip.from.height / 2 - (to.top + to.height / 2);
    const scale = trip.from.height / to.height;
    // Une courbe, pas une ligne : il se soulève avant de se poser.
    const lift = Math.min(46, 18 + Math.abs(dx) * 0.12);
    home.parentElement?.animate([{ position: "relative", zIndex: 5 }, { position: "relative", zIndex: 5 }], { duration: 520 });
    home.animate(
      Array.from({ length: 21 }, (_, i) => {
        const t = settle(i / 20);
        return {
          transform: `translate(${(dx * (1 - t)).toFixed(1)}px, ${(dy * (1 - t) - Math.sin(Math.PI * t) * lift).toFixed(1)}px) scale(${(scale + (1 - scale) * t).toFixed(3)})`,
        };
      }),
      { duration: 520, easing: "linear" },
    );
  }, [mine, open]);

  useEffect(() => {
    let alive = true;
    void fetchReactionsOf(postId).then((rows) => {
      if (!alive) return;
      const counts: Record<string, number> = {};
      for (const row of rows) {
        if (row.user_id !== me) counts[row.emoji] = (counts[row.emoji] ?? 0) + 1;
      }
      setOthers(counts);
    });
    return () => {
      alive = false;
    };
  }, [postId, me]);

  const can = Boolean(me && onReact);
  const posed = POST_REACTIONS.map((r) => ({
    ...r,
    count: (others[r.emoji] ?? 0) + (mine === r.emoji ? 1 : 0),
  })).filter((r) => r.count > 0);

  const pick = (emoji: string, from?: HTMLElement) => {
    const next = mine === emoji ? null : emoji;
    haptic(next ? "medium" : "light");
    flight.current = next && from ? { emoji: next, from: from.getBoundingClientRect() } : null;
    onReact?.(postId, next);
    setOpen(false);
  };

  if (!can && posed.length === 0) return null;

  return (
    <div ref={row} className="etq-row relative z-1">
      {posed.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className="etq-btn"
          data-posed={r.emoji}
          disabled={!can}
          aria-pressed={mine === r.emoji}
          aria-label={`${r.label}, ${r.count} — ${mine === r.emoji ? "décoller mon sticker" : "coller le même"}`}
          onClick={() => pick(r.emoji)}
        >
          <Sticker tone={r.tone}>
            {r.word}
            <b>
              <Swap>{r.count}</Swap>
            </b>
          </Sticker>
        </button>
      ))}
      {can ? (
        <button
          type="button"
          className="etq-add"
          aria-expanded={open}
          aria-label={open ? "Fermer les stickers" : "Coller un sticker"}
          onClick={() => setOpen((v) => !v)}
        >
          <FxIcon name={open ? "x" : "sticker"} size={19} />
          {posed.length === 0 && !open ? "Coller un sticker" : null}
        </button>
      ) : null}

      {open ? (
        <div className="etq-tray" role="group" aria-label="Choisir un sticker">
          {POST_REACTIONS.map((r, i) => (
            <button
              key={r.emoji}
              type="button"
              className="etq-btn"
              aria-pressed={mine === r.emoji}
              aria-label={r.label}
              style={{ "--i": i } as React.CSSProperties}
              onClick={(event) => pick(r.emoji, event.currentTarget.firstElementChild as HTMLElement)}
            >
              <Sticker tone={r.tone} size="md" slap>
                {r.word}
              </Sticker>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
