"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { fetchLists, saveList, setInList, type UserList } from "@/lib/lists";

/** Créer une liste, ou changer son nom et qui la voit. */
export function ListForm({ me, list, onClose, onSaved }: { me: string; list: UserList | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(list?.name ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [open, setOpen] = useState(list?.is_public ?? false);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const error = await saveList(me, list?.id ?? null, { name, description, is_public: open });
    setBusy(false);
    if (error) return toast("La liste n'a pas été gardée, réessaie", "err");
    onSaved();
    onClose();
  }
  return (
    <Sheet open onClose={onClose} title={list ? "Modifier la liste" : "Nouvelle liste"}
      footer={<button type="button" className="ev-cta" disabled={busy || !name.trim()} onClick={() => void save()}>{list ? "Enregistrer" : "Créer la liste"}</button>}>
      <div className="fm">
        <label>Nom<input className="cx-in" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <label>Description (facultatif)<input className="cx-in" value={description} maxLength={160} onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="skc-check"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /><span>Tout le monde peut voir cette liste</span></label>
      </div>
    </Sheet>
  );
}

/** Ranger un membre dans ses listes, depuis son profil. */
export function AddToList({ me, target, pseudo }: { me: string; target: string; pseudo: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [lists, setLists] = useState<UserList[] | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void fetchLists(me).then((res) => {
      if (alive) setLists(res.lists);
    });
    return () => {
      alive = false;
    };
  }, [open, me, round]);

  async function flip(list: UserList) {
    const inside = list.members.includes(target);
    setLists((prev) => prev?.map((one) => (one.id === list.id ? { ...one, members: inside ? one.members.filter((id) => id !== target) : [...one.members, target] } : one)) ?? prev);
    const error = await setInList(list.id, target, !inside);
    if (error) {
      toast("Ça n'a pas marché, réessaie", "err");
      setRound((n) => n + 1);
    }
  }
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}><FxIcon name="layers" size={16} /> Listes</button>
      <Sheet open={open && !creating} onClose={() => setOpen(false)} title={`Ranger @${pseudo}`}>
        {lists === null ? <p className="lvs-note" role="status">Chargement…</p> : null}
        {lists?.length === 0 ? <p className="lvs-note">Une liste te donne un fil à part, avec les personnes que tu y mets.</p> : null}
        <div className="fm">
          {lists?.map((one) => (
            <label key={one.id} className="skc-check"><input type="checkbox" checked={one.members.includes(target)} onChange={() => void flip(one)} /><span>{one.name}</span></label>
          ))}
          <button type="button" className="ev-b" onClick={() => setCreating(true)}><FxIcon name="plus" size={18} /> Nouvelle liste</button>
        </div>
      </Sheet>
      {creating ? <ListForm me={me} list={null} onClose={() => setCreating(false)} onSaved={() => setRound((n) => n + 1)} /> : null}
    </>
  );
}
