"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { participantsFromUsers } from "@/components/calls/CallButtons";
import { useCall } from "@/components/calls/CallContext";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { RemoteImage } from "@/components/RemoteImage";
import { AccessField, Bans, Figures, Invites, Journal, Requests } from "@/components/groups/salon/Keeping";
import { NotifyChoice } from "@/components/groups/salon/NotifyChoice";
import { EmojisPanel, RobotsPanel, ShelvesPanel } from "@/components/groups/salon/SettingsParts";
import { RolesPanel } from "@/components/groups/RolesPanel";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { GroupFace } from "@/components/messages/GroupFace";
import { Choices, Go } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { ACCESS, saveGroup, setGroupRules, type Access, type Keeping } from "@/lib/groups/admin";
import { removeMember } from "@/lib/groups/members";
import { faceOf, GROUP_CATEGORIES, nameOfChannel } from "@/lib/groups/salon";
import { uploadMedia } from "@/lib/media";
import { invalidateCache } from "@/lib/queryCache";
import { fetchProjectsForGroup } from "@/lib/repo";

export type SettingsView = "" | "alertes" | "infos" | "regles" | "presentation" | "entree" | "canaux" | "emojis" | "robots" | "demandes" | "inviter" | "roles" | "exclus" | "activite" | "journal" | "partir" | "supprimer";
const TITLES: Record<SettingsView, string> = {
  "": "", alertes: "Alertes", infos: "Règles et projets", regles: "Règles du salon", presentation: "Présentation", entree: "Entrée et accueil", canaux: "Canaux et catégories", emojis: "Emojis", robots: "Robots", demandes: "Demandes", inviter: "Inviter",
  roles: "Rôles", exclus: "Personnes exclues", activite: "Activité", journal: "Journal", partir: "Quitter le salon", supprimer: "Supprimer le salon",
};

/** Tout le salon : ce qu'il est, qui y entre, qui le tient. */
export function SalonSettings({ salon, me, start, keeping, onKeeping, onClose, onMembers, onChannel, onLeft }: {
  salon: SalonApi; me: string; start: SettingsView; keeping: Keeping | null; onKeeping: () => Promise<void>;
  onClose: () => void; onMembers: () => void; onChannel: (id: string | null) => void; onLeft: () => void;
}) {
  const toast = useToast();
  const { rights, staff, creator, group } = salon;
  const [view, setView] = useState<SettingsView>(start);
  const [projects, setProjects] = useState<{ id: string; name: string; description?: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const { begin, phase } = useCall();
  useEffect(() => {
    if (view !== "infos") return;
    let alive = true;
    void fetchProjectsForGroup(salon.id).then((rows) => { if (alive) setProjects(rows); });
    return () => { alive = false; };
  }, [salon.id, view]);
  const go = useCallback((next: SettingsView) => () => setView(next), []);
  if (!group) return null;
  const waiting = keeping?.requests.length ?? 0;
  const sections: { title: string; rows: { view: SettingsView; icon: FxIconName; label: string; say?: string; count?: number; may: boolean; act?: () => void }[] }[] = [
    { title: "Pour toi", rows: [
      { view: "alertes", icon: "bell", label: "Alertes", say: "Quand ce salon te prévient", may: salon.inside },
      { view: "infos", icon: "info", label: "Règles et projets", may: true },
      { view: "", icon: "users", label: "Membres", say: `${group.member_count}`, may: true, act: () => { onClose(); onMembers(); } },
      { view: "", icon: "phone", label: "Appeler tout le salon", say: "Le téléphone de chacun sonne", may: salon.inside && phase === "idle" && salon.people.size > 1, act: () => {
        onClose();
        begin({ scope: "group", kind: "audio", contextId: salon.id, title: group.name, participants: participantsFromUsers([...salon.people.values()].filter((one) => one.id !== me).map((one) => one.row.user!)) });
      } },
      { view: "activite", icon: "trend", label: "Activité", say: "Les trente derniers jours", may: salon.inside },
    ] },
    { title: "Le salon", rows: [
      { view: "presentation", icon: "image", label: "Présentation", say: "Nom, photo et bannière", may: creator },
      { view: "regles", icon: "book", label: "Règles", say: "Qui peut les modifier", may: creator || rights.has("regles") },
      { view: "entree", icon: "key", label: "Entrée et accueil", say: ACCESS.find((one) => one.id === (group.visibility ?? "public"))?.label, may: creator },
      { view: "canaux", icon: "hash", label: "Canaux et catégories", say: "Les créer, les ranger", may: rights.has("canaux") },
      { view: "emojis", icon: "smile", label: "Emojis", say: `${salon.emojis.length} sur 100`, may: rights.has("emojis") },
      { view: "robots", icon: "code", label: "Robots", say: "Un programme écrit dans un canal", may: rights.has("canaux") },
    ] },
    { title: "Les personnes", rows: [
      { view: "demandes", icon: "hand", label: "Demandes d'entrée", count: waiting, may: rights.has("inviter") },
      { view: "inviter", icon: "link", label: "Inviter", say: "Une personne, ou un lien", may: rights.has("inviter") },
      { view: "roles", icon: "crown", label: "Rôles", say: `${salon.roles.length} sur 10`, may: creator },
      { view: "exclus", icon: "shield", label: "Personnes exclues", count: keeping?.bans.length, may: rights.has("exclure") },
      { view: "journal", icon: "book", label: "Journal", say: "Ce que l'équipe a fait", may: staff },
    ] },
  ];
  async function leave() {
    setBusy(true);
    const { error } = await removeMember(salon.id, me);
    setBusy(false);
    if (error) return toast("Tu n'as pas pu sortir, réessaie", "err");
    invalidateCache("groupsList");
    invalidateCache("groupMemberships");
    toast(`Tu as quitté ${group!.name}`);
    onLeft();
  }
  async function erase() {
    setBusy(true);
    const { error } = await api.from("groups").delete().eq("id", salon.id);
    setBusy(false);
    if (error) return toast("Le salon n'a pas été supprimé, réessaie", "err");
    invalidateCache("groupsList");
    invalidateCache("groupMemberships");
    toast("Salon supprimé");
    onLeft();
  }
  const load = <p className="lvs-note" role="status">Chargement…</p>;

  return (
    <Sheet open onClose={onClose} title={TITLES[view] || group.name}>
      {view === "" ? (
        <div className="sal-set">
          <div className="ms-id"><GroupFace id={group.id} title={group.name} photo={faceOf(group) ?? ""} px={84} /><b>{group.name}</b>{group.description ? <p>{group.description}</p> : null}</div>
          {sections.map((section) => {
            const rows = section.rows.filter((one) => one.may);
            return rows.length === 0 ? null : (
              <section key={section.title}><h3>{section.title}</h3>
                <div className="ms-gos">{rows.map((one) => <Go key={one.label} icon={one.icon} label={one.label} say={one.say} count={one.count} onClick={one.act ?? go(one.view)} />)}</div>
              </section>
            );
          })}
          {salon.inside ? <section className="ms-gos">{creator ? <Go danger icon="trash" label="Supprimer le salon" onClick={go("supprimer")} /> : <Go danger icon="logout" label="Quitter le salon" onClick={go("partir")} />}</section> : null}
        </div>
      ) : (
        <div className="ms-view gd" key={view}>
          {start === view ? null : <button type="button" className="ms-back" onClick={() => setView("")}><FxIcon name="back" size={18} />{group.name}</button>}
          {view === "alertes" ? <NotifyChoice salon={salon} /> : null}
          {view === "infos" ? (
            <div className="fm">
              <section><h3>Règles</h3><p className="gd-r">{group.rules || "Ce salon n'a pas écrit de règles."}</p></section>
              <section><h3>Projets</h3>{projects === null ? load : projects.length === 0 ? <p className="lvs-note">Aucun projet n&apos;est rattaché à ce salon.</p> : <ul className="gd-l">{projects.map((one) => <li key={one.id}><span><Link href={`/projects/${one.id}`}><b>{one.name}</b></Link>{one.description ? <small>{one.description}</small> : null}</span></li>)}</ul>}</section>
            </div>
          ) : null}
          {view === "presentation" && creator ? <Presentation salon={salon} /> : null}
          {view === "regles" && (creator || rights.has("regles")) ? <RulesPanel salon={salon} /> : null}
          {view === "entree" && creator ? <Entrance salon={salon} /> : null}
          {view === "canaux" && rights.has("canaux") ? <ShelvesPanel salon={salon} onChannel={onChannel} /> : null}
          {view === "emojis" && rights.has("emojis") ? <EmojisPanel salon={salon} me={me} /> : null}
          {view === "robots" && rights.has("canaux") ? <RobotsPanel salon={salon} /> : null}
          {view === "roles" && creator ? <RolesPanel group={salon.id} roles={salon.roles} onDone={() => void salon.reloadPeople()} /> : null}
          {view === "activite" ? <Figures group={salon.id} /> : null}
          {view === "demandes" ? keeping ? <Requests group={salon.id} keeping={keeping} onDone={async () => { await onKeeping(); await salon.reloadPeople(); }} /> : load : null}
          {view === "inviter" ? keeping ? <Invites me={me} group={salon.id} keeping={keeping} onDone={onKeeping} /> : load : null}
          {view === "exclus" ? keeping ? <Bans group={salon.id} keeping={keeping} onDone={onKeeping} /> : load : null}
          {view === "journal" ? keeping ? <Journal keeping={keeping} /> : load : null}
          {view === "partir" ? <div className="fm"><p className="lvs-note">Tes messages restent. {group.visibility === "public" ? "Tu pourras revenir quand tu veux." : "Pour revenir, il faudra une invitation ou l'accord de l'équipe."}</p><button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void leave()}>Quitter {group.name}</button></div> : null}
          {view === "supprimer" && creator ? (
            <div className="fm">
              <p className="lvs-note">Les canaux, les messages et les fichiers partent pour tout le monde, sans retour possible. Pour t&apos;en aller sans rien supprimer, donne d&apos;abord le salon à quelqu&apos;un depuis la liste des membres.</p>
              <label>Écris « {group.name} » pour confirmer<input className="cx-in" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
              <button type="button" className="ev-b" data-kind="out" disabled={busy || typed.trim() !== group.name.trim()} onClick={() => void erase()}>Supprimer pour toujours</button>
            </div>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}

function Presentation({ salon }: { salon: SalonApi }) {
  const toast = useToast();
  const group = salon.group!;
  const [values, setValues] = useState({ name: group.name, description: group.description ?? "", category: group.category ?? "Groupe" });
  const [busy, setBusy] = useState(false);
  const changed = values.name.trim() !== group.name || values.description.trim() !== (group.description ?? "") || values.category !== (group.category ?? "Groupe");
  async function keep(next: Parameters<typeof saveGroup>[1], said: string) {
    setBusy(true);
    const error = await saveGroup(salon.id, next);
    setBusy(false);
    if (error) return toast("Réglages non gardés, réessaie", "err");
    salon.change(next);
    toast(said);
  }
  async function banner(file: File) {
    setBusy(true);
    const sent = await uploadMedia(file);
    setBusy(false);
    if (!sent.ok) return toast(sent.error, "err");
    await keep({ banner_url: sent.media.url }, "Bannière changée");
  }
  return (
    <div className="fm">
      <div className="sal-look">
        <label className="sal-ban" aria-busy={busy}>
          {group.banner_url ? <RemoteImage src={group.banner_url} alt="" /> : <span>Ajouter une bannière</span>}
          <i aria-hidden="true"><FxIcon name="camera" size={18} /></i>
          <input type="file" accept="image/*" className="sr-only" aria-label="Changer la bannière" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void banner(file); }} />
        </label>
        <GroupFace id={group.id} title={group.name} photo={faceOf(group) ?? ""} px={84} onPhoto={(photo_url) => keep({ photo_url }, "Photo changée")} />
      </div>
      {group.photo_url || group.banner_url ? <div className="pck">{group.photo_url ? <button type="button" onClick={() => void keep({ photo_url: "" }, "Photo retirée")}>Retirer la photo</button> : null}{group.banner_url ? <button type="button" onClick={() => void keep({ banner_url: "" }, "Bannière retirée")}>Retirer la bannière</button> : null}</div> : null}
      <label>Nom<input className="cx-in" value={values.name} maxLength={60} onChange={(e) => setValues({ ...values, name: e.target.value })} /></label>
      <label>Description<input className="cx-in" value={values.description} maxLength={200} onChange={(e) => setValues({ ...values, description: e.target.value })} /></label>
      <fieldset className="cx"><legend>Domaine</legend><div className="pck">{GROUP_CATEGORIES.map((one) => <button key={one} type="button" aria-pressed={values.category === one} onClick={() => setValues({ ...values, category: one })}>{one}</button>)}</div></fieldset>
      <button type="button" className="ev-cta" disabled={busy || !changed || values.name.trim().length < 2} onClick={() => void keep({ name: values.name.trim(), description: values.description.trim(), category: values.category }, "Présentation enregistrée")}>Enregistrer</button>
    </div>
  );
}

function RulesPanel({ salon }: { salon: SalonApi }) {
  const toast = useToast();
  const [rules, setRules] = useState(salon.group?.rules ?? "");
  const [busy, setBusy] = useState(false);
  const changed = rules.trim() !== (salon.group?.rules ?? "");

  async function save() {
    setBusy(true);
    const next = rules.trim();
    const error = await setGroupRules(salon.id, next);
    setBusy(false);
    if (error) return toast("Règles non enregistrées : vérifie tes autorisations", "err");
    salon.change({ rules: next });
    toast("Règles du salon enregistrées");
  }

  return (
    <div className="fm">
      <p className="lvs-note">Le créateur du salon choisit les rôles autorisés à modifier ces règles. Cette permission ne donne aucun droit sur le nom, l&apos;accès ou les autres réglages du salon.</p>
      <label>Règles du salon
        <textarea className="cx-in" rows={8} maxLength={2000} value={rules} placeholder="Une règle par ligne" onChange={(e) => setRules(e.target.value)} />
      </label>
      <button type="button" className="ev-cta" disabled={busy || !changed} onClick={() => void save()}>{busy ? "Enregistrement…" : "Enregistrer les règles"}</button>
    </div>
  );
}

function Entrance({ salon }: { salon: SalonApi }) {
  const toast = useToast();
  const group = salon.group!;
  const open = (salon.channels ?? []).filter((one) => !one.is_private && (one.kind === "texte" || one.kind === "annonces"));
  const save = (next: Parameters<typeof saveGroup>[1]) => {
    const before = { visibility: group.visibility, welcome_channel: group.welcome_channel, default_notify: group.default_notify };
    salon.change(next);
    void saveGroup(salon.id, next).then((error) => { if (error) { salon.change(before); toast("Réglage non gardé, réessaie", "err"); } else toast("C'est réglé"); });
  };
  return (
    <div className="fm">
      <AccessField value={(group.visibility ?? "public") as Access} onChange={(visibility) => save({ visibility })} />
      <fieldset className="cx"><legend>Annoncer les arrivées dans</legend>
        <div className="pck">
          <button type="button" aria-pressed={!group.welcome_channel} onClick={() => save({ welcome_channel: null })}>Nulle part</button>
          {open.map((one) => <button key={one.id} type="button" aria-pressed={group.welcome_channel === one.id} onClick={() => save({ welcome_channel: one.id })}>{nameOfChannel(one)}</button>)}
        </div>
      </fieldset>
      <fieldset className="cx"><legend>Alertes au départ</legend>
        <Choices name="depart" value={group.default_notify ?? "mentions"} rows={[{ id: "mentions", label: "Quand on est cité", say: "Conseillé dès que le salon grandit." }, { id: "tout", label: "Chaque message", say: "Pour une petite équipe." }]} onPick={(id) => save({ default_notify: id as "tout" | "mentions" })} />
      </fieldset>
      <p className="lvs-note">Chacun peut changer ses alertes de son côté.</p>
    </div>
  );
}
