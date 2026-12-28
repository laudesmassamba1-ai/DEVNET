"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { CodePart } from "@/components/messages/MessageText";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { extensionOf, fileMime, fileSize } from "@/lib/files";

const READABLE = 200 * 1024;

/** Un document : son nom, son poids, l'enregistrer ; un texte se lit sur place. */
export function FileCard({ url, name, size }: { url: string; name: string; size: number }) {
  const toast = useToast();
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = name || "Fichier";
  const readable = fileMime(label) === "text/plain" && size <= READABLE;

  async function read() {
    if (busy) return;
    setBusy(true);
    const body = await fetch(url).then((res) => (res.ok ? res.text() : null)).catch(() => null);
    setBusy(false);
    if (body === null) return toast("Ce fichier n'a pas pu être ouvert", "err");
    setText(body);
  }
  return (
    <span className="ms-file">
      <span className="ms-file__ext" aria-hidden="true">{extensionOf(label).slice(0, 4) || <FxIcon name="file" size={20} />}</span>
      <span className="ms-file__say"><b>{label}</b><small>{size > 0 ? fileSize(size) : "Fichier"}</small></span>
      {readable ? <button type="button" className="ms-file__do" aria-label={`Lire ${label}`} title="Lire" disabled={busy} onClick={(e) => { e.stopPropagation(); void read(); }}><FxIcon name="eye" size={19} /></button> : null}
      <a className="ms-file__do" href={url} download={label} aria-label={`Enregistrer ${label}`} title="Enregistrer" onClick={(e) => e.stopPropagation()}><FxIcon name="download" size={19} /></a>
      <Sheet open={text !== null} onClose={() => setText(null)} title={label} size="wide" stacked><CodePart text={text ?? ""} lang={extensionOf(label)} /></Sheet>
    </span>
  );
}
