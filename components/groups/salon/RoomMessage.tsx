"use client";

import { memo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import type { Fellow } from "@/components/groups/salon/useSalon";
import { MessageAttachmentView } from "@/components/MessageAttachments";
import { ReactionGlyph } from "@/components/messages/HouseEmojis";
import { CodePart, MessageText } from "@/components/messages/MessageText";
import { PollCard } from "@/components/messages/PollCard";
import { useSwipe } from "@/components/messages/useSwipe";
import { ObjectCards } from "@/components/ObjectCard";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import type { RoomRow, SalonThread } from "@/lib/groups/salon";
import { plainText } from "@/lib/message-format";
import type { MessageVote } from "@/lib/message-poll";
import { messagePreview } from "@/lib/message-preview";
import type { ReactionSummary } from "@/lib/messages";
import { onlyObject } from "@/lib/object-links";
import type { StickerRowView } from "@/lib/stickers";
import { clockTime } from "@/lib/utils";
import { badgeFor, xpOf } from "@/lib/verification";

/** Ce qu'une ligne peut demander au canal. L'objet ne change jamais. */
export type RowActs = {
  open: (message: RoomRow) => void;
  reply: (message: RoomRow) => void;
  react: (id: string, emoji: string) => void;
  emoji: (id: string) => void;
  who: (id: string) => void;
  retry: (id: string) => void;
  vote: (message: RoomRow, choice: number, on: boolean) => void;
  endPoll: (id: string) => void;
  view: (id: string) => void;
  jump: (id: string) => void;
  person: (id: string) => void;
  thread: (message: RoomRow) => void;
};

/** Une ligne de canal : qui, quand, quoi, et ce que les autres en ont fait. */
export const RoomMessage = memo(function RoomMessage({
  message: m, me, fellow, title, first, parent, parentFellow, sticker, thread, starred, pinned, cited, reactions, votes, names, found, write, act, prefix,
}: {
  /** `gm-` dans le canal, `gt-` dans un fil : les deux peuvent être à l'écran. */
  prefix: string;
  message: RoomRow;
  me: { id: string; pseudo: string };
  /** `undefined` : la personne a quitté le salon. */
  fellow: Fellow | undefined;
  /** « Créateur », « Modérateur » ou le rôle donné. */
  title: string;
  first: boolean;
  /** `undefined` : rien de cité ; `null` : le message cité n'est pas chargé. */
  parent: RoomRow | null | undefined;
  parentFellow: Fellow | undefined;
  sticker: StickerRowView | null;
  thread: SalonThread | undefined;
  starred: boolean;
  pinned: boolean;
  /** On me cite ici : la ligne se détache. */
  cited: boolean;
  reactions: ReactionSummary[];
  votes: MessageVote[];
  names: ReadonlyMap<string, string>;
  found: string;
  write: boolean;
  act: RowActs;
}) {
  // Seul un message qui vient d'arriver entre en scène.
  const [fresh] = useState(() => Date.now() - Date.parse(m.created_at) < 4000);
  const live = !m.deliveryStatus;
  const robot = Boolean(m.webhook_id);
  const mine = m.author_id === me.id && !robot;
  const { line, handlers } = useSwipe({ live: live && write, onReply: () => act.reply(m), onHold: () => act.open(m) });
  const name = robot ? m.author_name : fellow?.name ?? (m.author_name || "Ancien membre");
  const marks = <>{pinned ? <FxIcon name="pin" size={13} /> : null}{starred ? <FxIcon name="star" size={13} /> : null}{m.edited_at ? <small>modifié</small> : null}</>;

  return (
    <div id={`${prefix}${m.id}`} className={`gm${first ? " gm-first" : ""}${fresh ? " gm-fresh" : ""}`} data-cited={cited || undefined} data-pending={!live || undefined}>
      <div className="gm-line" ref={line} {...handlers} onContextMenu={(e) => { e.preventDefault(); act.open(m); }}>
        <span className="dm-pull" aria-hidden="true"><FxIcon name="reply" size={18} /></span>
        {first ? (
          robot ? <span className="gm-face"><span className="gm-bot" aria-hidden="true"><FxIcon name="code" size={20} /></span></span> : (
            <button type="button" className="gm-face" aria-label={`Voir ${name}`} onClick={() => act.person(m.author_id)}>
              <Avatar name={fellow?.prenom ?? m.author_name} handle={fellow?.pseudo} color={fellow?.color ?? m.author_color} src={fellow?.photo} px={40} />
            </button>
          )
        ) : <time className="gm-at" dateTime={m.created_at}>{clockTime(m.created_at)}</time>}
        <div className="gm-body">
          {parent !== undefined ? (
            <button type="button" className="gm-ref" onClick={() => act.jump(m.reply_to_id!)}>
              {parent ? <><b>{parent.webhook_id ? parent.author_name : parentFellow?.name ?? parent.author_name}</b><span>{plainText(messagePreview(parent)) || "Pièce jointe"}</span></> : <span>Voir le message d&apos;origine</span>}
            </button>
          ) : null}
          {first ? (
            <div className="gm-head">
              {robot ? <b className="ms-name">{name}</b> : <button type="button" className="ms-name" data-tone={fellow?.tone || undefined} onClick={() => act.person(m.author_id)}>{name}</button>}
              {fellow?.row.user && (fellow.row.user.verified || fellow.row.user.is_admin) ? <VerifiedBadge size="sm" tier={badgeFor(fellow.row.user, xpOf(fellow.row.user))} /> : null}
              {robot || title ? <em className="gm-tag" data-tone={robot ? undefined : fellow?.tone || undefined}>{robot ? "Robot" : title}</em> : null}
              <time dateTime={m.created_at}>{m.deliveryStatus === "sending" ? "Envoi…" : clockTime(m.created_at)}</time>
              {marks}
            </div>
          ) : null}
          {m.forwarded ? <span className="ms-fwd"><FxIcon name="share" size={13} />Transféré</span> : null}
          <MessageAttachmentView gifUrl={m.gif_url} gifAlt={m.gif_alt} mediaUrl={m.media_url} mediaType={m.media_type} mediaWaveform={m.media_waveform} mediaDurationMs={m.media_duration_ms}
            mediaName={m.media_name} mediaSize={m.media_size} sticker={sticker} onOpen={() => act.view(m.id)} />
          {m.poll ? (
            <PollCard text={m.text} many={m.poll === "plusieurs"} closed={Boolean(m.poll_closed_at)} votes={votes} me={me.id} names={names}
              onVote={(choice, on) => act.vote(m, choice, on)} onEnd={mine && live ? () => act.endPoll(m.id) : undefined} />
          ) : m.is_code ? <CodePart text={m.text} /> : !m.text || onlyObject(m.text) ? null : <div className="gm-text"><MessageText text={m.text} me={me.pseudo} found={found} />{first ? null : <span className="gm-marks">{marks}</span>}</div>}
          {m.is_code || m.poll ? null : <ObjectCards text={m.text} />}
          {m.deliveryStatus === "failed" ? <button type="button" className="dm-retry" onClick={() => act.retry(m.id)}>Pas envoyé. Réessayer</button> : null}
          {reactions.length > 0 ? (
            <div className="gm-reacts">
              {reactions.map((r) => (
                <button key={r.emoji} type="button" className="dm-react" aria-pressed={r.mine} aria-label={`Réaction ${r.emoji.startsWith("e:") ? "du salon" : r.emoji}, ${r.count}`} onClick={() => act.react(m.id, r.emoji)}
                  onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); act.who(m.id); }}>
                  <ReactionGlyph emoji={r.emoji} /> <span key={r.count}>{r.count}</span>
                </button>
              ))}
              <button type="button" className="dm-react gm-plus" aria-label="Ajouter une réaction" onClick={() => act.emoji(m.id)}><FxIcon name="smile" size={17} /></button>
            </div>
          ) : null}
          {thread ? (
            <button type="button" className="gm-fil" onClick={() => act.thread(m)}>
              <FxIcon name="fork" size={16} /><b>{thread.title}</b><span>{thread.replies === 0 ? "Aucune réponse" : `${thread.replies} réponse${thread.replies > 1 ? "s" : ""}`}</span><FxIcon name="chev" size={16} />
            </button>
          ) : null}
        </div>
        <span className="gm-tools">
          {live ? <button type="button" aria-label="Réagir" title="Réagir" onClick={() => act.emoji(m.id)}><FxIcon name="smile" size={18} /></button> : null}
          {live && write ? <button type="button" aria-label="Répondre" title="Répondre" onClick={() => act.reply(m)}><FxIcon name="reply" size={18} /></button> : null}
          <button type="button" aria-label="Actions du message" title="Plus" aria-haspopup="dialog" onClick={() => act.open(m)}><FxIcon name="more" size={18} /></button>
        </span>
      </div>
    </div>
  );
});
