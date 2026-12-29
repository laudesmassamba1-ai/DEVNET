"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ACCESS_ROWS, TopicField } from "@/components/communities/NewCommunity";
import { FlairsPanel, GuidesPanel, RulesPanel } from "@/components/communities/Parts";
import { Back } from "@/components/communities/People";
import { Queue } from "@/components/communities/Queue";
import { RemoteImage } from "@/components/RemoteImage";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { GroupFace } from "@/components/messages/GroupFace";
import { Choices, Go, Switch } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { plainError } from "@/lib/api/call";
import { communitiesChanged, deleteCommunity, updateCommunity, VISIBILITY_LABEL, type CommunityPatch } from "@/lib/communities";
import { fetchBans, fetchCommunityLog, fetchCommunityStats, logSentence, unbanMember, type Ban, type CommunityStats, type LogRow } from "@/lib/communities-team";
import { uploadMedia } from "@/lib/media";
import type { Community } from "@/lib/types";
import { listTime } from "@/lib/utils";

export type ManageView = "" | "file" | "presentation" | "acces" | "regles" | "etiquettes" | "guides" | "exclus" | "activite" | "journal" | "supprimer";
const TITLES: Record<ManageView, string> = {
  "": "", file: "À traiter", presentation: "Présentation", acces: "Accès et relecture", regles: "Règles", etiquettes: "Étiquettes", guides: "Guides", exclus: "Personnes exclues", activite: "Activité", journal: "Journal", supprimer: "Supprimer la communauté",
};

/** La communauté vue par son équipe. */
export function Manage({ api, start, onClose, onMembers, onFeed, onDeleted }: { api: CommunityApi; start: ManageView; onClose: () => void; onMembers: () => void; onFeed: () => void; onDeleted: () => void }) {
  const [view, setView] = useState<ManageView>(start);
  const { place, parts, owner, mine, staff, canManageContent } = api;
  if (!place) return null;
  const post = parts.flairs.filter((one) => one.kind === "post").length;
  const sections: { title: string; rows: { view: ManageView; icon: FxIconName; label: string; say?: string; count?: number; may?: boolean; act?: () => void }[] }[] = [
    { title: "Au quotidien", rows: [
      { view: "file", icon: "shield", label: "À traiter", say: "Publications à relire, signalements, demandes", count: mine?.waiting ?? 0 }, may: staff,
      { view: "", icon: "users", label: "Membres et modération", say: `${place.member_count}`, act: () => { onClose(); onMembers(); } }, may: staff,
      { view: "exclus", icon: "hand", label: "Personnes exclues" }, may: staff,
    ] },
    { title: "La communauté", rows: [
      { view: "presentation", icon: "image", label: "Présentation", say: "Nom, photo, bannière, sujet, mot d'accueil" }, may: owner,
      { view: "acces", icon: "key", label: "Accès et relecture", say: VISIBILITY_LABEL[place.visibility] }, may: owner,
      { view: "regles", icon: "book", label: "Règles", say: `${parts.rules.length} sur 15` }, may: canManageContent,
      { view: "etiquettes", icon: "hash", label: "Étiquettes", say: `${post} de publication, ${parts.flairs.length - post} de membre` }, may: canManageContent,
      { view: "guides", icon: "news", label: "Guides", say: `${parts.guides.length} sur 30` }, may: canManageContent,
    ] },
    { title: "Suivi", rows: [
      { view: "activite", icon: "trend", label: "Activité", say: "Les trente derniers jours" }, may: staff,
      { view: "journal", icon: "timer", label: "Journal", say: "Ce que l'équipe a fait" }, may: staff,
      { view: "supprimer", icon: "trash", label: "Supprimer la communauté", may: owner },
    ] },
  ];
  return (
    <Sheet open onClose={onClose} title={TITLES[view] || "Réglages"}>
      {view === "" ? (
        <div className="sal-set">
          {sections.map((section) => (
            <section key={section.title}><h3>{section.title}</h3><div className="ms-gos">{section.rows.filter((one) => one.may !== false).map((one) => <Go key={one.label} icon={one.icon} label={one.label} say={one.say} count={one.count} danger={one.view === "supprimer"} onClick={one.act ?? (() => setView(one.view))} />)}</div></section>
          ))}
        </div>
      ) : (
        <div className="ms-view gd" key={view}>
          {start === view ? null : <Back label="Réglages" onClick={() => setView("")} />}
          {view === "file" ? <Queue api={api} onChange={onFeed} /> : null}
          {view === "presentation" && owner ? <Presentation api={api} /> : null}
          {view === "acces" && owner ? <Access api={api} /> : null}
          {view === "regles" && canManageContent ? <RulesPanel api={api} /> : null}
          {view === "etiquettes" && canManageContent ? <FlairsPanel api={api} /> : null}
          {view === "guides" && canManageContent ? <GuidesPanel api={api} /> : null}
          {view === "exclus" ? <Banned id={place.id} /> : null}
          {view === "activite" ? <Figures id={place.id} /> : null}
          {view === "journal" ? <Log id={place.id} /> : null}
          {view === "supprimer" && owner ? <Erase place={place} onDeleted={onDeleted} /> : null}
        </div>
      )}
    </Sheet>
  );
}

/** Écrit un réglage ; en cas d'échec, l'écran revient à ce qui est gardé. */
function useKeep(api: CommunityApi) {
  const toast = useToast();
  return async (patch: CommunityPatch, said: string): Promise<boolean> => {
    const place = api.place!;
    const was = Object.fromEntries(Object.keys(patch).map((key) => [key, place[key as keyof Community]])) as Partial<Community>;
    api.change(patch);
    const { error } = await updateCommunity(place.id, patch);
    if (error) { api.change(was); toast(plainError(error, "Réglage non gardé, réessaie"), "err"); return false; }
    communitiesChanged();
    toast(said);
    return true;
  };
}

function Presentation({ api }: { api: CommunityApi }) {
  const toast = useToast();
  const keep = useKeep(api);
  const place = api.place!;
  const [values, setValues] = useState({ name: place.name, description: place.description ?? "", topic: place.topic ?? "", welcome: place.welcome ?? "" });
  const [busy, setBusy] = useState(false);
  const changed = values.name.trim() !== place.name || values.description.trim() !== (place.description ?? "") || values.topic !== (place.topic ?? "") || values.welcome.trim() !== (place.welcome ?? "");
  async function banner(file: File) {
    setBusy(true);
    const sent = await uploadMedia(file);
    if (sent.ok) await keep({ banner_url: sent.media.url }, "Bannière changée");
    else toast(sent.error, "err");
    setBusy(false);
  }
  return (
    <div className="fm">
      <div className="sal-look">
        <label className="sal-ban" aria-busy={busy}>
          {place.banner_url ? <RemoteImage src={place.banner_url} alt="" /> : <span>Ajouter une bannière</span>}
          <i aria-hidden="true"><FxIcon name="camera" size={18} /></i>
          <input type="file" accept="image/*" className="sr-only" aria-label="Changer la bannière" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void banner(file); }} />
        </label>
        <GroupFace id={place.id} title={place.name} photo={place.photo_url ?? ""} px={84} onPhoto={async (photo_url) => { await keep({ photo_url }, "Photo changée"); }} />
      </div>
      {place.photo_url || place.banner_url ? <div className="pck">{place.photo_url ? <button type="button" onClick={() => void keep({ photo_url: "" }, "Photo retirée")}>Retirer la photo</button> : null}{place.banner_url ? <button type="button" onClick={() => void keep({ banner_url: "" }, "Bannière retirée")}>Retirer la bannière</button> : null}</div> : null}
      <label>Nom<input className="cx-in" value={values.name} maxLength={60} onChange={(e) => setValues({ ...values, name: e.target.value })} /></label>
      <label>De quoi on y parle<textarea className="cx-in" rows={3} value={values.description} maxLength={300} onChange={(e) => setValues({ ...values, description: e.target.value })} /></label>
      <fieldset className="cx"><legend>Sujet</legend><TopicField value={values.topic} onChange={(topic) => setValues({ ...values, topic })} /></fieldset>
      <label>Mot d&apos;accueil<textarea className="cx-in" rows={3} value={values.welcome} maxLength={500} placeholder="Affiché une fois, quand quelqu'un arrive" onChange={(e) => setValues({ ...values, welcome: e.target.value })} /></label>
      <button type="button" className="ev-cta" disabled={!changed || values.name.trim().length < 3} onClick={() => void keep({ name: values.name.trim(), description: values.description.trim(), topic: values.topic, welcome: values.welcome.trim() }, "Présentation enregistrée")}>Enregistrer</button>
    </div>
  );
}

const REVIEWS = [
  { id: "libre", label: "Aucune relecture", say: "Une publication s'affiche dès son envoi." },
  { id: "nouveaux", label: "Les nouveaux", say: "Les trois premières publications de chacun passent par l'équipe." },
  { id: "tous", label: "Tout le monde", say: "L'équipe accepte chaque publication." },
];
function Access({ api }: { api: CommunityApi }) {
  const keep = useKeep(api);
  const place = api.place!;
  const flairs = api.parts.flairs.some((one) => one.kind === "post" && !one.staff_only);
  return (
    <div className="fm">
      <section><h3>Qui y accède</h3><Choices name="acces" value={place.visibility} rows={ACCESS_ROWS} disabled={!api.owner} note={api.owner ? undefined : "Seul le créateur change l'accès."} onPick={(id) => void keep({ visibility: id as Community["visibility"] }, "Accès changé")} /></section>
      <section><h3>Relecture des publications</h3><Choices name="relecture" value={place.approval ?? "libre"} rows={REVIEWS} onPick={(id) => void keep({ approval: id as Community["approval"] }, "Relecture changée")} /></section>
      <Switch label="Étiquette obligatoire" say={flairs ? "Chaque publication porte une étiquette" : "Ajoute d'abord une étiquette de publication"} on={Boolean(place.flair_required)} disabled={!flairs && !place.flair_required} onChange={(on) => void keep({ flair_required: on }, on ? "Étiquette obligatoire" : "Étiquette facultative")} />
    </div>
  );
}

/** Lit une fois ce que l'équipe seule peut lire. */
function useRead<T>(read: (id: string) => Promise<T>, id: string): [T | undefined, () => Promise<void>] {
  const [rows, setRows] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void read(id).then((next) => { if (alive) setRows(next); });
    return () => { alive = false; };
  }, [read, id]);
  return [rows, async () => setRows(await read(id))];
}
const WAIT = <p className="lvs-note" role="status">Chargement…</p>;

function Banned({ id }: { id: string }) {
  const toast = useToast();
  const [rows, again] = useRead<Ban[]>(fetchBans, id);
  if (!rows) return WAIT;
  if (rows.length === 0) return <p className="lvs-note">Personne n&apos;est exclu. Pour exclure quelqu&apos;un, passe par la liste des membres ou par une de ses publications.</p>;
  return (
    <ul className="sec-l">
      {rows.map((one) => (
        <li key={one.user_id}><Avatar name={one.user?.prenom} handle={one.user?.pseudo} src={one.user?.avatar_url} color={one.user?.avatar_color} px={40} />
          <span><b>{one.user?.prenom ?? "Compte supprimé"}</b><small>{one.reason || "Sans raison notée"}, {one.until ? `jusqu'au ${new Date(one.until).toLocaleDateString("fr", { day: "numeric", month: "long" })}` : "sans date de fin"}</small></span>
          <button type="button" className="ev-b" onClick={() => void unbanMember(id, one.user_id).then((error) => { if (error) toast("Ça n'a pas marché, réessaie", "err"); return again(); })}>Laisser revenir</button></li>
      ))}
    </ul>
  );
}
function Figures({ id }: { id: string }) {
  const [stats] = useRead<CommunityStats | null>(fetchCommunityStats, id);
  if (stats === undefined) return WAIT;
  if (!stats) return <p className="lvs-note">Les chiffres ne se sont pas chargés. Referme et réessaie.</p>;
  const most = Math.max(1, ...stats.days);
  return (
    <div className="fm">
      <dl className="gd-n">{([[stats.members, "membres"], [stats.joined, "arrivées"], [stats.posts, "publications"], [stats.comments, "commentaires"]] as const).map(([n, label]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
      <section><h3>Publications, 30 derniers jours</h3>
        <div className="gd-g" role="img" aria-label={`${stats.posts} publications en 30 jours, au plus ${Math.max(...stats.days, 0)} en un jour`}>{stats.days.map((n, i) => <i key={i} data-none={n === 0 || undefined} style={{ height: `${n ? 8 + (n / most) * 92 : 4}%` }} />)}</div>
        <p className="gd-ax"><span>Il y a 30 jours</span><span>Aujourd&apos;hui</span></p>
      </section>
      {stats.top.length > 0 ? <section><h3>Les plus appréciés</h3><ul className="sec-l">{stats.top.map((one) => <li key={one.id}><Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={38} /><span><b>{one.prenom}</b><small>@{one.pseudo}</small></span>{one.points} pt{one.points > 1 ? "s" : ""}</li>)}</ul></section> : null}
    </div>
  );
}
function Log({ id }: { id: string }) {
  const [rows] = useRead<LogRow[]>(fetchCommunityLog, id);
  if (!rows) return WAIT;
  if (rows.length === 0) return <p className="lvs-note">Rien pour l&apos;instant.</p>;
  return <ul className="gd-j">{rows.map((one) => <li key={one.id}><span><b>{one.actor?.prenom ?? "Quelqu'un"}</b> {logSentence(one)}</span><time dateTime={one.created_at}>{listTime(one.created_at)}</time></li>)}</ul>;
}
function Erase({ place, onDeleted }: { place: Community; onDeleted: () => void }) {
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const { error } = await deleteCommunity(place.id);
    setBusy(false);
    if (error) return toast("La communauté n'a pas été supprimée, réessaie", "err");
    communitiesChanged();
    toast("Communauté supprimée");
    onDeleted();
  }
  return (
    <div className="fm">
      <p className="lvs-note">Les règles, les étiquettes, les guides et la liste des membres disparaissent pour toujours. Les publications restent à leurs auteurs{place.visibility === "private" ? ", visibles d'eux seuls" : ""}. Pour partir sans rien supprimer, donne plutôt la communauté à quelqu&apos;un.</p>
      <label>Écris « {place.name} » pour confirmer<input className="cx-in" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      <button type="button" className="ev-b" data-kind="out" disabled={busy || typed.trim() !== place.name.trim()} onClick={() => void go()}>Supprimer pour toujours</button>
    </div>
  );
}
