"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import type { IncomingFriendRequest } from "@/lib/friends";
import { REQUEST_MAX, sendMessageRequest, type MessageRequest } from "@/lib/message-requests";
import type { UserLite } from "@/lib/types";
import { listTime } from "@/lib/utils";

/** La ligne qui mène aux demandes, en tête de la messagerie. */
export function RequestsRow({ messages, friends, onOpen }: { messages: MessageRequest[]; friends: IncomingFriendRequest[]; onOpen: () => void }) {
  const total = messages.length + friends.length;
  if (total === 0) return null;
  const names = [...messages.map((one) => one.person.prenom), ...friends.map((one) => one.sender?.prenom ?? "Un compte")];
  return (
    <button type="button" className="rqs-row" onClick={onOpen}>
      <span className="rqs-faces" aria-hidden="true">
        {[...messages.map((one) => one.person), ...friends.map((one) => one.sender)].slice(0, 3).map((one, i) => (
          <Avatar key={one?.id ?? i} name={one?.prenom} handle={one?.pseudo} src={one?.avatar_url} color={one?.avatar_color} px={34} />
        ))}
      </span>
      <span><b>{total} demande{total > 1 ? "s" : ""}</b><small>{names.slice(0, 2).join(", ")}{total > 2 ? ` et ${total - 2} autre${total > 3 ? "s" : ""}` : ""}</small></span>
      <FxIcon name="chev" size={20} />
    </button>
  );
}

/** Ce que des inconnus ont écrit, et les demandes d'ami, au même endroit. */
export function RequestsSheet({ open, onClose, messages, friends, onAnswer, onFriend }: {
  open: boolean; onClose: () => void; messages: MessageRequest[]; friends: IncomingFriendRequest[];
  onAnswer: (request: MessageRequest, accept: boolean) => Promise<void>; onFriend: (request: IncomingFriendRequest, action: "accept" | "decline") => Promise<void>;
}) {
  const [busy, setBusy] = useState("");
  const run = (id: string, work: () => Promise<void>) => {
    setBusy(id);
    void work().finally(() => setBusy(""));
  };
  return (
    <Sheet open={open} onClose={onClose} title="Demandes">
      <div className="rqs">
        {messages.length + friends.length === 0 ? <p className="lvs-note">Personne n’attend de réponse.</p> : null}
        {messages.length > 0 ? (
          <ul>
            {messages.map((one) => (
              <li key={one.id}>
                <Link href={`/u/${one.person.pseudo}`}>
                  <Avatar name={one.person.prenom} handle={one.person.pseudo} src={one.person.avatar_url} color={one.person.avatar_color} px={44} />
                  <span><b>{one.person.prenom}</b><small>@{one.person.pseudo}, {listTime(one.created_at)}</small></span>
                </Link>
                <p>{one.text}</p>
                <div>
                  <button type="button" className="ev-b" data-kind="or" disabled={busy === one.id} onClick={() => run(one.id, () => onAnswer(one, true))}>Accepter</button>
                  <button type="button" className="ev-b" disabled={busy === one.id} onClick={() => run(one.id, () => onAnswer(one, false))}>Refuser</button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {messages.length > 0 ? <p className="lvs-note">Refuser ne prévient pas la personne. Pour ne plus rien recevoir d’elle, ouvre son profil et bloque-la.</p> : null}
        {friends.length > 0 ? (
          <section>
            <h3>Demandes d’ami</h3>
            <ul>
              {friends.map((one) => (
                <li key={one.id}>
                  <Link href={`/u/${one.sender?.pseudo ?? ""}`}>
                    <Avatar name={one.sender?.prenom} handle={one.sender?.pseudo} src={one.sender?.avatar_url} color={one.sender?.avatar_color} px={44} />
                    <span><b>{one.sender?.prenom ?? "Un compte"}</b><small>@{one.sender?.pseudo ?? "inconnu"}</small></span>
                  </Link>
                  <div>
                    <button type="button" className="ev-b" data-kind="or" disabled={busy === one.id} onClick={() => run(one.id, () => onFriend(one, "accept"))}>Accepter</button>
                    <button type="button" className="ev-b" disabled={busy === one.id} onClick={() => run(one.id, () => onFriend(one, "decline"))}>Refuser</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </Sheet>
  );
}

/** Le premier message à quelqu'un qu'on ne suit pas mutuellement. */
export function FirstMessage({ person, onClose }: { person: UserLite | null; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!person || busy) return;
    setBusy(true);
    const error = await sendMessageRequest(person.id, text);
    setBusy(false);
    if (error) return toast(error, "err");
    toast(`Message envoyé à ${person.prenom}`);
    setText("");
    onClose();
  }
  return (
    <Sheet open={person !== null} onClose={onClose} title={person ? `Écrire à ${person.prenom}` : "Écrire"}
      footer={<button type="button" className="ev-cta" disabled={busy || !text.trim()} onClick={() => void send()}>Envoyer la demande</button>}>
      <div className="fm">
        <p className="lvs-note">Vous ne vous suivez pas encore. {person?.prenom} recevra ce message dans ses demandes, et la conversation s’ouvre si la réponse est oui.</p>
        <label>Ton message
          <textarea className="cx-in" rows={5} maxLength={REQUEST_MAX} value={text} placeholder="Dis qui tu es et pourquoi tu écris" onChange={(e) => setText(e.target.value)} />
        </label>
        <p className="lvs-note" aria-live="polite">{REQUEST_MAX - text.length} caractères restants</p>
      </div>
    </Sheet>
  );
}
