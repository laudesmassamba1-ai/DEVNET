"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FxIcon } from "@/components/flamme/FxIcon";
import { MessageAttachmentView } from "@/components/MessageAttachments";
import { Receipt } from "@/components/Receipt";
import { ReportButton } from "@/components/ReportButton";
import { Sheet } from "@/components/Sheet";
import type { MessageRow } from "@/lib/message-delivery";
import { MESSAGE_EMOJIS, type ReactionSummary } from "@/lib/messages";
import type { StickerRowView } from "@/lib/stickers";
import { splitContent } from "@/lib/text";
import { clockTime } from "@/lib/utils";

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
  onOpen,
  onReact,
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
  onOpen: () => void;
  onReact: (emoji: string) => void;
  onRetry: () => void;
}) {
  const router = useRouter();
  // Un sticker se pose nu : pas de bulle autour.
  const bare = Boolean(sticker) && !m.text && !parent;

  return (
    <div id={`dm-msg-${m.id}`} className={`m ${mine ? "me" : "them"}`}>
      <div className="dm-line">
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
            : splitContent(m.text).map((part, i) => {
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
          <span className="tm">
            {pinned ? <FxIcon name="pin" size={12} /> : null}
            {m.edited_at ? "modifié · " : ""}
            {m.deliveryStatus === "sending" ? "Envoi…" : m.deliveryStatus === "queued" ? "En attente du réseau" : clockTime(m.created_at)}
            {!m.deliveryStatus && receipt ? <Receipt state={receipt} isLatest={latest} /> : null}
          </span>
        </div>
        <button type="button" className="dm-more" aria-label="Actions du message" aria-haspopup="dialog" onClick={onOpen}>
          <FxIcon name="more" size={18} />
        </button>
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
              {r.emoji} {r.count > 1 ? r.count : null}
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
            <FxIcon name="msg" size={20} /> Répondre
          </button>
        ) : null}
        {message.text ? (
          <button type="button" onClick={run(onCopy)}>
            <FxIcon name="file" size={20} /> Copier le texte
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
              <FxIcon name="x" size={20} /> {confirming ? "Confirmer la suppression" : "Supprimer"}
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
