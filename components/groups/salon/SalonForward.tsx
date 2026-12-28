"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { PeerAvatar } from "@/components/messages/PeerAvatar";
import { Sheet } from "@/components/Sheet";
import { filterConversations, isGroup, mayWriteIn, titleOf, type Peer } from "@/lib/conversations";
import { fold } from "@/lib/fold";
import { kindIcon, nameOfChannel, type RoomRow, type SalonChannel } from "@/lib/groups/salon";
import { fetchInbox } from "@/lib/inbox";
import { plainText } from "@/lib/message-format";
import { messagePreview } from "@/lib/message-preview";

const MOST = 5;

/** Transférer un message du salon, vers un autre canal ou en privé. */
export function SalonForward({ message, me, channels, onClose, onSend }: {
  message: RoomRow; me: string; channels: SalonChannel[]; onClose: () => void; onSend: (channels: SalonChannel[], peers: Peer[]) => void;
}) {
  const [words, setWords] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [peers, setPeers] = useState<Peer[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchInbox(me).then((inbox) => { if (alive) setPeers(inbox.peers.filter((one) => mayWriteIn(one.conv, me) && (isGroup(one.conv) || one.other))); }, () => undefined);
    return () => { alive = false; };
  }, [me]);
  const flip = (id: string) => setPicked((prev) => (prev.includes(id) ? prev.filter((one) => one !== id) : prev.length < MOST ? [...prev, id] : prev));
  const rooms = channels.filter((one) => one.kind !== "vocal" && one.kind !== "forum" && fold(nameOfChannel(one)).includes(fold(words)));
  const talks = filterConversations(peers, words) ?? [];
  const row = (id: string, face: React.ReactNode, name: string, say: string) => (
    <li key={id}>
      <button type="button" aria-pressed={picked.includes(id)} disabled={!picked.includes(id) && picked.length >= MOST} onClick={() => flip(id)}>
        {face}<span><b>{name}</b>{say ? <small>{say}</small> : null}</span><i className="ms-tick"><FxIcon name="check" size={15} /></i>
      </button>
    </li>
  );
  return (
    <Sheet open onClose={onClose} title="Transférer"
      footer={<button type="button" className="ev-cta" disabled={picked.length === 0} onClick={() => { onSend(channels.filter((one) => picked.includes(one.id)), peers.filter((one) => picked.includes(one.conv.id))); onClose(); }}>{picked.length > 1 ? `Envoyer à ${picked.length} endroits` : "Envoyer"}</button>}>
      <div className="ms-pick">
        <p className="dm-extract">{plainText(messagePreview(message)) || "Pièce jointe"}</p>
        <label className="search ms-pick__q"><FxIcon name="search" size={20} /><input value={words} placeholder="Chercher un canal ou une personne" aria-label="Chercher un canal ou une personne" onChange={(e) => setWords(e.target.value)} /></label>
        <ul className="ms-people">
          {rooms.map((one) => row(one.id, <span className="ms-ava gm-hash"><FxIcon name={kindIcon(one)} size={20} /></span>, nameOfChannel(one), one.topic ?? ""))}
          {talks.map((peer) => row(peer.conv.id, <PeerAvatar peer={peer} px={44} />, titleOf(peer), isGroup(peer.conv) ? `${peer.conv.participants.length} personnes` : `@${peer.other?.pseudo}`))}
        </ul>
        {rooms.length + talks.length === 0 ? <p className="lvs-note">Rien ne correspond.</p> : null}
        {picked.length >= MOST ? <p className="lvs-note" role="status">{MOST} endroits à la fois.</p> : null}
      </div>
    </Sheet>
  );
}
