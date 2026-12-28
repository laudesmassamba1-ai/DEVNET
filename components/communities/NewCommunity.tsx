"use client";

import { useState } from "react";
import { GroupFace } from "@/components/messages/GroupFace";
import { Choices } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { createCommunity, TOPICS, VISIBILITY_HELP, VISIBILITY_LABEL } from "@/lib/communities";
import type { CommunityVisibility } from "@/lib/types";

export const ACCESS_ROWS = (["public", "restricted", "private"] as CommunityVisibility[]).map((id) => ({ id, label: VISIBILITY_LABEL[id], say: VISIBILITY_HELP[id] }));
const MODELS = [
  { id: "simple", label: "Vide", say: "Tu ajoutes les règles et les étiquettes toi-même." },
  { id: "entraide", label: "Entraide", say: "Étiquettes Question, Bug et Ressource, et trois règles prêtes." },
  { id: "projets", label: "Projets", say: "Pour montrer son travail, demander un avis ou chercher quelqu'un." },
];

/** Créer une communauté : son nom, son sujet, qui entre, et de quoi partir. */
export function NewCommunity({ onClose, onCreated }: { onClose: () => void; onCreated: (slug: string) => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ name: "", about: "", topic: "", access: "public" as CommunityVisibility, model: "simple", photo: "" });
  const [busy, setBusy] = useState(false);
  const set = (next: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...next }));
  const ready = values.name.trim().length >= 3;
  async function go() {
    if (busy || !ready) return;
    setBusy(true);
    const { slug, error } = await createCommunity({ ...values, name: values.name.trim(), about: values.about.trim() });
    setBusy(false);
    if (!slug) return toast(error ?? "La communauté n'a pas été créée, réessaie", "err");
    onCreated(slug);
  }
  return (
    <Sheet open onClose={onClose} title="Nouvelle communauté" footer={<button type="button" className="ev-cta" disabled={busy || !ready} onClick={() => void go()}>{busy ? "Création…" : "Créer la communauté"}</button>}>
      <div className="fm">
        <GroupFace id={values.name || "communaute"} title={values.name || "Communauté"} photo={values.photo} px={84} onPhoto={(photo) => set({ photo })} />
        <label>Nom<input className="cx-in" value={values.name} maxLength={60} placeholder="Rust et systèmes" onChange={(e) => set({ name: e.target.value })} /></label>
        <label>De quoi on y parle<input className="cx-in" value={values.about} maxLength={300} placeholder="Facultatif" onChange={(e) => set({ about: e.target.value })} /></label>
        <fieldset className="cx"><legend>Sujet</legend><TopicField value={values.topic} onChange={(topic) => set({ topic })} /></fieldset>
        <fieldset className="cx"><legend>Qui y accède</legend><Choices name="acces" value={values.access} rows={ACCESS_ROWS} onPick={(id) => set({ access: id as CommunityVisibility })} /></fieldset>
        <fieldset className="cx"><legend>Partir de</legend><Choices name="modele" value={values.model} rows={MODELS} onPick={(model) => set({ model })} /></fieldset>
      </div>
    </Sheet>
  );
}

/** Le sujet : un seul, ou aucun. */
export function TopicField({ value, onChange }: { value: string; onChange: (topic: string) => void }) {
  return <div className="pck">{TOPICS.map((one) => <button key={one} type="button" aria-pressed={value === one} onClick={() => onChange(value === one ? "" : one)}>{one}</button>)}</div>;
}
