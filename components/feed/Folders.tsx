"use client";

import { useCallback, useEffect, useState } from "react";
import { SlideMark } from "@/components/flamme/SlideMark";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { addFolder, dropFolder, fetchFolders, fileBookmark, type BookmarkFolder } from "@/lib/signets";

export type Filing = ReturnType<typeof useFolders>;

/** Les dossiers de signets et le rangement de chaque publication. */
export function useFolders(me: string | undefined) {
  const [state, setState] = useState<{ folders: BookmarkFolder[]; of: Record<string, string> }>({ folders: [], of: {} });
  const [current, setCurrent] = useState("");
  const load = useCallback(async () => {
    if (me) setState(await fetchFolders(me));
  }, [me]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);
  return { ...state, current, setCurrent, load, keeps: (post: string) => !current || state.of[post] === current };
}

export function FolderBar({ me, filing }: { me: string; filing: Filing }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const chosen = filing.folders.find((one) => one.id === filing.current);
  async function add() {
    const error = await addFolder(me, name);
    if (error) return toast(error, "err");
    setName("");
    setOpen(false);
    await filing.load();
  }
  return (
    <>
      <div className="tags" role="tablist" aria-label="Dossiers" data-overflow-ok>
        <SlideMark on={filing.current || "tout"} />
        {[{ id: "", name: "Tout" }, ...filing.folders].map((one) => (
          <button key={one.id} type="button" role="tab" aria-selected={filing.current === one.id} className={`chip${filing.current === one.id ? " on" : ""}`} onClick={() => filing.setCurrent(one.id)}>{one.name}</button>
        ))}
        <button type="button" className="chip" onClick={() => setOpen(true)}><FxIcon name="plus" size={16} /> Dossier</button>
        {chosen ? <button type="button" className="chip" aria-label={`Supprimer le dossier ${chosen.name}`} onClick={() => void dropFolder(chosen.id).then((error) => {
          if (error) return toast("Dossier non supprimé, réessaie", "err");
          filing.setCurrent("");
          toast("Dossier supprimé, les signets sont gardés");
          return filing.load();
        })}><FxIcon name="trash" size={16} /></button> : null}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Nouveau dossier" footer={<button type="button" className="ev-cta" disabled={!name.trim()} onClick={() => void add()}>Créer</button>}>
        <div className="fm"><label>Nom<input className="cx-in" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) void add(); }} /></label></div>
      </Sheet>
    </>
  );
}

/** Le dossier d'une publication gardée. */
export function FolderPick({ me, post, filing }: { me: string; post: string; filing: Filing }) {
  const toast = useToast();
  if (filing.folders.length === 0) return null;
  return (
    <label className="fdp"><FxIcon name="layers" size={16} /><span className="sr-only">Dossier</span>
      <select value={filing.of[post] ?? ""} onChange={(e) => void fileBookmark(me, post, e.target.value || null).then((error) => (error ? toast("Non rangé, réessaie", "err") : filing.load()))}>
        <option value="">Sans dossier</option>
        {filing.folders.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
      </select>
    </label>
  );
}
