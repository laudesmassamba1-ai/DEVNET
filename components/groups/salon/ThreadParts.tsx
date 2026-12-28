"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { changeThread, openThread, type RoomRow, type SalonThread } from "@/lib/groups/salon";
import { focusOnMount } from "@/lib/focus-on-mount";
import { plainText } from "@/lib/message-format";
import { messagePreview } from "@/lib/message-preview";
import { extractOf } from "@/lib/message-thread";
import { listTime } from "@/lib/utils";

/** Ouvrir un fil sur un message : on lui donne un nom, déjà proposé. */
export function NameThread({ group, channel, me, message, onClose, onOpened }: { group: string; channel: string; me: string; message: RoomRow; onClose: () => void; onOpened: (thread: SalonThread) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(() => extractOf(plainText(messagePreview(message)), 60) || "Nouveau fil");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (busy || title.trim().length < 2) return;
    setBusy(true);
    const { thread, error } = await openThread(group, channel, message.id, me, title.trim());
    setBusy(false);
    if (!thread) return toast(error ?? "Le fil ne s'est pas ouvert, réessaie", "err");
    onOpened(thread);
  }
  return (
    <Sheet open onClose={onClose} title="Ouvrir un fil" footer={<button type="button" className="ev-cta" disabled={busy || title.trim().length < 2} onClick={() => void go()}>Ouvrir le fil</button>}>
      <form className="fm" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <p className="lvs-note">Les réponses s&apos;y rangent, le canal reste lisible.</p>
        <label>Nom du fil<input ref={focusOnMount} className="cx-in" value={title} maxLength={100} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setTitle(e.target.value)} /></label>
      </form>
    </Sheet>
  );
}

/** Renommer, fermer ou épingler un fil. */
export function ThreadMenu({ thread, forum, address, may, onClose, onChanged }: {
  thread: SalonThread; forum: boolean; address: string; may: { change: boolean; pin: boolean }; onClose: () => void; onChanged: (values: Partial<SalonThread>) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState<string | null>(null);
  const word = forum ? "sujet" : "fil";
  async function save(values: Partial<Pick<SalonThread, "title" | "closed" | "pinned">>, said: string) {
    const error = await changeThread(thread.id, values);
    if (error) return toast(error, "err");
    onChanged(values);
    toast(said);
    onClose();
  }
  if (title !== null) {
    return (
      <Sheet open onClose={onClose} title={`Renommer le ${word}`} footer={<button type="button" className="ev-cta" disabled={title.trim().length < 2 || title.trim() === thread.title} onClick={() => void save({ title: title.trim() }, "Nom changé")}>Enregistrer</button>}>
        <div className="fm"><label>Nom<input ref={focusOnMount} className="cx-in" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></label></div>
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title={thread.title}>
      <div className="dm-acts">
        <button type="button" onClick={() => void navigator.clipboard.writeText(`${window.location.origin}${address}`).then(() => { toast("Lien copié"); onClose(); }, () => toast("Le lien n'a pas pu être copié", "err"))}><FxIcon name="link" size={20} /> Copier le lien</button>
        {may.change ? <button type="button" onClick={() => setTitle(thread.title)}><FxIcon name="edit" size={20} /> Renommer</button> : null}
        {may.pin && forum ? <button type="button" onClick={() => void save({ pinned: !thread.pinned }, thread.pinned ? "Sujet désépinglé" : "Sujet épinglé en haut")}><FxIcon name="pin" size={20} /> {thread.pinned ? "Désépingler" : "Épingler en haut"}</button> : null}
        {may.change ? <button type="button" onClick={() => void save({ closed: !thread.closed }, thread.closed ? "Il est rouvert" : "Il est fermé")}><FxIcon name="lock" size={20} /> {thread.closed ? "Rouvrir" : `Fermer le ${word}`}</button> : null}
      </div>
      {thread.closed ? null : may.change ? <p className="lvs-note">Un {word} fermé reste lisible, personne n&apos;y écrit plus.</p> : null}
    </Sheet>
  );
}

/** Une ligne de fil : son nom, ses réponses, sa dernière activité. */
export function ThreadLine({ thread, onOpen }: { thread: SalonThread; onOpen: () => void }) {
  return (
    <li><button type="button" className="ms-line" onClick={onOpen}>
      <span className="gm-hash" aria-hidden="true"><FxIcon name={thread.closed ? "lock" : "fork"} size={20} /></span>
      <span><b>{thread.title}</b><small>{thread.replies === 0 ? "Aucune réponse" : `${thread.replies} réponse${thread.replies > 1 ? "s" : ""}`}, {listTime(thread.last_at)}</small></span>
    </button></li>
  );
}
