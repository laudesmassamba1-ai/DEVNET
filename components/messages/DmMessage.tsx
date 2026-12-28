"use client";

import { memo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { MessageAttachmentView } from "@/components/MessageAttachments";
import { CodePart, MessageText } from "@/components/messages/MessageText";
import { PollCard } from "@/components/messages/PollCard";
import { useSwipe } from "@/components/messages/useSwipe";
import { ObjectCards } from "@/components/ObjectCard";
import { Receipt } from "@/components/Receipt";
import { ReportButton } from "@/components/ReportButton";
import { Sheet } from "@/components/Sheet";
import type { Person } from "@/lib/conversations";
import type { MessageRow } from "@/lib/message-delivery";
import type { MessageVote } from "@/lib/message-poll";
import { messagePreview } from "@/lib/message-preview";
import { plainText } from "@/lib/message-format";
import { toneOf } from "@/lib/message-thread";
import { MESSAGE_EMOJIS, type ReactionSummary } from "@/lib/messages";
import { onlyObject } from "@/lib/object-links";
import type { StickerRowView } from "@/lib/stickers";
import { clockTime } from "@/lib/utils";

/** Ce qu'une bulle peut demander à la conversation. Un seul objet stable : une
 *  bulle ne se redessine que si son message change. */
export type BubbleActs = {
  open: (message: MessageRow) => void;
  reply: (message: MessageRow) => void;
  react: (id: string, emoji: string) => void;
  who: (message: MessageRow) => void;
  retry: (id: string) => void;
  vote: (message: MessageRow, choice: number, on: boolean) => void;
  endPoll: (id: string) => void;
  view: (id: string) => void;
  jump: (id: string) => void;
  select: (id: string) => void;
};

export const NO_REACTIONS: ReactionSummary[] = [];
export const NO_VOTES: MessageVote[] = [];

/** Une bulle : auteur, citation, pièce jointe, texte, accusé, réactions. */
export const DmMessage = memo(function DmMessage({
  message: m, me, mine, author, parent, sticker, story, receipt, latest, starred, pinned, reactions, votes, names, first, last, selecting, selected, found, act,
}: {
  message: MessageRow;
  me: { id: string; pseudo: string };
  mine: boolean;
  /** En groupe : qui parle. `undefined` à deux, où cela se voit déjà. */
  author?: Person | null;
  /** `undefined` : rien de cité ; `null` : le message cité n'est pas chargé. */
  parent: MessageRow | null | undefined;
  sticker: StickerRowView | null;
  /** `undefined` : pas une réponse à une story ; `null` : story expirée. */
  story: { caption: string } | null | undefined;
  receipt: "envoye" | "lu" | null;
  latest: boolean;
  starred: boolean;
  pinned: boolean;
  reactions: ReactionSummary[];
  votes: MessageVote[];
  names: ReadonlyMap<string, string>;
  /** Premier et dernier d'une suite du même auteur : la suite se serre, seule
   *  sa dernière bulle porte la pointe. */
  first: boolean;
  last: boolean;
  selecting: boolean;
  selected: boolean;
  found: string;
  act: BubbleActs;
}) {
  /* Seul un message qui vient d'arriver entre en scène : ouvrir un fil ne
     fait pas danser tout son historique. */
  const [fresh] = useState(() => Date.now() - Date.parse(m.created_at) < 4000);
  const stored = !m.deliveryStatus;
  const gone = Boolean(m.deleted_at);
  const live = stored && !gone;

  const { line, handlers } = useSwipe({ live, off: selecting, onReply: () => act.reply(m), onHold: () => act.open(m) });
  // Un sticker ou quelques emojis se posent nus : pas de bulle autour.
  const bare = !gone && Boolean(sticker) && !m.text && parent === undefined;
  const called = author !== undefined && first && !mine;

  return (
    <div
      id={`dm-msg-${m.id}`}
      className={`m ${mine ? "me" : "them"}${first ? " dm-first" : ""}${last ? " dm-last" : ""}${fresh ? " dm-fresh" : ""}${author !== undefined && !mine ? " ms-in" : ""}`}
      data-selected={selecting ? selected : undefined}
      onClickCapture={selecting ? (e) => { e.preventDefault(); e.stopPropagation(); if (live) act.select(m.id); } : undefined}
    >
      {selecting ? <span className="ms-tick" data-on={selected} aria-hidden="true"><FxIcon name="check" size={15} /></span> : null}
      {author !== undefined && !mine && last ? (
        <span className="ms-face"><Avatar name={author?.prenom ?? m.author_name} handle={author?.pseudo} color={author?.avatar_color} src={author?.avatar_url} px={32} /></span>
      ) : null}
      <div className="dm-line" ref={line} {...handlers}>
        <span className="dm-pull" aria-hidden="true"><FxIcon name="reply" size={18} /></span>
        <div
          className={`bub${bare ? " dm-bare" : ""}${gone ? " ms-gone" : ""}${m.poll && !gone ? " ms-wide" : ""}`}
          onContextMenu={(e) => { if (selecting) return; e.preventDefault(); act.open(m); }}
        >
          {called ? <span className="ms-name" data-tone={toneOf(m.author_id)}>{author?.prenom || m.author_name || "Ancien membre"}</span> : null}
          {gone ? <span className="ms-gone__say"><FxIcon name="trash" size={15} />{mine ? "Tu as supprimé ce message" : "Message supprimé"}</span> : (
            <>
              {m.forwarded ? <span className="ms-fwd"><FxIcon name="share" size={13} />Transféré</span> : null}
              {parent !== undefined ? (
                <button type="button" className="quote dm-quote" onClick={() => act.jump(m.reply_to_id!)}>
                  <b>{parent ? (parent.author_id === me.id ? "Toi" : names.get(parent.author_id) ?? parent.author_name) : "Message d'origine"}</b>
                  {parent ? (parent.deleted_at ? "Message supprimé" : plainText(messagePreview(parent)) || "Pièce jointe") : "Touche pour le retrouver"}
                </button>
              ) : null}
              {story !== undefined ? <span className="quote dm-quote"><b>Story</b>{story === null ? "Story expirée" : story.caption.trim() || "Sans légende"}</span> : null}
              <MessageAttachmentView
                gifUrl={m.gif_url} gifAlt={m.gif_alt} mediaUrl={m.media_url} mediaType={m.media_type} mediaWaveform={m.media_waveform} mediaDurationMs={m.media_duration_ms}
                mediaName={m.media_name} mediaSize={m.media_size} sticker={sticker} onOpen={() => act.view(m.id)}
              />
              {m.poll ? (
                <PollCard text={m.text} many={m.poll === "plusieurs"} closed={Boolean(m.poll_closed_at)} votes={votes} me={me.id} names={names}
                  onVote={(choice, on) => act.vote(m, choice, on)} onEnd={mine && stored ? () => act.endPoll(m.id) : undefined} />
              ) : m.is_code ? <CodePart text={m.text} /> : !m.text || onlyObject(m.text) ? null : <MessageText text={m.text} me={me.pseudo} found={found} />}
              {m.is_code || m.poll ? null : <ObjectCards text={m.text} />}
            </>
          )}
          <span className="tm">
            {pinned ? <FxIcon name="pin" size={12} /> : null}
            {starred ? <FxIcon name="star" size={12} /> : null}
            {m.expires_at && !gone ? <FxIcon name="timer" size={12} /> : null}
            {m.edited_at && !gone ? "modifié · " : ""}
            {m.deliveryStatus === "sending" ? "Envoi…" : m.deliveryStatus === "queued" ? "En attente du réseau" : clockTime(m.created_at)}
            {live && receipt ? <Receipt state={receipt} isLatest={latest} /> : null}
          </span>
        </div>
        {selecting ? null : (
          <span className="dm-tools">
            {live ? <button type="button" aria-label="Répondre" title="Répondre" onClick={() => act.reply(m)}><FxIcon name="reply" size={18} /></button> : null}
            <button type="button" aria-label="Actions du message" title="Réagir et plus" aria-haspopup="dialog" onClick={() => act.open(m)}><FxIcon name="smile" size={18} /></button>
          </span>
        )}
      </div>
      {m.deliveryStatus === "failed" ? <button type="button" className="dm-retry" onClick={() => act.retry(m.id)}>Pas envoyé. Réessayer</button> : null}
      {reactions.length > 0 && !gone ? (
        <div className="reacts">
          {reactions.map((r) => (
            <button key={r.emoji} type="button" className="dm-react" aria-pressed={r.mine} aria-label={`Réaction ${r.emoji}, ${r.count}`} onClick={() => act.react(m.id, r.emoji)}
              onContextMenu={(e) => { e.preventDefault(); act.who(m); }}>
              {r.emoji} {r.count > 1 ? <span key={r.count}>{r.count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
});

/** Tout ce qu'on peut faire d'un message, dans une feuille. */
export function DmActions({ message, me, starred, pinned, mineReaction, may, onClose, onReact, onMoreEmojis, onDelete, on }: {
  message: MessageRow;
  me: string;
  starred: boolean;
  pinned: boolean;
  mineReaction: Set<string>;
  /** Ce que mon rôle dans la conversation permet. */
  may: { write: boolean; pin: boolean; erase: boolean };
  onClose: () => void;
  onReact: (emoji: string) => void;
  onMoreEmojis: () => void;
  onDelete: (everyone: boolean) => void;
  on: { reply: () => void; copy: () => void; forward: () => void; select: () => void; star: () => void; pin: () => void; edit: () => void; info?: () => void; alone?: () => void };
}) {
  const [erasing, setErasing] = useState(false);
  const mine = message.author_id === me;
  const gone = Boolean(message.deleted_at);
  // Un message pas encore arrivé n'existe pas en base : rien à y accrocher.
  const live = !message.deliveryStatus && !gone;
  const run = (action: () => void) => () => { onClose(); action(); };
  const everyone = live && (mine || may.erase);

  if (erasing) {
    return (
      <Sheet open onClose={onClose} title="Supprimer ce message ?">
        <div className="dm-acts">
          {everyone ? <button type="button" className="dm-del" onClick={run(() => onDelete(true))}><FxIcon name="trash" size={20} /> Pour tout le monde</button> : null}
          <button type="button" className={everyone ? undefined : "dm-del"} onClick={run(() => onDelete(false))}><FxIcon name="msgoff" size={20} /> Seulement pour moi</button>
          <button type="button" onClick={onClose}><FxIcon name="x" size={20} /> Annuler</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title="Message">
      <p className="dm-extract">{gone ? "Message supprimé" : plainText(messagePreview(message)) || "Pièce jointe"}</p>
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
        {live && on.alone ? <button type="button" onClick={run(on.alone)}><FxIcon name="msg" size={20} /> Répondre en privé</button> : null}
        {!gone && message.text ? <button type="button" onClick={run(on.copy)}><FxIcon name="copy" size={20} /> Copier le texte</button> : null}
        {live ? (
          <>
            <button type="button" onClick={run(on.forward)}><FxIcon name="share" size={20} /> Transférer</button>
            {mine && message.text && !message.poll && may.write ? <button type="button" onClick={run(on.edit)}><FxIcon name="edit" size={20} /> Modifier</button> : null}
            {may.pin ? <button type="button" onClick={run(on.pin)}><FxIcon name="pin" size={20} /> {pinned ? "Désépingler" : "Épingler pour tous"}</button> : null}
            <button type="button" onClick={run(on.star)}><FxIcon name="star" size={20} /> {starred ? "Retirer des importants" : "Garder dans mes importants"}</button>
            {mine && on.info ? <button type="button" onClick={run(on.info)}><FxIcon name="info" size={20} /> Qui a lu</button> : null}
            <button type="button" onClick={run(on.select)}><FxIcon name="checks" size={20} /> Sélectionner</button>
          </>
        ) : null}
        <button type="button" className="dm-del" onClick={() => setErasing(true)}><FxIcon name="trash" size={20} /> Supprimer</button>
        {!mine && !gone ? <ReportButton me={me} targetId={message.id} targetType="direct_message" targetAuthorId={message.author_id} targetLabel="ce message privé" /> : null}
      </div>
    </Sheet>
  );
}
