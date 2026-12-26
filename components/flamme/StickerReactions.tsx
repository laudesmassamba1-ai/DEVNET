"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sticker } from "@/components/flamme/Sticker";
import { haptic } from "@/lib/haptics";
import { POST_REACTIONS, stickerFor } from "@/lib/reactions";
import { fetchReactionsOf } from "@/lib/social";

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
  /** Le grand sticker qui claque sur la carte ; la clé rejoue le geste. */
  const [slap, setSlap] = useState<{ emoji: string; key: number } | null>(null);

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

  const pick = (emoji: string) => {
    const next = mine === emoji ? null : emoji;
    haptic(next ? "medium" : "light");
    if (next) setSlap((s) => ({ emoji: next, key: (s?.key ?? 0) + 1 }));
    onReact?.(postId, next);
    setOpen(false);
  };

  if (!can && posed.length === 0) return null;
  const flying = slap ? stickerFor(slap.emoji) : null;

  return (
    <div className="etq-row relative z-1">
      {posed.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className="etq-btn"
          disabled={!can}
          aria-pressed={mine === r.emoji}
          aria-label={`${r.label}, ${r.count} — ${mine === r.emoji ? "décoller mon sticker" : "coller le même"}`}
          onClick={() => pick(r.emoji)}
        >
          <Sticker tone={r.tone} tilt={r.tilt}>
            {r.word}
            <b>{r.count}</b>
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
              onClick={() => pick(r.emoji)}
            >
              <Sticker tone={r.tone} tilt={r.tilt} size="md" slap>
                {r.word}
              </Sticker>
            </button>
          ))}
        </div>
      ) : null}

      {flying && slap ? (
        <span key={slap.key} className="etq-fly" aria-hidden="true" onAnimationEnd={() => setSlap(null)}>
          <Sticker tone={flying.tone} tilt={flying.tilt} size="lg">
            {flying.word}
          </Sticker>
        </span>
      ) : null}
    </div>
  );
}
