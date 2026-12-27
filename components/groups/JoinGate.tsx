"use client";

import { useEffect, useState } from "react";
import { HouseArt } from "@/components/flamme/HouseArt";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { plainError } from "@/lib/api/call";
import { dropRequest, hasRequested, requestGroup } from "@/lib/groups/admin";
import { invalidateCache } from "@/lib/queryCache";
import type { Group } from "@/lib/types";

/** Devant un salon où l'on n'est pas entré : ses règles, puis la porte. */
export function JoinGate({ me, group, onJoined }: { me: string; group: Group; onJoined: () => void }) {
  const toast = useToast();
  const asks = group.visibility === "demande";
  const [asked, setAsked] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!asks) return;
    let alive = true;
    void hasRequested(group.id, me).then((value) => {
      if (alive) setAsked(value);
    });
    return () => {
      alive = false;
    };
  }, [asks, group.id, me]);

  async function go() {
    setBusy(true);
    if (asks) {
      const { error } = await requestGroup(group.id, note.trim());
      setBusy(false);
      if (error) return toast(plainError(error, "Demande non envoyée, réessaie"), "err");
      return setAsked(true);
    }
    const { error } = await api.from("group_members").insert({ group_id: group.id, user_id: me, role: "member" });
    setBusy(false);
    if (error && !/duplicate|unique/i.test(error.message)) return toast(/policy|42501/i.test(error.message) ? "Tu ne peux pas entrer dans ce salon" : "Ça n'a pas marché, réessaie", "err");
    invalidateCache("groupsList");
    invalidateCache("groupMemberships");
    onJoined();
  }
  return (
    <div className="jg">
      <HouseArt file={asked ? "dort" : "coucou"} />
      <h2 className="disp">{asked ? "Ta demande est envoyée" : group.name}</h2>
      <p>{asked ? "L’équipe du salon te répond dans tes notifications." : group.description}</p>
      {!asked && group.rules ? <section><h3>Règles du salon</h3><p>{group.rules}</p></section> : null}
      {asked ? <button type="button" className="btn soft" onClick={() => void dropRequest(group.id, me).then((error) => (error ? toast("Ça n'a pas marché, réessaie", "err") : setAsked(false)))}>Annuler ma demande</button> : (
        <>
          {asks ? <input className="cx-in" aria-label="Un mot pour l’équipe (facultatif)" placeholder="Un mot pour l’équipe (facultatif)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /> : null}
          <button type="button" className="btn pri" disabled={busy} onClick={() => void go()}>{asks ? "Demander à entrer" : "Rejoindre le salon"}</button>
        </>
      )}
    </div>
  );
}
