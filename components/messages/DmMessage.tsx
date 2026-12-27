"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FxIcon } from "@/components/flamme/FxIcon";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import { MessageAttachmentView } from "@/components/MessageAttachments";
import { ObjectCards } from "@/components/ObjectCard";
import { Receipt } from "@/components/Receipt";
import { ReportButton } from "@/components/ReportButton";
import { Sheet } from "@/components/Sheet";
import type { MessageRow } from "@/lib/message-delivery";
import { MESSAGE_EMOJIS, type ReactionSummary } from "@/lib/messages";
import type { StickerRowView } from "@/lib/stickers";
import { onlyObject } from "@/lib/objects";
import { splitContent } from "@/lib/text";
import { clockTime } from "@/lib/utils";
import { haptic } from "@/lib/haptics";

/** Une bulle de message privé : citation, pièce jointe, texte, accusé, réactions. */
export function DmMessage({
  message: m,
  mine,
  parent,
  sticker,
  story,
  receipt,
  latest,
  pinned,
  reactions,
  first,
  last,
  onOpen,
  onReact,
  onReply,
  onRetry,
}: {
  message: MessageRow;
  mine: boolean;
  parent: MessageRow | null;
  sticker: StickerRowView | null;
  /** `undefined` : pas une réponse à une story ; `null` : story expirée. */
  story: { caption: string } | null | undefined;
  receipt: "envoye" | "lu" | null;
  latest: boolean;
  pinned: boolean;
  reactions: ReactionSummary[];
  /** Premier et dernier d'une suite du même auteur : la suite se serre, seule
   *  sa dernière bulle porte la pointe. */
  first: boolean;
  last: boolean;
  onOpen: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onRetry: () => void;
}) {
  const router = useRouter();
  /* Seul un message qui vient d'arriver entre en scène : ouvrir un fil ne
     fait pas danser tout son historique. */
  const [fresh] = useState(() => Date.now() - Date.parse(m.created_at) < 4000);
  const line = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; on: boolean; timer: number } | null>(null);
  const stored = !m.deliveryStatus;

  /* Au doigt : tirer la bulle vers la droite pour répondre, la tenir pour
     ouvrir ses actions. Le déplacement s'écrit sur l'élément, sans rendu. */
  const drop = (reply: boolean) => {
    const state = drag.current;
    if (!state) return;
    window.clearTimeout(state.timer);
    drag.current = null;
    const el = line.current;
    if (!el) return;
    el.style.transition = "";
    el.style.transform = "";
    el.style.removeProperty("--pull");
    if (reply && state.dx >= 56) onReply();
  };
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" || !e.isPrimary) return;
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        dx: 0,
        on: false,
        timer: window.setTimeout(() => {
          drop(false);
          haptic("medium");
          onOpen();
        }, 420),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const state = drag.current;
      const el = line.current;
      if (!state || !el) return;
      const dx = e.clientX - state.x;
      const dy = Math.abs(e.clientY - state.y);
      if (!state.on) {
        if (dy > 10 || dx < -10) return drop(false);
        if (dx < 10 || dy > dx || !stored) return;
        state.on = true;
        window.clearTimeout(state.timer);
        el.setPointerCapture(e.pointerId);
        el.style.transition = "none";
      }
      const before = state.dx;
      state.dx = Math.max(0, dx - 10);
      // Passé le seuil, la bulle résiste : on sent que le geste est pris.
      const shown = state.dx < 56 ? state.dx : 56 + (state.dx - 56) * 0.25;
      el.style.transform = `translateX(${shown}px)`;
      el.style.setProperty("--pull", String(Math.min(1, state.dx / 56)));
      if (before < 56 && state.dx >= 56) haptic("light");
    },
    onPointerUp: () => drop(true),
    onPointerCancel: () => drop(false),
  };
  // Un sticker se pose nu : pas de bulle autour.
  const bare = Boolean(sticker) && !m.text && !parent;

  return (
    <div
      id={`dm-msg-${m.id}`}
      className={`m ${mine ? "me" : "them"}${first ? " dm-first" : ""}${last ? " dm-last" : ""}${fresh ? " dm-fresh" : ""}`}
    >
      <div className="dm-line" ref={line} {...swipe}>
        <span className="dm-pull" aria-hidden="true">
          <FxIcon name="reply" size={18} />
        </span>
        <div
          className={`bub${m.is_code ? " dm-code" : ""}${bare ? " dm-bare" : ""}`}
          style={{ whiteSpace: "pre-wrap" }}
          onContextMenu={(e) => {
            e.preventDefault();
            onOpen();
          }}
        >
          {parent ? (
            <button
              type="button"
              className="quote dm-quote"
              onClick={() =>
                document.getElementById(`dm-msg-${parent.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
              }
            >
              <b>{parent.author_name}</b>
              {parent.text || "Pièce jointe"}
            </button>
          ) : null}
          {story !== undefined ? (
            <span className="quote dm-quote">
              <b>Story</b>
              {story === null ? "Story expirée" : story.caption.trim() || "Sans légende"}
            </span>
          ) : null}
          <MessageAttachmentView
            gifUrl={m.gif_url}
            gifAlt={m.gif_alt}
            mediaUrl={m.media_url}
            mediaType={m.media_type}
            mediaWaveform={m.media_waveform}
            mediaDurationMs={m.media_duration_ms}
            sticker={sticker}
          />
          {m.is_code
            ? m.text
            : onlyObject(m.text) ? null : splitContent(m.text).map((part, i) => {
                if (part.href) return <InlineExternalLink key={i} href={part.href} text={part.text} plain />;
                const to = part.tag
                  ? `/search?tag=${encodeURIComponent(part.tag)}`
                  : part.mention
                    ? `/u/${encodeURIComponent(part.mention)}`
                    : null;
                return to ? (
                  <button key={i} type="button" className="dm-link" onClick={() => router.push(to)}>
                    {part.text}
                  </button>
                ) : (
                  <span key={i}>{part.text}</span>
                );
              })}
          {m.is_code ? null : <ObjectCards text={m.text} />}
          <span className="tm">
            {pinned ? <FxIcon name="pin" size={12} /> : null}
            {m.edited_at ? "modifié · " : ""}
            {m.deliveryStatus === "sending" ? "Envoi…" : m.deliveryStatus === "queued" ? "En attente du réseau" : clockTime(m.created_at)}
            {!m.deliveryStatus && receipt ? <Receipt state={receipt} isLatest={latest} /> : null}
          </span>
        </div>
        <span className="dm-tools">
          {stored ? (
            <button type="button" aria-label="Répondre" title="Répondre" onClick={onReply}>
              <FxIcon name="reply" size={18} />
            </button>
          ) : null}
          <button type="button" aria-label="Actions du message" title="Réagir et plus" aria-haspopup="dialog" onClick={onOpen}>
            <FxIcon name="smile" size={18} />
          </button>
        </span>
      </div>
      {m.deliveryStatus === "failed" ? (
        <button type="button" className="dm-retry" onClick={onRetry}>
          Échec de l&apos;envoi · Réessayer
        </button>
      ) : null}
      {reactions.length > 0 ? (
        <div className="reacts">
          {reactions.map((r) => (
            <button
              key={r.emoji}
              type="button"
              className="dm-react"
              aria-pressed={r.mine}
              aria-label={`Réaction ${r.emoji}, ${r.count}`}
              onClick={() => onReact(r.emoji)}
            >
              {r.emoji} {r.count > 1 ? <span key={r.count}>{r.count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Tout ce qu'on peut faire d'un message, dans une feuille. */
export function DmActions({
  message,
  me,
  pinned,
  mineReaction,
  onClose,
  onReact,
  onReply,
  onCopy,
  onForward,
  onPin,
  onEdit,
  onDelete,
}: {
  message: MessageRow;
  me: string;
  pinned: boolean;
  mineReaction: Set<string>;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onForward: () => void;
  onPin: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const mine = message.author_id === me;
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  // Un message pas encore arrivé n'existe pas en base : rien à y accrocher.
  const stored = !message.deliveryStatus;

  return (
    <Sheet open onClose={onClose} title="Message">
      <p className="dm-extract">{message.text || "Pièce jointe"}</p>
      {stored ? (
        <div className="dm-emojis" role="group" aria-label="Réagir">
          {MESSAGE_EMOJIS.map((emoji, i) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Réagir ${emoji}`}
              aria-pressed={mineReaction.has(emoji)}
              style={{ "--i": i } as React.CSSProperties}
              onClick={run(() => onReact(emoji))}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
      <div className="dm-acts">
        {stored ? (
          <button type="button" onClick={run(onReply)}>
            <FxIcon name="reply" size={20} /> Répondre
          </button>
        ) : null}
        {message.text ? (
          <button type="button" onClick={run(onCopy)}>
            <FxIcon name="copy" size={20} /> Copier le texte
          </button>
        ) : null}
        {stored ? (
          <>
            <button type="button" onClick={run(onForward)}>
              <FxIcon name="share" size={20} /> Transférer
            </button>
            <button type="button" onClick={run(onPin)}>
              <FxIcon name="pin" size={20} /> {pinned ? "Désépingler" : "Épingler"}
            </button>
          </>
        ) : null}
        {mine && stored ? (
          <>
            {message.text ? (
              <button type="button" onClick={run(onEdit)}>
                <FxIcon name="edit" size={20} /> Modifier
              </button>
            ) : null}
            <button type="button" className="dm-del" onClick={() => (confirming ? run(onDelete)() : setConfirming(true))}>
              <FxIcon name="trash" size={20} /> {confirming ? "Confirmer la suppression" : "Supprimer"}
            </button>
          </>
        ) : null}
        {!mine ? (
          <ReportButton
            me={me}
            targetId={message.id}
            targetType="direct_message"
            targetAuthorId={message.author_id}
            targetLabel="ce message privé"
          />
        ) : null}
      </div>
    </Sheet>
  );
}
