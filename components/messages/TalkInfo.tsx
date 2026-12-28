"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Gallery, Starred } from "@/components/messages/Gallery";
import { GroupFace } from "@/components/messages/GroupFace";
import { PeerAvatar } from "@/components/messages/PeerAvatar";
import { PeoplePicker } from "@/components/messages/PeoplePicker";
import { MuteChoice } from "@/components/messages/QuietSheet";
import { Choices, Go } from "@/components/messages/Rows";
import { Avatar } from "@/components/Avatar";
import { ProtectionMenu } from "@/components/ProtectionMenu";
import { QrCode } from "@/components/QrCode";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { isAdminOf, isGroup, mayAddTo, mayEditIn, titleOf, type Peer, type Person } from "@/lib/conversations";
import type { NotifyLevel, Standing } from "@/lib/inbox";
import type { MessageRow } from "@/lib/message-delivery";
import { DURATIONS, durationLabel } from "@/lib/message-events";
import { addPeople, clearConversation, inviteCode, inviteUrl, MAX_PEOPLE, removePerson, saveGroup, setAdmin, setDuration, setRules } from "@/lib/private-groups";
import { isOnline, seenLabel, type Seen } from "@/lib/privacy";
import { isArchived, isMuted } from "@/lib/quiet";
import type { UserLite } from "@/lib/types";

type View = "infos" | "partages" | "importants" | "modifier" | "ajouter" | "regles" | "duree" | "lien" | "sons" | { person: Person } | { sure: { title: string; say: string; label: string; run: () => Promise<string | null>; then?: () => void } };
const TITLES: Partial<Record<string, string>> = {
  partages: "Partagés", importants: "Importants", modifier: "Nom et description", ajouter: "Ajouter des personnes", regles: "Droits du groupe",
  duree: "Messages éphémères", lien: "Lien d'invitation", sons: "Notifications",
};
const LEVELS: { id: NotifyLevel; label: string; say: string }[] = [
  { id: "tout", label: "Tous les messages", say: "Une notification à chaque message" },
  { id: "mentions", label: "Quand on me cite", say: "Seulement si on écrit ton pseudo ou si on te répond" },
  { id: "rien", label: "Aucune", say: "La conversation reste silencieuse" },
];

/** Tout ce qui concerne une conversation : qui, quoi, et comment elle se comporte. */
export function TalkInfo({ peer, me, standing, seen, starred, onClose, onArrange, on }: {
  peer: Peer;
  me: string;
  standing: Standing | undefined;
  seen: Seen;
  starred: ReadonlySet<string>;
  onClose: () => void;
  onArrange: (values: Partial<Standing>) => Promise<string | null>;
  on: { search: () => void; view: (message: MessageRow) => void; jump: (id: string) => void; person: (person: UserLite) => void; group: (person: UserLite) => void; changed: () => void; cleared: () => void; left: () => void };
}) {
  const toast = useToast();
  const [view, setView] = useState<View>("infos");
  const [busy, setBusy] = useState(false);
  const { conv } = peer;
  const group = isGroup(conv);
  const admin = isAdminOf(conv, me);
  const inside = conv.participants.includes(me);
  const edit = mayEditIn(conv, me);
  const title = titleOf(peer);
  const archived = isArchived(standing?.archived_at, conv.last_message_at);

  /** Lance un geste, dit ce qui bloque, et rend vrai s'il a réussi. */
  async function run(work: Promise<string | null>, said?: string): Promise<boolean> {
    setBusy(true);
    const error = await work;
    setBusy(false);
    if (error) { toast(error, "err"); return false; }
    if (said) toast(said);
    on.changed();
    return true;
  }
  const arrange = async (values: Partial<Standing>, said: string, away = false) => {
    if (!(await run(onArrange(values), said)) || !away) return;
    onClose();
    on.left();
  };
  const name = typeof view === "string" ? (view === "infos" ? (group ? "Infos du groupe" : "Infos") : TITLES[view]!) : "person" in view ? view.person.prenom : view.sure.title;

  return (
    <Sheet open onClose={onClose} title={name}>
      {view === "infos" ? null : <button type="button" className="ms-back" onClick={() => setView("infos")}><FxIcon name="back" size={18} />Retour</button>}
      <div className="ms-view" key={typeof view === "string" ? view : "person" in view ? view.person.id : "sure"} aria-busy={busy}>
        {view === "infos" ? (
          <>
            <div className="ms-id">
              {group ? <GroupFace id={conv.id} title={title} photo={conv.photo_url ?? ""} onPhoto={edit ? async (photo) => { await run(saveGroup(conv.id, { photo }), "Photo changée"); } : undefined} />
                : <PeerAvatar peer={peer} px={96} seen={seen[peer.other?.id ?? ""]} />}
              <b>{title}</b>
              {group ? <span>{conv.participants.length} personnes</span> : <span>@{peer.other?.pseudo}{seenLabel(seen[peer.other?.id ?? ""]) ? `, ${seenLabel(seen[peer.other?.id ?? ""])}` : ""}</span>}
              {group && conv.about ? <p>{conv.about}</p> : null}
            </div>
            <div className="ms-quick">
              {group ? mayAddTo(conv, me) ? <button type="button" onClick={() => setView("ajouter")}><FxIcon name="plus" size={21} />Ajouter</button> : null
                : peer.other ? <Link href={`/u/${peer.other.pseudo}`}><FxIcon name="user" size={21} />Profil</Link> : null}
              <button type="button" onClick={() => { onClose(); on.search(); }}><FxIcon name="search" size={21} />Chercher</button>
              <button type="button" onClick={() => setView("sons")}><FxIcon name={isMuted(standing?.muted_until) ? "belloff" : "bell"} size={21} />{isMuted(standing?.muted_until) ? "En sourdine" : "Sons"}</button>
            </div>
            <div className="ms-gos">
              {group && edit ? <Go icon="edit" label="Nom et description" onClick={() => setView("modifier")} /> : null}
              <Go icon="image" label="Photos, fichiers et liens" onClick={() => setView("partages")} />
              <Go icon="star" label="Messages importants" onClick={() => setView("importants")} />
              <Go icon="timer" label="Messages éphémères" say={durationLabel(conv.ttl_s) ? `Disparaissent après ${durationLabel(conv.ttl_s)}` : "Désactivés"} onClick={() => setView("duree")} />
              {mayAddTo(conv, me) ? <Go icon="link" label="Lien d'invitation" say="Pour faire entrer quelqu'un sans l'ajouter" onClick={() => setView("lien")} /> : null}
              {admin ? <Go icon="shield" label="Droits du groupe" say={conv.only_admins_write ? "Seuls les administrateurs écrivent" : "Tout le monde peut écrire"} onClick={() => setView("regles")} /> : null}
              {!group && peer.other ? <Go icon="users" label={`Créer un groupe avec ${peer.other.prenom}`} onClick={() => { onClose(); on.group(peer.other!); }} /> : null}
            </div>
            {group ? <Members peer={peer} me={me} seen={seen} onPick={(person) => setView({ person })} /> : null}
            <div className="ms-gos">
              <button type="button" className="ms-go" onClick={() => void arrange({ pinned_at: standing?.pinned_at ? null : new Date().toISOString() }, standing?.pinned_at ? "Conversation désépinglée" : "Conversation épinglée en haut")}><FxIcon name="pin" size={20} /><span><b>{standing?.pinned_at ? "Désépingler de la liste" : "Épingler en haut de la liste"}</b></span></button>
              <button type="button" className="ms-go" onClick={() => void arrange({ archived_at: archived ? null : new Date().toISOString() }, archived ? "Conversation remise dans la liste" : "Conversation archivée", !archived)}><FxIcon name="inbox" size={20} /><span><b>{archived ? "Sortir des archives" : "Archiver"}</b>{archived ? null : <small>Elle revient au prochain message</small>}</span></button>
              {!group && peer.other ? <div className="ms-guard"><ProtectionMenu targetId={peer.other.id} targetPseudo={peer.other.pseudo} onBlocked={() => on.changed()} /></div> : null}
              <Go danger icon="msgoff" label="Effacer les messages" onClick={() => setView({ sure: { title: "Effacer les messages ?", say: "Ils disparaissent chez toi. Les autres gardent les leurs.", label: "Effacer chez moi", run: () => clearConversation(conv.id, false), then: on.cleared } })} />
              {group && inside
                ? <Go danger icon="logout" label="Quitter le groupe" onClick={() => setView({ sure: { title: "Quitter le groupe ?", say: `Tu ne recevras plus les messages de « ${title} ». Il faudra une invitation pour revenir.`, label: "Quitter", run: () => removePerson(conv.id, me), then: () => { onClose(); on.left(); } } })} />
                : <Go danger icon="trash" label="Supprimer la conversation" onClick={() => setView({ sure: { title: "Supprimer la conversation ?", say: "Elle disparaît de ta liste avec ses messages. Elle revient si on t'écrit.", label: "Supprimer chez moi", run: () => clearConversation(conv.id, true), then: () => { onClose(); on.left(); } } })} />}
            </div>
          </>
        ) : view === "partages" ? <Gallery conversation={conv.id} onView={on.view} onJump={(id) => { onClose(); on.jump(id); }} />
          : view === "importants" ? <Starred conversation={conv.id} ids={starred} onJump={(id) => { onClose(); on.jump(id); }} />
          : view === "modifier" ? <Naming peer={peer} busy={busy} onSave={(values) => void run(saveGroup(conv.id, values), "Groupe modifié").then((ok) => { if (ok) setView("infos"); })} />
          : view === "ajouter" ? <Adding peer={peer} me={me} busy={busy} onAdd={async (people) => {
            setBusy(true);
            const { data, error } = await addPeople(conv.id, people.map((one) => one.id));
            setBusy(false);
            if (error) return toast(error, "err");
            const invited = people.filter((one) => data?.invited.includes(one.id)).map((one) => one.prenom);
            toast(invited.length > 0 ? `Invitation envoyée à ${invited.join(", ")}` : people.length > 1 ? "Personnes ajoutées" : `${people[0].prenom} est dans le groupe`);
            on.changed();
            setView("infos");
          }} />
          : view === "duree" ? (
            <Choices name="duree" value={String(conv.ttl_s ?? 0)} disabled={busy || !edit} rows={DURATIONS.map((one) => ({ id: String(one.seconds), label: one.label }))}
              onPick={(id) => void run(setDuration(conv.id, Number(id)))} note={edit ? "Les nouveaux messages disparaissent pour tout le monde après cette durée. Les anciens restent." : "Seuls les administrateurs peuvent changer cette durée."} />
          ) : view === "sons" ? (
            <div className="fm">
              <MuteChoice until={standing?.muted_until ?? null} onPick={(until) => void run(onArrange({ muted_until: until }), until ? "Conversation en sourdine" : "Son remis")} />
              {group ? <Choices name="niveau" value={standing?.notify_level ?? "tout"} disabled={busy} rows={LEVELS} onPick={(id) => void run(onArrange({ notify_level: id as NotifyLevel }))} /> : null}
            </div>
          ) : view === "regles" ? (
            <div className="fm">
              {([["write", "only_admins_write", "Seuls les administrateurs écrivent", "Pour un groupe d'annonces"], ["edit", "only_admins_edit", "Seuls les administrateurs modifient le groupe", "Nom, photo, description, durée des messages et épingles"], ["add", "only_admins_add", "Seuls les administrateurs ajoutent des personnes", "Le lien d'invitation leur est réservé aussi"]] as const).map(([key, column, label, say]) => (
                <label className="ms-switch" key={key}><span><b>{label}</b><small>{say}</small></span><input type="checkbox" role="switch" disabled={busy} checked={Boolean(conv[column])} onChange={(e) => void run(setRules(conv.id, { [key]: e.target.checked }))} /></label>
              ))}
            </div>
          ) : view === "lien" ? <InviteLink conversation={conv.id} title={title} admin={admin} />
          : typeof view === "object" && "person" in view ? (
            <OnePerson person={view.person} me={me} admin={admin} isAdmin={isAdminOf(conv, view.person.id)} seen={seen[view.person.id]} onTalk={() => { onClose(); on.person(view.person); }}
              onAdmin={(next) => void run(setAdmin(conv.id, view.person.id, next), next ? `${view.person.prenom} est administrateur` : `${view.person.prenom} n'est plus administrateur`).then((ok) => { if (ok) setView("infos"); })}
              onOut={() => setView({ sure: { title: `Retirer ${view.person.prenom} ?`, say: `${view.person.prenom} ne verra plus les nouveaux messages du groupe.`, label: "Retirer du groupe", run: () => removePerson(conv.id, view.person.id) } })} />
          ) : typeof view === "object" ? (
            <div className="fm">
              <p>{view.sure.say}</p>
              <button type="button" className="ev-b ms-danger" disabled={busy} onClick={() => { const { run: work, then } = view.sure; void run(work()).then((ok) => { if (!ok) return; if (then) then(); setView("infos"); }); }}>{view.sure.label}</button>
              <button type="button" className="ev-b" onClick={() => setView("infos")}>Annuler</button>
            </div>
          ) : null}
      </div>
    </Sheet>
  );
}

function Members({ peer, me, seen, onPick }: { peer: Peer; me: string; seen: Seen; onPick: (person: Person) => void }) {
  const [all, setAll] = useState(false);
  const { conv } = peer;
  const rows = useMemo(() => [...peer.people].sort((a, b) => Number(isAdminOf(conv, b.id)) - Number(isAdminOf(conv, a.id)) || a.prenom.localeCompare(b.prenom, "fr")), [conv, peer.people]);
  const shown = all ? rows : rows.slice(0, 8);
  const online = rows.filter((one) => isOnline(seen[one.id])).length;
  return (
    <section className="ms-mbrs">
      <h3>{conv.participants.length} personnes{online > 0 ? `, ${online + 1} en ligne` : ""}</h3>
      <ul>
        {conv.participants.includes(me) ? <li className="ms-line"><span className="ms-you" aria-hidden="true"><FxIcon name="user" size={18} /></span><span><b>Toi</b></span>{isAdminOf(conv, me) ? <em>Administrateur</em> : null}</li> : null}
        {shown.map((one) => (
          <li key={one.id}>
            <button type="button" className="ms-line" onClick={() => onPick(one)}>
              <span className="ms-ava" data-on={isOnline(seen[one.id])}><Avatar name={one.prenom} handle={one.pseudo} color={one.avatar_color} src={one.avatar_url} px={40} /></span>
              <span><b>{one.prenom}</b><small>@{one.pseudo}</small></span>
              {isAdminOf(conv, one.id) ? <em>Administrateur</em> : null}
            </button>
          </li>
        ))}
      </ul>
      {rows.length > shown.length ? <button type="button" className="ev-b" onClick={() => setAll(true)}>Voir les {rows.length - shown.length} autres</button> : null}
    </section>
  );
}

function OnePerson({ person, me, admin, isAdmin, seen, onTalk, onAdmin, onOut }: { person: Person; me: string; admin: boolean; isAdmin: boolean; seen?: string; onTalk: () => void; onAdmin: (next: boolean) => void; onOut: () => void }) {
  return (
    <>
      <div className="ms-id"><Avatar name={person.prenom} handle={person.pseudo} color={person.avatar_color} src={person.avatar_url} px={84} /><span>@{person.pseudo}{seenLabel(seen) ? `, ${seenLabel(seen)}` : ""}</span></div>
      <div className="dm-acts">
        <button type="button" onClick={onTalk}><FxIcon name="msg" size={20} /> Écrire en privé</button>
        <Link href={`/u/${person.pseudo}`} className="ms-act"><FxIcon name="user" size={20} /> Voir le profil</Link>
        {admin && person.id !== me ? (
          <>
            <button type="button" onClick={() => onAdmin(!isAdmin)}><FxIcon name="crown" size={20} /> {isAdmin ? "Retirer le rôle d'administrateur" : "Nommer administrateur"}</button>
            <button type="button" className="dm-del" onClick={onOut}><FxIcon name="logout" size={20} /> Retirer du groupe</button>
          </>
        ) : null}
      </div>
    </>
  );
}

function Naming({ peer, busy, onSave }: { peer: Peer; busy: boolean; onSave: (values: { title: string; about: string }) => void }) {
  const [title, setTitle] = useState(peer.conv.title ?? "");
  const [about, setAbout] = useState(peer.conv.about ?? "");
  return (
    <div className="fm">
      <label>Nom<input className="cx-in" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Description<textarea className="cx-in" rows={4} value={about} maxLength={500} placeholder="À quoi sert ce groupe" onChange={(e) => setAbout(e.target.value)} /></label>
      <button type="button" className="ev-cta" disabled={busy || !title.trim()} onClick={() => onSave({ title: title.trim(), about: about.trim() })}>Enregistrer</button>
    </div>
  );
}

function Adding({ peer, me, busy, onAdd }: { peer: Peer; me: string; busy: boolean; onAdd: (people: UserLite[]) => Promise<void> | void }) {
  const [people, setPeople] = useState<UserLite[]>([]);
  const inside = useMemo(() => new Set(peer.conv.participants), [peer.conv.participants]);
  const room = MAX_PEOPLE - peer.conv.participants.length;
  if (room <= 0) return <p className="lvs-note">Le groupe est complet : {MAX_PEOPLE} personnes.</p>;
  return (
    <div className="fm">
      <PeoplePicker me={me} picked={people} onPicked={setPeople} without={inside} max={room} />
      <button type="button" className="ev-cta" disabled={busy || people.length === 0} onClick={() => void onAdd(people)}>{people.length > 1 ? `Ajouter ${people.length} personnes` : "Ajouter"}</button>
      <p className="lvs-note">Une personne qui ne te suit pas en retour reçoit une invitation à accepter.</p>
    </div>
  );
}

function InviteLink({ conversation, title, admin }: { conversation: string; title: string; admin: boolean }) {
  const toast = useToast();
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void inviteCode(conversation).then(({ data, error }) => { if (!alive) return; setCode(data); setFailed(error); });
    return () => { alive = false; };
  }, [conversation]);
  if (failed) return <p className="lvs-note" role="alert">{failed}</p>;
  if (!code) return <p className="lvs-note" role="status">Création du lien…</p>;
  const url = inviteUrl(code);
  const copy = () => void navigator.clipboard.writeText(url).then(() => toast("Lien copié"), () => toast("Le lien n'a pas pu être copié", "err"));
  const share = () => { if (navigator.share) void navigator.share({ title, url }).catch(() => undefined); else copy(); };
  return (
    <div className="fm ms-link">
      <QrCode text={url} label={`Code à scanner pour entrer dans ${title}`} />
      <p className="ms-link__url">{url.replace(/^https?:\/\//, "")}</p>
      <div className="ms-two">
        <button type="button" className="ev-b" data-kind="or" onClick={share}><FxIcon name="share" size={18} />Partager</button>
        <button type="button" className="ev-b" onClick={copy}><FxIcon name="copy" size={18} />Copier</button>
      </div>
      <p className="lvs-note">Toute personne qui a ce lien peut entrer dans le groupe.</p>
      {admin ? <button type="button" className="ev-b" onClick={() => void inviteCode(conversation, true).then(({ data, error }) => { if (error || !data) return toast(error ?? "Le lien n'a pas pu être changé", "err"); setCode(data); toast("Nouveau lien créé, l'ancien ne marche plus"); })}><FxIcon name="key" size={18} />Changer le lien</button> : null}
    </div>
  );
}
