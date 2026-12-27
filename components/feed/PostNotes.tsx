"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { api } from "@/lib/api/client";
import { slotLabel } from "@/lib/post-drafts";
import type { PostWithAuthor } from "@/lib/types";

type Version = { id: string; title: string; text: string; code: string; replaced_at: string };

/** Ce qu'il faut savoir d'une publication : à qui elle parle, et si elle a changé. */
export function PostNotes({ post }: { post: PostWithAuthor }) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [failed, setFailed] = useState(false);
  const limited = post.visibility && post.visibility !== "public";
  if (!limited && !post.edited_at) return null;

  async function show() {
    setOpen(true);
    if (versions) return;
    const { data, error } = await api
      .from("post_versions")
      .select("id, title, text, code, replaced_at")
      .eq("post_id", post.id)
      .order("replaced_at", { ascending: false })
      .limit(20);
    setFailed(Boolean(error));
    if (!error) setVersions((data as Version[] | null) ?? []);
  }

  return (
    <div className="pnt">
      {limited ? (
        <span>
          <FxIcon name={post.visibility === "prive" ? "lock" : "users"} size={14} />
          {post.visibility === "prive" ? "Toi seul" : "Abonnés seulement"}
        </span>
      ) : null}
      {post.edited_at ? <button type="button" onClick={() => void show()}>Modifié</button> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Versions précédentes">
        {failed ? <p className="lvs-note">Les versions ne se sont pas chargées. Referme et réessaie.</p> : null}
        {!versions && !failed ? <p className="lvs-note" role="status">Chargement…</p> : null}
        <ol className="pnt-v">
          {versions?.map((one) => (
            <li key={one.id}>
              <small>Remplacée {slotLabel(one.replaced_at)}</small>
              {one.title ? <b>{one.title}</b> : null}
              <p>{one.text}</p>
              {one.code ? <pre>{one.code}</pre> : null}
            </li>
          ))}
        </ol>
      </Sheet>
    </div>
  );
}

/** L'avertissement de l'auteur : le contenu attend un clic. */
export function WarningGate({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <div className="wgt">
      <FxIcon name="eye" size={22} />
      <span><b>{text}</b><small>Avertissement ajouté par la personne qui publie</small></span>
      <button type="button" className="ev-b" onClick={onOpen}>Afficher</button>
    </div>
  );
}
