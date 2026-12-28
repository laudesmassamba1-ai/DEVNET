"use client";

import { useState } from "react";
import { Back, BAN_DAYS } from "@/components/communities/People";
import { Go } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { plainError } from "@/lib/api/call";
import { pinPost, type CommunityParts, type CommunityPost } from "@/lib/communities";
import { banMember, moderate } from "@/lib/communities-team";
import type { CommunityRule } from "@/lib/types";

/** Pourquoi on retire : une règle, ou quelques mots. */
export function RemoveForm({ rules, label, busy, onRemove }: { rules: CommunityRule[]; label: string; busy: boolean; onRemove: (reason: string) => void }) {
  const [rule, setRule] = useState("");
  const [note, setNote] = useState("");
  const reason = [rule, note.trim()].filter(Boolean).join(". ");
  return (
    <div className="fm">
      {rules.length > 0 ? <fieldset className="cx"><legend>Règle non respectée</legend><div className="pck cm-why">{rules.map((one) => <button key={one.id} type="button" aria-pressed={rule === one.title} onClick={() => setRule(rule === one.title ? "" : one.title)}>{one.title}</button>)}</div></fieldset> : null}
      <label>Un mot pour l&apos;auteur<input className="cx-in" value={note} maxLength={200} placeholder="Facultatif" onChange={(e) => setNote(e.target.value)} /></label>
      <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => onRemove(reason)}>{label}</button>
    </div>
  );
}

/** Ce que l'équipe fait d'une publication. */
export function TeamTools({ post, parts, me, onClose, onDone }: { post: CommunityPost; parts: CommunityParts; me: string; onClose: () => void; onDone: (next: Partial<CommunityPost>) => void }) {
  const toast = useToast();
  const [view, setView] = useState<"" | "retirer" | "etiquette" | "exclure">("");
  const [days, setDays] = useState<number | null>(7);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const community = post.community_id!;
  const flairs = parts.flairs.filter((one) => one.kind === "post");
  const name = post.author?.prenom ?? "l'auteur";
  const inTeam = parts.team.some((one) => one.user_id === post.author_id);
  async function run(work: Promise<string | null>, said: string, next: Partial<CommunityPost>) {
    setBusy(true);
    const error = await work;
    setBusy(false);
    if (error) return toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    toast(said);
    onDone(next);
    onClose();
  }
  return (
    <Sheet open onClose={onClose} title={view === "retirer" ? "Retirer la publication" : view === "etiquette" ? "Changer l'étiquette" : view === "exclure" ? `Exclure ${name}` : "Modération"}>
      {view === "" ? (
        <div className="ms-gos">
          {post.state ? <Go icon="check" label={post.state === "attente" ? "Accepter la publication" : "Remettre la publication"} onClick={() => void run(moderate("post", post.id, "remettre"), "Elle est dans le fil", { state: "", state_note: "" })} /> : null}
          {post.state ? null : <Go icon="pin" label={post.is_pinned ? "Retirer l'épingle" : "Épingler en haut du fil"} onClick={() => void run(pinPost(community, post.id, me, !post.is_pinned), post.is_pinned ? "Épingle retirée" : "Épinglée en haut du fil", { is_pinned: !post.is_pinned })} />}
          <Go icon="lock" label={post.locked ? "Rouvrir les commentaires" : "Fermer les commentaires"} onClick={() => void run(moderate("post", post.id, post.locked ? "rouvrir" : "fermer"), post.locked ? "Commentaires rouverts" : "Commentaires fermés", { locked: !post.locked })} />
          {flairs.length > 0 ? <Go icon="hash" label="Changer l'étiquette" say={post.flair?.name ?? "Aucune"} onClick={() => setView("etiquette")} /> : null}
          {post.state === "retire" ? null : <Go danger icon="trash" label="Retirer du fil" say="Son auteur est prévenu" onClick={() => setView("retirer")} />}
          {post.author_id && post.author_id !== me && !inTeam ? <Go danger icon="shield" label={`Exclure ${name}`} onClick={() => setView("exclure")} /> : null}
        </div>
      ) : (
        <div className="ms-view" key={view}>
          <Back label="Modération" onClick={() => setView("")} />
          {view === "retirer" ? <RemoveForm rules={parts.rules} label="Retirer du fil" busy={busy} onRemove={(why) => void run(moderate("post", post.id, "retirer", why), "Retirée du fil", { state: "retire", state_note: why, is_pinned: false })} /> : null}
          {view === "etiquette" ? <div className="cm-flairs">{[null, ...flairs].map((one) => <button key={one?.id ?? "aucune"} type="button" disabled={busy} data-tone={one?.tone || undefined} aria-label={`Étiquette : ${one?.name ?? "Aucune"}`} aria-pressed={(post.flair_id ?? null) === (one?.id ?? null)} onClick={() => void run(moderate("post", post.id, "etiqueter", one?.id ?? ""), "Étiquette changée", { flair_id: one?.id ?? null, flair: one ? { id: one.id, name: one.name, tone: one.tone } : null })}>{one?.name ?? "Aucune"}</button>)}</div> : null}
          {view === "exclure" ? (
            <div className="fm">
              <label>Raison, que {name} verra<input className="cx-in" value={reason} maxLength={300} placeholder="Facultatif" onChange={(e) => setReason(e.target.value)} /></label>
              <fieldset className="cx"><legend>Pendant</legend><div className="pck">{BAN_DAYS.map(([value, label]) => <button key={label} type="button" aria-pressed={days === value} onClick={() => setDays(value)}>{label}</button>)}</div></fieldset>
              <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(banMember(community, post.author_id!, reason.trim(), days), `${name} n'a plus accès à la communauté`, {})}>Exclure {name}</button>
            </div>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}
