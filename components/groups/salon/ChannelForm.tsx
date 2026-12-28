"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { Choices, Switch } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { SLOW_CHOICES, waitText } from "@/lib/groups/roles";
import { addChannel, changeChannel, dropChannel, fetchChannelPeople, KINDS, nameOfChannel, saveChannelAccess, type ChannelDraft, type ChannelKind, type SalonChannel } from "@/lib/groups/salon";
import { focusOnMount } from "@/lib/focus-on-mount";

/** Créer un canal, ou régler un canal existant. */
export function ChannelForm({ salon, me, channel, category, onClose, onDone, onGone }: {
  salon: SalonApi; me: string; channel: SalonChannel | null; category: string | null; onClose: () => void; onDone: (channel: SalonChannel) => void; onGone: () => void;
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<ChannelDraft>({
    name: channel ? nameOfChannel(channel) : "", topic: channel?.topic ?? "", kind: channel?.kind ?? "texte", category_id: channel ? channel.category_id : category, slow_s: channel?.slow_s ?? 0,
  });
  const [closed, setClosed] = useState(channel?.is_private ?? false);
  const [roles, setRoles] = useState<string[]>(channel?.allowed_roles ?? []);
  const [people, setPeople] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const id = channel?.id;
  const [knownPeople, setKnownPeople] = useState<string[]>([]);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void fetchChannelPeople(id).then((next) => { if (alive) { setPeople(next); setKnownPeople(next); } });
    return () => { alive = false; };
  }, [id]);
  const set = (values: Partial<ChannelDraft>) => setDraft((prev) => ({ ...prev, ...values }));
  const flip = (list: string[], one: string) => (list.includes(one) ? list.filter((two) => two !== one) : [...list, one]);
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((one) => b.includes(one));
  // On passe d'un canal de texte aux annonces ; un forum ou un vocal garde sa forme.
  const kinds = channel ? (channel.kind === "texte" || channel.kind === "annonces" ? KINDS.filter((one) => one.id === "texte" || one.id === "annonces") : []) : KINDS;
  const spoken = draft.kind === "vocal";

  async function save() {
    if (busy || draft.name.trim().length < 1) return;
    setBusy(true);
    let done: SalonChannel | null = channel;
    if (channel) {
      const error = await changeChannel(channel.id, { ...draft, name: draft.name.trim(), topic: draft.topic.trim() });
      if (error) { setBusy(false); return toast(error, "err"); }
    } else {
      const made = await addChannel(salon.id, me, draft, salon.channels ?? []);
      if (!made.channel) { setBusy(false); return toast(made.error ?? "Le canal n'a pas été créé, réessaie", "err"); }
      done = made.channel;
    }
    const shift = closed !== (channel?.is_private ?? false) || (closed && (!same(roles, channel?.allowed_roles ?? []) || !same(people, knownPeople)));
    const refused = shift ? await saveChannelAccess(done!.id, closed, closed ? roles : [], closed ? people : []) : null;
    await salon.reloadChannels();
    setBusy(false);
    if (refused) return toast(refused, "err");
    toast(channel ? "Canal enregistré" : "Canal créé");
    onDone(done!);
  }
  async function drop() {
    if (!channel) return;
    setBusy(true);
    const error = await dropChannel(channel.id);
    setBusy(false);
    if (error) return toast(error, "err");
    await salon.reloadChannels();
    toast("Canal supprimé");
    onGone();
  }

  if (asking && channel) {
    return (
      <Sheet open onClose={onClose} title={`Supprimer ${nameOfChannel(channel)} ?`}>
        <div className="dm-acts">
          <p className="lvs-note">Tous ses messages, ses fils et ses fichiers partent avec lui. Ça ne se rattrape pas.</p>
          <button type="button" className="dm-del" disabled={busy} onClick={() => void drop()}><FxIcon name="trash" size={20} /> Supprimer le canal</button>
          <button type="button" onClick={() => setAsking(false)}><FxIcon name="x" size={20} /> Annuler</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title={channel ? nameOfChannel(channel) : "Nouveau canal"} footer={<button type="button" className="ev-cta" disabled={busy || !draft.name.trim()} onClick={() => void save()}>{busy ? "Un instant…" : channel ? "Enregistrer" : "Créer le canal"}</button>}>
      <div className="fm">
        {kinds.length > 0 ? <Choices name="forme" value={draft.kind} rows={kinds} onPick={(kind) => set({ kind: kind as ChannelKind })} /> : null}
        <label>Nom<input className="cx-in" ref={channel ? undefined : focusOnMount} value={draft.name} maxLength={32} placeholder={spoken ? "Salle d'étude" : "entraide"} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>{spoken ? "De quoi on y parle" : "Sujet"}<input className="cx-in" value={draft.topic} maxLength={160} placeholder="Facultatif" onChange={(e) => set({ topic: e.target.value })} /></label>
        {salon.categories.length > 0 ? (
          <fieldset className="cx"><legend>Catégorie</legend>
            <div className="pck">
              <button type="button" aria-pressed={!draft.category_id} onClick={() => set({ category_id: null })}>Aucune</button>
              {salon.categories.map((one) => <button key={one.id} type="button" aria-pressed={draft.category_id === one.id} onClick={() => set({ category_id: one.id })}>{one.name}</button>)}
            </div>
          </fieldset>
        ) : null}
        {spoken ? null : (
          <fieldset className="cx"><legend>Attente entre deux messages</legend>
            <div className="pck">{SLOW_CHOICES.map((one) => <button key={one} type="button" aria-pressed={draft.slow_s === one} onClick={() => set({ slow_s: one })}>{one ? waitText(one) : "Aucune"}</button>)}</div>
          </fieldset>
        )}
        <Switch label="Canal privé" say="Seules l'équipe et les personnes choisies le voient." on={closed} onChange={setClosed} />
        {closed ? (
          <>
            {salon.roles.length > 0 ? (
              <fieldset className="cx"><legend>Rôles qui y entrent</legend>
                <div className="pck">{salon.roles.map((one) => <button key={one.id} type="button" aria-pressed={roles.includes(one.id)} onClick={() => setRoles(flip(roles, one.id))}>{one.name}</button>)}</div>
              </fieldset>
            ) : null}
            <fieldset className="cx"><legend>Personnes qui y entrent</legend>
              <ul className="ms-people">
                {[...salon.people.values()].filter((one) => one.role === "member").map((one) => (
                  <li key={one.id}><button type="button" aria-pressed={people.includes(one.id)} onClick={() => setPeople(flip(people, one.id))}>
                    <Avatar name={one.prenom} handle={one.pseudo} color={one.color} src={one.photo} px={38} /><span><b>{one.name}</b><small>@{one.pseudo}</small></span><i className="ms-tick"><FxIcon name="check" size={15} /></i>
                  </button></li>
                ))}
              </ul>
            </fieldset>
          </>
        ) : null}
        {channel ? <button type="button" className="ev-b" data-kind="out" onClick={() => setAsking(true)}><FxIcon name="trash" size={18} /> Supprimer ce canal</button> : null}
      </div>
    </Sheet>
  );
}
