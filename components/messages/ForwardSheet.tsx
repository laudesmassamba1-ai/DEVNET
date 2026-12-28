"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { PeerAvatar } from "@/components/messages/PeerAvatar";
import { Sheet } from "@/components/Sheet";
import { filterConversations, isGroup, mayWriteIn, titleOf, type Peer } from "@/lib/conversations";
import type { MessageRow } from "@/lib/message-delivery";
import { plainText } from "@/lib/message-format";
import { messagePreview } from "@/lib/message-preview";

const MOST = 5;

/** Transférer à une ou plusieurs conversations. */
export function ForwardSheet({ messages, peers, me, onClose, onSend }: { messages: MessageRow[]; peers: Peer[]; me: string; onClose: () => void; onSend: (to: Peer[]) => void }) {
  const [words, setWords] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  if (messages.length === 0) return null;
  const open = peers.filter((peer) => mayWriteIn(peer.conv, me) && (isGroup(peer.conv) || peer.other));
  const rows = filterConversations(open, words) ?? [];
  const media = messages.some((one) => one.media_url);
  return (
    <Sheet open onClose={onClose} title={messages.length > 1 ? `Transférer ${messages.length} messages` : "Transférer"}
      footer={<button type="button" className="ev-cta" disabled={chosen.length === 0} onClick={() => { onSend(open.filter((peer) => chosen.includes(peer.conv.id))); onClose(); }}>
        {chosen.length > 1 ? `Envoyer à ${chosen.length} conversations` : "Envoyer"}</button>}>
      <div className="ms-pick">
        {messages.length === 1 ? <p className="dm-extract">{plainText(messagePreview(messages[0])) || "Pièce jointe"}</p> : null}
        <label className="search ms-pick__q"><FxIcon name="search" size={20} /><input value={words} placeholder="Chercher une conversation" aria-label="Chercher une conversation" onChange={(e) => setWords(e.target.value)} /></label>
        <ul className="ms-people">
          {rows.map((peer) => {
            const on = chosen.includes(peer.conv.id);
            const closed = media && peer.other?.dm_media === false;
            return (
              <li key={peer.conv.id}>
                <button type="button" aria-pressed={on} disabled={closed || (!on && chosen.length >= MOST)} onClick={() => setChosen((prev) => (on ? prev.filter((id) => id !== peer.conv.id) : [...prev, peer.conv.id]))}>
                  <PeerAvatar peer={peer} px={44} />
                  <span><b>{titleOf(peer)}</b><small>{closed ? "N'accepte pas les photos et vidéos" : isGroup(peer.conv) ? `${peer.conv.participants.length} personnes` : `@${peer.other?.pseudo}`}</small></span>
                  <i className="ms-tick"><FxIcon name="check" size={15} /></i>
                </button>
              </li>
            );
          })}
        </ul>
        {rows.length === 0 ? <p className="lvs-note">Aucune conversation ne correspond.</p> : null}
        {chosen.length >= MOST ? <p className="lvs-note" role="status">{MOST} conversations à la fois.</p> : null}
      </div>
    </Sheet>
  );
}
