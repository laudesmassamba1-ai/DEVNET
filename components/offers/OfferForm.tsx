"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { plainError } from "@/lib/api/call";
import { OFFER_KINDS, offerProblem, REMOTE, saveOffer, type Offer, type OfferValues } from "@/lib/offers";
import { LANGAGES } from "@/lib/types";

/** Publier ou corriger une offre. */
export function OfferForm({ me, offer, onClose, onSaved }: { me: string; offer: Offer | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [values, setValues] = useState<OfferValues>({
    kind: offer?.kind ?? "stage", title: offer?.title ?? "", company: offer?.company ?? "", place: offer?.place ?? "", remote: offer?.remote ?? "sur_place",
    stack: offer?.stack ?? [], pay: offer?.pay ?? "", description: offer?.description ?? "", apply_url: offer?.apply_url ?? "", days: 60,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof OfferValues>(key: K, value: OfferValues[K]) => { setValues((prev) => ({ ...prev, [key]: value })); setError(""); };
  async function save() {
    const problem = offerProblem(values);
    if (problem) return setError(problem);
    setBusy(true);
    const res = await saveOffer(me, offer?.id ?? null, values);
    setBusy(false);
    if (res.error || !res.id) return setError(plainError(res.error, "L’offre n’a pas été gardée, réessaie."));
    onSaved(res.id);
  }
  return (
    <Sheet open onClose={onClose} title={offer ? "Modifier l’offre" : "Publier une offre"} footer={<>{error ? <p role="alert" className="ev-err">{error}</p> : null}<button type="button" className="ev-cta" disabled={busy} onClick={() => void save()}>{offer ? "Enregistrer" : "Publier l’offre"}</button></>}>
      <div className="fm">
        <div className="pck" role="group" aria-label="Type d’offre">{OFFER_KINDS.map((one) => <button key={one.id} type="button" aria-pressed={values.kind === one.id} onClick={() => set("kind", one.id)}>{one.label}</button>)}</div>
        <label>Titre<input className="cx-in" value={values.title} maxLength={90} placeholder="Développeur React" onChange={(e) => set("title", e.target.value)} /></label>
        <label>Entreprise ou structure<input className="cx-in" value={values.company} maxLength={80} onChange={(e) => set("company", e.target.value)} /></label>
        <div className="pck" role="group" aria-label="Où travailler">{Object.entries(REMOTE).map(([id, label]) => <button key={id} type="button" aria-pressed={values.remote === id} onClick={() => set("remote", id as Offer["remote"])}>{label}</button>)}</div>
        <label>{values.remote === "distance" ? "Lieu (facultatif)" : "Lieu"}<input className="cx-in" value={values.place} maxLength={80} placeholder="Ville, pays" onChange={(e) => set("place", e.target.value)} /></label>
        <label>Rémunération (facultatif)<input className="cx-in" value={values.pay} maxLength={80} onChange={(e) => set("pay", e.target.value)} /></label>
        <fieldset className="cx"><legend>Technologies</legend>
          <div className="pck">{LANGAGES.map((lang) => <button key={lang} type="button" aria-pressed={values.stack.includes(lang)} onClick={() => set("stack", values.stack.includes(lang) ? values.stack.filter((one) => one !== lang) : [...values.stack, lang])}>{lang}</button>)}</div>
        </fieldset>
        <label>Description<textarea className="cx-in" rows={7} maxLength={4000} value={values.description} placeholder="Les missions, l’équipe, la durée, ce que tu attends" onChange={(e) => set("description", e.target.value)} /></label>
        <label>Lien pour postuler ailleurs (facultatif)<input className="cx-in" type="url" value={values.apply_url ?? ""} placeholder="https://" onChange={(e) => set("apply_url", e.target.value.trim())} /></label>
        {offer ? null : <label>Ouverte pendant<select className="cx-in" value={values.days} onChange={(e) => set("days", Number(e.target.value))}>{[15, 30, 60, 90, 180].map((n) => <option key={n} value={n}>{n} jours</option>)}</select></label>}
      </div>
    </Sheet>
  );
}
