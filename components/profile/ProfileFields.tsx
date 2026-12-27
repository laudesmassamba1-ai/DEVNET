"use client";

import { useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { useToast } from "@/components/Toast";
import { uploadMedia } from "@/lib/media";
import { OPEN_TO } from "@/lib/profile-extras";
import { updateProfile } from "@/lib/api/profile";

/** L'image du haut du profil. */
export function BannerField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Choisis une image", "err");
    setBusy(true);
    const res = await uploadMedia(file);
    setBusy(false);
    if (!res.ok) return toast(res.error, "err");
    onChange(res.media.url);
  }
  return (
    <div className="pff">
      <div className="pff-band" style={value ? { backgroundImage: `url("${value}")` } : undefined} />
      <div className="sec-b">
        <button type="button" className="ev-b" disabled={busy} onClick={() => input.current?.click()}>
          <FxIcon name="image" size={18} /> {busy ? "Envoi…" : value ? "Changer la bannière" : "Ajouter une bannière"}
        </button>
        {value ? <button type="button" className="ev-b" data-kind="out" onClick={() => onChange("")}>Retirer</button> : null}
      </div>
      <input ref={input} type="file" accept="image/*" hidden aria-label="Image de bannière" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

/** Ce que le membre cherche, montré sur son profil. */
export function OpenToField({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  return (
    <fieldset className="cx">
      <legend>Je cherche</legend>
      <div className="pck">
        {OPEN_TO.map((one) => {
          const on = value.includes(one.id);
          return (
            <button key={one.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((id) => id !== one.id) : [...value, one.id])}>{one.label}</button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Ouvrir ou fermer son compte. */
export function PrivacySwitch({ me, value, onSaved }: { me: string; value: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function flip() {
    setBusy(true);
    const { error } = await updateProfile(me, { is_private: !value });
    setBusy(false);
    if (error) return toast("Ce réglage n'a pas été gardé, réessaie", "err");
    toast(value ? "Ton compte est public. Les demandes en attente sont acceptées." : "Ton compte est privé");
    onSaved();
  }
  return (
    <div className="dsec-sub">
      <h3>Compte privé</h3>
      <p className="dsec-l">
        {value ? "Seuls tes abonnés voient tes publications. Tu acceptes chaque nouvelle personne." : "Tout le monde sur DevNet voit tes publications publiques et peut te suivre."}
      </p>
      <button type="button" role="switch" aria-checked={value} className="btn soft dsec-wide" disabled={busy} onClick={() => void flip()}>
        {value ? "Rendre mon compte public" : "Rendre mon compte privé"}
      </button>
    </div>
  );
}
