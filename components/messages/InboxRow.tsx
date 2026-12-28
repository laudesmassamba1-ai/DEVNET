"use client";

import { memo, useRef } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { PeerAvatar } from "@/components/messages/PeerAvatar";
import { isGroup, titleOf, type Peer } from "@/lib/conversations";
import { haptic } from "@/lib/haptics";
import { isUnread, type Standing } from "@/lib/inbox";
import { eventLine } from "@/lib/message-events";
import { plainText } from "@/lib/message-format";
import { isMuted } from "@/lib/quiet";
import { listTime } from "@/lib/utils";

/** La dernière chose qui s'est passée, en une ligne. */
export function lastLine(peer: Peer, me: string): string {
  const { conv } = peer;
  const names = new Map(peer.people.map((one) => [one.id, one.prenom]));
  if (conv.last_event) {
    const note = conv.last_event === "duree" ? String(conv.ttl_s ?? 0) : conv.last_event === "regles" ? (conv.only_admins_write ? "admins" : "tous") : conv.title ?? "";
    return eventLine({ event: conv.last_event, author_id: conv.last_author ?? "", author_name: "", event_targets: [], event_note: note }, names, me);
  }
  const said = plainText(conv.last_message ?? "");
  if (!said) return conv.last_id ? "Message supprimé" : "Pas encore de message";
  if (conv.last_author === me) return `Toi : ${said}`;
  return isGroup(conv) && conv.last_author ? `${names.get(conv.last_author) ?? "Ancien membre"} : ${said}` : said;
}

/** Une conversation dans la liste. Un appui long ou un clic droit ouvre ses réglages. */
export const InboxRow = memo(function InboxRow({ peer, me, standing, seen, draft, typing, open, onOpen, onMenu }: {
  peer: Peer; me: string; standing: Standing | undefined; seen?: string; draft: string; typing: boolean; open: boolean; onOpen: (peer: Peer) => void; onMenu: (peer: Peer) => void;
}) {
  const hold = useRef<{ timer: number; x: number; y: number; done: boolean } | null>(null);
  const { conv } = peer;
  const count = standing?.unread ?? 0;
  const unread = isUnread(standing) && !open;
  const stop = () => { if (hold.current) window.clearTimeout(hold.current.timer); };
  return (
    <button
      type="button" className={`row${unread ? " unread" : ""}`} aria-current={open ? "page" : undefined}
      onClick={() => { if (hold.current?.done) { hold.current = null; return; } onOpen(peer); }}
      onContextMenu={(e) => { e.preventDefault(); if (!hold.current?.done) onMenu(peer); }}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse") return;
        const state = { x: e.clientX, y: e.clientY, done: false, timer: 0 };
        state.timer = window.setTimeout(() => { state.done = true; haptic("medium"); onMenu(peer); }, 460);
        hold.current = state;
      }}
      onPointerMove={(e) => { const at = hold.current; if (at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) stop(); }}
      onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
    >
      <PeerAvatar peer={peer} px={52} seen={seen} />
      <span className="mid">
        <span className="l1">
          <b>{titleOf(peer)}</b>
          {isMuted(standing?.muted_until) ? <FxIcon name="belloff" size={15} /> : null}
          {conv.last_message_at ? <span className="meta time">{listTime(conv.last_message_at)}</span> : null}
        </span>
        <span className="l2">
          <span className="tx">{typing ? <span className="typ">écrit…</span> : draft && !open ? <span><b className="ms-draft">Brouillon</b> {plainText(draft)}</span> : <span>{lastLine(peer, me)}</span>}</span>
          {unread && (standing?.mentions ?? 0) > 0 ? <span className="cnt" aria-label="On t'a cité">@</span> : null}
          {unread ? <span className="cnt" aria-label={count > 0 ? `${count} non lu${count > 1 ? "s" : ""}` : "Non lu"} data-dot={count === 0}>{count > 0 ? count > 99 ? "99+" : <Swap>{count}</Swap> : null}</span> : standing?.pinned_at ? <FxIcon name="pin" size={15} /> : null}
        </span>
      </span>
    </button>
  );
});
