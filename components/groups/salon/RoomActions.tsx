"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { ReportButton } from "@/components/ReportButton";
import { Sheet } from "@/components/Sheet";
import type { RoomRow } from "@/lib/groups/salon";
import { plainText } from "@/lib/message-format";
import { messagePreview } from "@/lib/message-preview";
import { MESSAGE_EMOJIS } from "@/lib/messages";

/** Tout ce qu'on peut faire d'un message de salon. */
export function RoomActions({ message, me, starred, pinned, threaded, mineReaction, may, onClose, onReact, onMoreEmojis, on }: {
  message: RoomRow;
  me: string;
  starred: boolean;
  pinned: boolean;
  /** Ce message a déjà un fil : on l'ouvre au lieu d'en créer un. */
  threaded: boolean;
  mineReaction: Set<string>;
  may: { write: boolean; thread: boolean; pin: boolean; erase: boolean };
  onClose: () => void;
  onReact: (emoji: string) => void;
  onMoreEmojis: () => void;
  on: { reply: () => void; thread: () => void; copy: () => void; link: () => void; forward: () => void; edit: () => void; pin: () => void; star: () => void; later: () => void; info: () => void; remove: () => void };
}) {
  const [erasing, setErasing] = useState(false);
  const mine = message.author_id === me && !message.webhook_id;
  const live = !message.deliveryStatus;
  const run = (action: () => void) => () => { onClose(); action(); };
  if (erasing) {
    return (
      <Sheet open onClose={onClose} title="Supprimer ce message ?">
        <div className="dm-acts">
          <p className="lvs-note">{threaded ? "Son fil et toutes les réponses partent avec lui, pour tout le salon." : "Il disparaît pour tout le salon."}</p>
          <button type="button" className="dm-del" onClick={run(on.remove)}><FxIcon name="trash" size={20} /> Supprimer</button>
          <button type="button" onClick={onClose}><FxIcon name="x" size={20} /> Annuler</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title="Message">
      <p className="dm-extract">{plainText(messagePreview(message)) || "Pièce jointe"}</p>
      {live ? (
        <div className="dm-emojis" role="group" aria-label="Réagir">
          {MESSAGE_EMOJIS.map((emoji, i) => (
            <button key={emoji} type="button" aria-label={`Réagir ${emoji}`} aria-pressed={mineReaction.has(emoji)} style={{ "--i": i } as React.CSSProperties} onClick={run(() => onReact(emoji))}>{emoji}</button>
          ))}
          <button type="button" className="ms-more" aria-label="Tous les emojis" style={{ "--i": MESSAGE_EMOJIS.length } as React.CSSProperties} onClick={run(onMoreEmojis)}><FxIcon name="plus" size={20} /></button>
        </div>
      ) : null}
      <div className="dm-acts">
        {live && may.write ? <button type="button" onClick={run(on.reply)}><FxIcon name="reply" size={20} /> Répondre</button> : null}
        {live && (threaded || may.thread) ? <button type="button" onClick={run(on.thread)}><FxIcon name="fork" size={20} /> {threaded ? "Ouvrir le fil" : "Ouvrir un fil"}</button> : null}
        {message.text ? <button type="button" onClick={run(on.copy)}><FxIcon name="copy" size={20} /> Copier le texte</button> : null}
        {live ? (
          <>
            <button type="button" onClick={run(on.link)}><FxIcon name="link" size={20} /> Copier le lien</button>
            <button type="button" onClick={run(on.forward)}><FxIcon name="share" size={20} /> Transférer</button>
            {mine && message.text && !message.poll ? <button type="button" onClick={run(on.edit)}><FxIcon name="edit" size={20} /> Modifier</button> : null}
            {may.pin ? <button type="button" onClick={run(on.pin)}><FxIcon name="pin" size={20} /> {pinned ? "Désépingler" : "Épingler pour tous"}</button> : null}
            <button type="button" onClick={run(on.star)}><FxIcon name="star" size={20} /> {starred ? "Retirer des importants" : "Garder dans mes importants"}</button>
            {message.thread_id ? null : <button type="button" onClick={run(on.later)}><FxIcon name="belloff" size={20} /> Marquer comme non lu</button>}
            {mine && !message.thread_id ? <button type="button" onClick={run(on.info)}><FxIcon name="info" size={20} /> Qui a lu</button> : null}
          </>
        ) : null}
        {mine || may.erase ? <button type="button" className="dm-del" onClick={() => setErasing(true)}><FxIcon name="trash" size={20} /> Supprimer</button> : null}
        {!mine && live && !message.webhook_id ? <ReportButton me={me} targetId={message.id} targetType="group_message" targetAuthorId={message.author_id} targetLabel="ce message" /> : null}
      </div>
    </Sheet>
  );
}
