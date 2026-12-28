"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { GroupFace } from "@/components/messages/GroupFace";
import { PeoplePicker } from "@/components/messages/PeoplePicker";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { createGroup, MAX_PEOPLE } from "@/lib/private-groups";
import type { UserLite } from "@/lib/types";

const codeIn = (text: string): string | null => /(?:\/rejoindre\/|^)([A-Za-z0-9_-]{16,64})\/?$/.exec(text.trim())?.[1] ?? null;

/** Commencer une conversation : écrire à quelqu'un, créer un groupe, entrer avec un lien. */
export function NewTalk({ me, open, start = [], onClose, onPerson, onGroup }: {
  me: string; open: boolean;
  /** Les personnes déjà choisies : « Créer un groupe avec Awa ». */
  start?: UserLite[];
  onClose: () => void; onPerson: (person: UserLite) => void; onGroup: (id: string) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<"qui" | "groupe" | "nom" | "lien">(start.length > 0 ? "groupe" : "qui");
  const [people, setPeople] = useState<UserLite[]>(start);
  const [title, setTitle] = useState("");
  const [photo, setPhoto] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);

  function close() {
    onClose();
    setStep("qui");
    setPeople([]);
    setTitle("");
    setPhoto("");
    setLink("");
  }
  async function create() {
    if (busy || !title.trim()) return;
    setBusy(true);
    const { data, error } = await createGroup(title.trim(), people.map((one) => one.id), photo);
    setBusy(false);
    if (error || !data) return toast(error ?? "Le groupe n'a pas pu être créé", "err");
    const waiting = people.filter((one) => data.invited.includes(one.id)).map((one) => one.prenom);
    toast(waiting.length > 0 ? `Groupe créé. ${waiting.join(", ")} ${waiting.length > 1 ? "ont reçu" : "a reçu"} une invitation.` : "Groupe créé");
    close();
    onGroup(data.id);
  }
  const code = codeIn(link);

  if (step === "lien") {
    return (
      <Sheet open={open} onClose={close} title="Rejoindre un groupe"
        footer={<button type="button" className="ev-cta" disabled={!code} onClick={() => { close(); router.push(`/messages/rejoindre/${code}`); }}>Continuer</button>}>
        <div className="fm">
          <label>Lien d&apos;invitation
            <input className="cx-in" value={link} placeholder="Colle le lien reçu" inputMode="url" autoComplete="off" onChange={(e) => setLink(e.target.value)} />
          </label>
          {link.trim() && !code ? <p className="lvs-note" role="status">Ce n&apos;est pas un lien de groupe.</p> : null}
        </div>
      </Sheet>
    );
  }
  if (step === "nom") {
    return (
      <Sheet open={open} onClose={close} title="Nouveau groupe" footer={<button type="button" className="ev-cta" disabled={busy || !title.trim()} onClick={() => void create()}>{busy ? "Création…" : "Créer le groupe"}</button>}>
        <div className="fm ms-newg">
          <GroupFace id={title || "groupe"} title={title || "?"} photo={photo} onPhoto={setPhoto} />
          <label>Nom du groupe
            <input className="cx-in" value={title} maxLength={60} placeholder="Équipe du projet" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void create(); }} />
          </label>
          <p className="lvs-note">Avec {people.map((one) => one.prenom).join(", ")}.</p>
          <button type="button" className="ev-b" onClick={() => setStep("groupe")}><FxIcon name="back" size={18} />Changer les personnes</button>
        </div>
      </Sheet>
    );
  }
  if (step === "groupe") {
    return (
      <Sheet open={open} onClose={close} title="Qui est dans le groupe ?" footer={<button type="button" className="ev-cta" disabled={people.length === 0} onClick={() => setStep("nom")}>{people.length === 0 ? "Choisis au moins une personne" : `Continuer avec ${people.length} personne${people.length > 1 ? "s" : ""}`}</button>}>
        <PeoplePicker me={me} picked={people} onPicked={setPeople} max={MAX_PEOPLE - 1} />
      </Sheet>
    );
  }
  return (
    <Sheet open={open} onClose={close} title="Nouvelle conversation">
      <div className="ms-start">
        <button type="button" onClick={() => setStep("groupe")}><span><FxIcon name="users" size={20} /></span><b>Nouveau groupe</b></button>
        <button type="button" onClick={() => setStep("lien")}><span><FxIcon name="link" size={20} /></span><b>Rejoindre avec un lien</b></button>
      </div>
      <PeoplePicker me={me} onOne={(person) => { close(); onPerson(person); }} />
    </Sheet>
  );
}
