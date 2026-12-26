"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { StoryStickerFace } from "@/components/StoryStickerFace";
import type { PlacedSticker } from "@/lib/stories";

type Pose = Pick<PlacedSticker, "x" | "y" | "scale" | "rotation">;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const turn = (deg: number) => Math.round((((((deg + 180) % 360) + 360) % 360) - 180) * 10) / 10;

/**
 * Les stickers posés sur un statut.
 *
 * Chez l'auteur ils se manipulent : un doigt déplace, deux doigts agrandissent
 * et tournent ; au clavier, flèches, + et −, R, Suppr. Chez les autres, ce
 * sont des images.
 */
export function PlacedStickers({
  items,
  editable,
  onPose,
  onSettle,
  onRemove,
  onBusy,
}: {
  items: PlacedSticker[];
  editable: boolean;
  /** Pendant le geste : l'écran suit le doigt. */
  onPose: (id: string, pose: Pose) => void;
  /** À la fin du geste : on enregistre, `before` sert à revenir en arrière. */
  onSettle: (id: string, pose: Pose, before: Pose) => void;
  onRemove: (item: PlacedSticker) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useRef<{
    id: string;
    box: DOMRect;
    before: Pose;
    from: Pose;
    now: Pose;
    points: Map<number, { x: number; y: number }>;
    start: { x: number; y: number; distance: number; angle: number };
  } | null>(null);

  function measure(points: { x: number; y: number }[]) {
    const [a, b = a] = points;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    };
  }

  function down(event: PointerEvent<HTMLButtonElement>, item: PlacedSticker) {
    event.stopPropagation();
    const box = event.currentTarget.closest(".sv-card")?.getBoundingClientRect();
    if (!box) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelected(item.id);
    onBusy(true);
    const point = { x: event.clientX, y: event.clientY };
    const pose = { x: item.x, y: item.y, scale: item.scale, rotation: item.rotation };
    if (drag.current?.id === item.id) {
      const g = drag.current;
      g.points.set(event.pointerId, point);
      g.from = { ...g.now };
      g.start = measure([...g.points.values()]);
      return;
    }
    const points = new Map([[event.pointerId, point]]);
    drag.current = { id: item.id, box, before: pose, from: pose, now: pose, points, start: measure([point]) };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const g = drag.current;
    if (!g?.points.has(event.pointerId)) return;
    g.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const at = measure([...g.points.values()]);
    const two = g.points.size > 1;
    g.now = {
      x: clamp(g.from.x + (at.x - g.start.x) / g.box.width, 0, 1),
      y: clamp(g.from.y + (at.y - g.start.y) / g.box.height, 0, 1),
      scale: two ? clamp(g.from.scale * (at.distance / g.start.distance), 0.5, 3) : g.from.scale,
      rotation: two ? turn(g.from.rotation + at.angle - g.start.angle) : g.from.rotation,
    };
    onPose(g.id, g.now);
  }

  function up(event: PointerEvent<HTMLButtonElement>) {
    const g = drag.current;
    if (!g) return;
    event.stopPropagation();
    g.points.delete(event.pointerId);
    if (g.points.size > 0) {
      g.from = { ...g.now };
      g.start = measure([...g.points.values()]);
      return;
    }
    drag.current = null;
    onBusy(false);
    if (g.now !== g.before) onSettle(g.id, g.now, g.before);
  }

  function key(event: KeyboardEvent<HTMLButtonElement>, item: PlacedSticker) {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      return onRemove(item);
    }
    const step = event.shiftKey ? 0.1 : 0.02;
    const before = { x: item.x, y: item.y, scale: item.scale, rotation: item.rotation };
    const next = { ...before };
    if (event.key === "ArrowLeft") next.x -= step;
    else if (event.key === "ArrowRight") next.x += step;
    else if (event.key === "ArrowUp") next.y -= step;
    else if (event.key === "ArrowDown") next.y += step;
    else if (event.key === "+" || event.key === "=") next.scale += 0.1;
    else if (event.key === "-") next.scale -= 0.1;
    else if (event.key.toLowerCase() === "r") next.rotation = turn(next.rotation + 15);
    else return;
    event.preventDefault();
    event.stopPropagation();
    next.x = clamp(next.x, 0, 1);
    next.y = clamp(next.y, 0, 1);
    next.scale = clamp(next.scale, 0.5, 3);
    onPose(item.id, next);
    onSettle(item.id, next, before);
  }

  return items.map((item) => {
    const face = (
      <StoryStickerFace
        kind={item.kind}
        glyph={item.glyph}
        fg={item.fg}
        bg={item.bg}
        assetId={item.stickerId}
        size={96}
      />
    );
    const style = {
      left: `${item.x * 100}%`,
      top: `${item.y * 100}%`,
      transform: `translate(-50%, -50%) rotate(${item.rotation}deg) scale(${item.scale})`,
    };
    if (!editable) {
      return <span key={item.id} className="sv-stk" style={style} role="img" aria-label={item.name}>{face}</span>;
    }
    return (
      <span key={item.id}>
        <button
          type="button"
          className="sv-stk sv-stk--mine"
          style={style}
          aria-label={`${item.name}. Flèches pour déplacer, plus et moins pour la taille, R pour tourner, Suppr pour retirer`}
          aria-pressed={selected === item.id}
          onPointerDown={(event) => down(event, item)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={(event) => key(event, item)}
        >
          {face}
        </button>
        {selected === item.id ? (
          <button
            type="button"
            className="sv-stk__x"
            style={{ left: style.left, top: `calc(${style.top} - ${48 * item.scale + 26}px)` }}
            aria-label={`Retirer ${item.name}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onRemove(item)}
          >
            <FxIcon name="trash" size={18} />
          </button>
        ) : null}
      </span>
    );
  });
}
