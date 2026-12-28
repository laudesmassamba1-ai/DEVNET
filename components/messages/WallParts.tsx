"use client";

import { useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { searchMessages, type SearchAsk } from "@/lib/message-search";
import { focusOnMount } from "@/lib/focus-on-mount";

/** La recherche dans une conversation ou un salon : les mots, et le résultat montré. */
export type Look = { words: string; hits: { id: string; channel?: string | null; thread?: string | null }[] | null; at: number };

/** La barre de recherche à la place de l'en-tête ; chaque résultat se montre sur le mur. */
export function LookBar({ look, onLook, ask, label, onShow }: {
  look: Look;
  onLook: (next: Look | null | ((prev: Look | null) => Look | null)) => void;
  ask: Omit<SearchAsk, "words">;
  label: string;
  onShow: (hit: NonNullable<Look["hits"]>[number]) => void;
}) {
  const words = look.words.trim();
  const latest = useRef({ onLook, onShow });
  useEffect(() => { latest.current = { onLook, onShow }; });
  const { where, place } = ask;
  useEffect(() => {
    if (words.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => void searchMessages({ words, where, place }).then(({ hits }) => {
      if (!alive) return;
      latest.current.onLook((prev) => (prev && prev.words.trim() === words ? { ...prev, hits, at: 0 } : prev));
      if (hits[0]) latest.current.onShow(hits[0]);
    }), 260);
    return () => { alive = false; clearTimeout(timer); };
  }, [words, where, place]);
  const step = (by: number) => {
    if (!look.hits?.length) return;
    const at = (look.at + by + look.hits.length) % look.hits.length;
    onLook({ ...look, at });
    onShow(look.hits[at]);
  };
  return (
    <div className="th ms-bar">
      <button type="button" className="ib" aria-label="Fermer la recherche" onClick={() => onLook(null)}><FxIcon name="back" size={22} /></button>
      <input ref={focusOnMount} className="ms-look" value={look.words} placeholder={label} aria-label={label} onChange={(e) => onLook({ words: e.target.value, hits: null, at: 0 })}
        onKeyDown={(e) => { if (e.key === "Enter") step(e.shiftKey ? -1 : 1); if (e.key === "Escape") onLook(null); }} />
      <small aria-live="polite">{words.length < 2 ? "" : look.hits === null ? "…" : look.hits.length === 0 ? "Rien" : `${look.at + 1} sur ${look.hits.length}`}</small>
      <button type="button" className="ib" aria-label="Résultat plus ancien" disabled={!look.hits?.length} onClick={() => step(1)}><FxIcon name="up" size={20} /></button>
      <button type="button" className="ib" aria-label="Résultat plus récent" disabled={!look.hits?.length} onClick={() => step(-1)}><FxIcon name="down" size={20} /></button>
    </div>
  );
}

/** Un fichier qui part : lequel, et où il en est. */
export function SendingLine({ sending }: { sending: { at: number; of: number; part: number } }) {
  return (
    <div className="dm-ctx ms-up" role="status" style={{ "--part": sending.part } as React.CSSProperties}>
      <FxIcon name="up" size={18} /><span><b>{sending.of > 1 ? `Envoi du fichier ${sending.at} sur ${sending.of}` : "Envoi du fichier"}</b></span><i aria-hidden="true" />
    </div>
  );
}

/** Au-dessus du champ : ce qu'on corrige, ou à qui l'on répond. */
export function WritingLine({ editing, title, extract, onCancel }: { editing: boolean; title: string; extract: string; onCancel: () => void }) {
  return (
    <div className="dm-ctx">
      <FxIcon name={editing ? "edit" : "reply"} size={18} />
      <span><b>{title}</b>{extract}</span>
      <button type="button" className="ib" aria-label={editing ? "Annuler la modification" : "Annuler la réponse"} onClick={onCancel}><FxIcon name="x" size={18} /></button>
    </div>
  );
}

/** Redescendre, avec ce qui est arrivé pendant qu'on lisait plus haut. */
export function DownButton({ below, onDown }: { below: number; onDown: () => void }) {
  return (
    <button type="button" className="dm-down" aria-label={below > 0 ? `Aller aux ${below} nouveaux messages` : "Aller aux derniers messages"} onClick={onDown}>
      <FxIcon name="down" size={20} />{below > 0 ? <span className="ms-below"><Swap>{below}</Swap></span> : null}
    </button>
  );
}

/** Déposer des fichiers sur le mur. */
export function useDrop(open: boolean, onFiles: (files: File[]) => void) {
  const [dropping, setDropping] = useState(false);
  return {
    "data-drop": dropping,
    onDragOver: (e: React.DragEvent) => { if (open && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setDropping(false); onFiles([...e.dataTransfer.files]); },
  };
}
