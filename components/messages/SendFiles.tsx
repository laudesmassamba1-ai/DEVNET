"use client";

import { useEffect, useMemo, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { extensionOf, fileSize } from "@/lib/files";

/** Voir ce qui va partir, retirer, ajouter un mot : rien ne s'envoie par erreur. */
export function SendFiles({ files, onChange, onSend, to }: { files: File[]; onChange: (files: File[]) => void; onSend: (caption: string) => void; to: string }) {
  const [caption, setCaption] = useState("");
  const views = useMemo(() => files.map((file) => ({ file, url: /^(image|video)\//.test(file.type) ? URL.createObjectURL(file) : "" })), [files]);
  useEffect(() => () => { for (const one of views) if (one.url) URL.revokeObjectURL(one.url); }, [views]);
  const close = () => { onChange([]); setCaption(""); };
  const send = () => { onSend(caption.trim()); setCaption(""); };
  return (
    <Sheet open={files.length > 0} onClose={close} title={files.length > 1 ? `${files.length} fichiers` : "Envoyer"}
      footer={<button type="button" className="ev-cta" onClick={send}>Envoyer à {to}</button>}>
      <div className="fm">
        <ul className="ms-thumbs" data-one={files.length === 1}>
          {views.map(({ file, url }, i) => (
            <li key={`${file.name}-${file.lastModified}-${i}`}>
              {url && file.type.startsWith("video/") ? <video src={url} muted playsInline controls={files.length === 1} />
                /* eslint-disable-next-line @next/next/no-img-element */
                : url ? <img src={url} alt={file.name} />
                  : <span><b>{extensionOf(file.name) || "fichier"}</b><small>{file.name}</small><small>{fileSize(file.size)}</small></span>}
              {files.length > 1 ? <button type="button" aria-label={`Retirer ${file.name}`} onClick={() => onChange(files.filter((_, k) => k !== i))}><FxIcon name="x" size={16} /></button> : null}
            </li>
          ))}
        </ul>
        <label>Ajouter un mot
          <input className="cx-in" value={caption} maxLength={1000} placeholder="Facultatif" onChange={(e) => setCaption(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); send(); } }} />
        </label>
      </div>
    </Sheet>
  );
}
