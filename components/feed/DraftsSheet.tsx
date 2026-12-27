"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { HouseArt } from "@/components/flamme/HouseArt";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { dropDraft, fetchDrafts, slotLabel, type SavedDraft } from "@/lib/post-drafts";

/** Les brouillons du compte et ce qui est programmé, l'heure en tête. */
export function DraftsSheet({ me, onClose, onPick }: { me: string; onClose: () => void; onPick: (draft: SavedDraft) => void }) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<SavedDraft[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchDrafts(me).then((res) => {
      if (!alive) return;
      setFailed(Boolean(res.error));
      setDrafts(res.drafts);
    });
    return () => {
      alive = false;
    };
  }, [me]);

  async function remove(id: string) {
    const error = await dropDraft(id);
    if (error) return toast("Le brouillon n'a pas pu être supprimé, réessaie", "err");
    setDrafts((prev) => (prev ?? []).filter((one) => one.id !== id));
  }

  return (
    <Sheet open stacked onClose={onClose} title="Brouillons">
      {failed ? <p className="lvs-note" role="alert">Les brouillons ne se sont pas chargés. Referme et réessaie.</p> : null}
      {drafts === null ? <p className="lvs-note" role="status">Chargement…</p> : null}
      {drafts?.length === 0 && !failed ? (
        <div className="dn-empty"><HouseArt file="livres" /><b>Aucun brouillon</b><p>« Garder » range ici ce que tu écris, pour le finir plus tard.</p></div>
      ) : null}
      <ul className="drf">
        {drafts?.map((one) => {
          const post = one.payload.post ?? {};
          const text = String(post.title || post.text || one.payload.poll?.question || (post.code ? "Un bloc de code" : "Sans texte"));
          return (
            <li key={one.id}>
              <button type="button" onClick={() => onPick(one)}>
                <b>{text}</b>
                <small data-late={one.state === "refuse" || undefined}>
                  {one.state === "programme" && one.publish_at ? <><FxIcon name="timer" size={14} /> Part {slotLabel(one.publish_at)}</>
                    : one.state === "refuse" ? one.problem
                      : one.state === "envoi" ? "Envoi en cours"
                        : `Gardé ${slotLabel(one.updated_at)}`}
                </small>
              </button>
              <button type="button" className="ib" aria-label={`Supprimer le brouillon : ${text.slice(0, 40)}`} onClick={() => void remove(one.id)}>
                <FxIcon name="trash" size={19} />
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
