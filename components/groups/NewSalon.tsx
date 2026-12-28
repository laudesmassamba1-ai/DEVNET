"use client";

import { useState } from "react";
import { AccessField } from "@/components/groups/salon/Keeping";
import { GroupFace } from "@/components/messages/GroupFace";
import { Choices } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import type { Access } from "@/lib/groups/admin";
import { createSalon, GROUP_CATEGORIES, MODELS, type Model } from "@/lib/groups/salon";

/** Créer un salon : son nom, son modèle, qui entre. */
export function NewSalon({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ name: "", about: "", category: GROUP_CATEGORIES[0], access: "public" as Access, model: "simple" as Model, photo: "" });
  const [busy, setBusy] = useState(false);
  const set = (next: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...next }));
  async function go() {
    if (busy || values.name.trim().length < 2) return;
    setBusy(true);
    const { id, error } = await createSalon({ ...values, name: values.name.trim(), about: values.about.trim() });
    setBusy(false);
    if (!id) return toast(error ?? "Le salon n'a pas été créé, réessaie", "err");
    onCreated(id);
  }
  return (
    <Sheet open onClose={onClose} title="Nouveau salon" footer={<button type="button" className="ev-cta" disabled={busy || values.name.trim().length < 2} onClick={() => void go()}>{busy ? "Création…" : "Créer le salon"}</button>}>
      <div className="fm">
        <GroupFace id={values.name || "salon"} title={values.name || "Salon"} photo={values.photo} px={84} onPhoto={(photo) => set({ photo })} />
        <label>Nom<input className="cx-in" value={values.name} maxLength={60} placeholder="Algo L2" onChange={(e) => set({ name: e.target.value })} /></label>
        <label>À quoi il sert<input className="cx-in" value={values.about} maxLength={200} placeholder="Facultatif" onChange={(e) => set({ about: e.target.value })} /></label>
        <fieldset className="cx"><legend>Partir de</legend><Choices name="modele" value={values.model} rows={MODELS} onPick={(id) => set({ model: id as Model })} /></fieldset>
        <AccessField value={values.access} onChange={(access) => set({ access })} />
        <fieldset className="cx"><legend>Domaine</legend><div className="pck">{GROUP_CATEGORIES.map((one) => <button key={one} type="button" aria-pressed={values.category === one} onClick={() => set({ category: one })}>{one}</button>)}</div></fieldset>
      </div>
    </Sheet>
  );
}
