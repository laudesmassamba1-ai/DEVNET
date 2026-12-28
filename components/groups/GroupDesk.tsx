"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { GroupMute } from "@/components/messages/QuietSheet";
import { QrCode } from "@/components/QrCode";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { ChannelsPanel } from "@/components/groups/ChannelsPanel";
import { RolesPanel } from "@/components/groups/RolesPanel";
import { plainError } from "@/lib/api/call";
import {
  ACCESS, answerGroupRequest, banMember, createInvite, dropInvite, entryText, fetchGroupStats, fetchKeeping, inviteMember, inviteUrl,
  saveGroup, unbanMember, type Access, type GroupStats, type Keeping,
} from "@/lib/groups/admin";
import type { ChannelLite } from "@/lib/groups/channels";
import type { CustomRole, Right } from "@/lib/groups/roles";
import { fetchQuiet } from "@/lib/quiet";
import { searchPeople } from "@/lib/search";
import type { Group, UserLite } from "@/lib/types";
import { listTime } from "@/lib/utils";

type Panel = "infos" | "demandes" | "invitations" | "chiffres" | "canaux" | "roles" | "reglages" | "exclus" | "journal";
/** `right` : le droit qui ouvre l'onglet ; `staff` : l'équipe ; `creator` : le créateur seul. */
const PANELS: { id: Panel; label: string; right?: Right; staff?: boolean; creator?: boolean }[] = [
  { id: "infos", label: "Infos" },
  { id: "demandes", label: "Demandes", right: "inviter" },
  { id: "invitations", label: "Inviter", right: "inviter" },
  { id: "chiffres", label: "Activité" },
  { id: "canaux", label: "Canaux", right: "canaux" },
  { id: "roles", label: "Rôles", creator: true },
  { id: "reglages", label: "Réglages", staff: true },
  { id: "exclus", label: "Exclus", right: "exclure" },
  { id: "journal", label: "Journal", staff: true },
];

/** Tout ce qui entoure la discussion d'un salon : qui entre, les règles, l'activité. */
export function GroupDesk({ me, group, staff, creator, rights, channels, roles, onChanged, onChannel, onRoles, onMembers }: {
  me: string; group: Group; staff: boolean; creator: boolean; rights: Set<Right>; channels: ChannelLite[]; roles: CustomRole[];
  onChanged: (next: Partial<Group>) => void; onChannel: (next: ChannelLite) => void; onRoles: () => void; onMembers: () => void;
}) {
  const invites = rights.has("inviter");
  const keeps = staff || invites || rights.has("exclure");
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>("infos");
  const [keeping, setKeeping] = useState<Keeping | null>(null);
  const [muted, setMuted] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (keeps) setKeeping(await fetchKeeping(group.id));
  }, [keeps, group.id]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);
  useEffect(() => {
    let alive = true;
    void fetchQuiet().then((quiet) => {
      if (alive) setMuted(quiet.groups.find((one) => one.id === group.id)?.muted_until ?? null);
    });
    // Une notification « demande à rejoindre » ouvre directement la file.
    if (invites && new URLSearchParams(window.location.search).get("panneau") === "demandes") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ouverture demandée par l'adresse
      setPanel("demandes");
      setOpen(true);
    }
    return () => {
      alive = false;
    };
  }, [group.id, invites]);

  const waiting = keeping?.requests.length ?? 0;
  return (
    <>
      <button type="button" className="ib gd-b" aria-label={waiting ? `Le salon, ${waiting} demande${waiting > 1 ? "s" : ""} en attente` : "Le salon"} onClick={() => setOpen(true)}>
        <FxIcon name="info" size={20} />{waiting ? <i aria-hidden="true">{waiting}</i> : null}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={group.name}>
        <div className="gd-t" role="tablist" aria-label="Le salon" data-overflow-ok>
          <SlideMark on={panel} />
          {PANELS.filter((one) => (one.creator ? creator : one.right ? rights.has(one.right) : staff || !one.staff)).map((one) => (
            <button key={one.id} type="button" role="tab" aria-selected={panel === one.id} onClick={() => setPanel(one.id)}>{one.label}{one.id === "demandes" && waiting ? ` ${waiting}` : ""}</button>
          ))}
        </div>
        <div className="gd" key={panel}>
          {panel === "infos" ? (
            <div className="fm">
              {group.description ? <p>{group.description}</p> : null}
              <p className="lvs-note">{ACCESS.find((one) => one.id === (group.visibility ?? "public"))?.label}, {group.member_count} membre{group.member_count > 1 ? "s" : ""}</p>
              {group.rules ? <section><h3>Règles</h3><p className="gd-r">{group.rules}</p></section> : null}
              <GroupMute group={group.id} until={muted} onChanged={setMuted} />
              <button type="button" className="ev-b" onClick={() => { setOpen(false); onMembers(); }}><FxIcon name="users" size={18} /> Voir les membres</button>
            </div>
          ) : null}
          {panel === "chiffres" ? <Figures group={group.id} /> : null}
          {panel === "reglages" && staff ? <Settings group={group} creator={creator} onSaved={(next) => { onChanged(next); void load(); }} /> : null}
          {panel === "canaux" && rights.has("canaux") ? <ChannelsPanel channels={channels} onSaved={onChannel} /> : null}
          {panel === "roles" && creator ? <RolesPanel group={group.id} roles={roles} onDone={onRoles} /> : null}
          {invites && keeping && panel === "demandes" ? <Requests group={group.id} keeping={keeping} onDone={load} /> : null}
          {invites && keeping && panel === "invitations" ? <Invites me={me} group={group.id} keeping={keeping} onDone={load} /> : null}
          {rights.has("exclure") && keeping && panel === "exclus" ? <Bans group={group.id} keeping={keeping} onDone={load} /> : null}
          {staff && keeping && panel === "journal" ? (
            keeping.log.length === 0 ? <p className="lvs-note">Rien pour l’instant.</p> : (
              <ul className="gd-j">{keeping.log.map((one) => <li key={one.id}><span>{entryText(one)}{one.detail && one.action === "banni" ? ` : ${one.detail}` : ""}</span><time dateTime={one.created_at}>{listTime(one.created_at)}</time></li>)}</ul>
            )
          ) : null}
        </div>
      </Sheet>
    </>
  );
}

function Requests({ group, keeping, onDone }: { group: string; keeping: Keeping; onDone: () => Promise<void> }) {
  const toast = useToast();
  if (keeping.requests.length === 0) return <p className="lvs-note">Personne n’attend de réponse.</p>;
  const answer = (user: string, accept: boolean) => void answerGroupRequest(group, user, accept).then(({ error }) => {
    if (error) toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    return onDone();
  });
  return (
    <ul className="sec-l gd-q">
      {keeping.requests.map((one) => (
        <li key={one.user_id}>
          <Avatar name={one.person?.prenom} handle={one.person?.pseudo} src={one.person?.avatar_url} color={one.person?.avatar_color} px={42} />
          <span><Link href={`/u/${one.person?.pseudo}`}><b>{one.person?.prenom}</b></Link><small>{one.note || `@${one.person?.pseudo}`}</small></span>
          <button type="button" className="ev-b" data-kind="or" onClick={() => answer(one.user_id, true)}>Accepter</button>
          <button type="button" className="ev-b" onClick={() => answer(one.user_id, false)}>Refuser</button>
        </li>
      ))}
    </ul>
  );
}

function Invites({ me, group, keeping, onDone }: { me: string; group: string; keeping: Keeping; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [days, setDays] = useState(7);
  const [shown, setShown] = useState("");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<UserLite[]>([]);
  useEffect(() => {
    const timer = window.setTimeout(() => void (query.trim().length > 1 ? searchPeople(query) : Promise.resolve({ data: [] })).then((res) => setPeople(res.data.slice(0, 5))), 220);
    return () => window.clearTimeout(timer);
  }, [query]);
  return (
    <div className="fm">
      <label>Inviter un membre<input className="cx-in" value={query} placeholder="Prénom ou pseudo" onChange={(e) => setQuery(e.target.value)} /></label>
      <ul className="sec-l">
        {people.map((one) => (
          <li key={one.id}>
            <Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={40} />
            <span><b>{one.prenom}</b><small>@{one.pseudo}</small></span>
            <button type="button" className="ev-b" onClick={() => void inviteMember(group, one.id).then(({ error }) => {
              toast(error ? plainError(error, "Invitation non envoyée") : `Invitation envoyée à ${one.prenom}`, error ? "err" : "ok");
              return onDone();
            })}>Inviter</button>
          </li>
        ))}
      </ul>
      <fieldset className="cx"><legend>Créer un lien valable</legend>
        <div className="pck">{[[1, "1 jour"], [7, "7 jours"], [30, "30 jours"], [0, "Toujours"]].map(([value, label]) => (
          <button key={label} type="button" aria-pressed={days === value} onClick={() => setDays(value as number)}>{label}</button>
        ))}</div>
      </fieldset>
      <button type="button" className="ev-cta" onClick={() => void createInvite(group, me, days, null).then((error) => {
        if (error) toast("Lien non créé, réessaie", "err");
        return onDone();
      })}>Créer un lien</button>
      <ul className="gd-l">
        {keeping.invites.map((one) => (
          <li key={one.id}>
            <span><b>{one.max_uses === 1 ? "Invitation personnelle" : "Lien partagé"}</b><small>{one.uses} arrivée{one.uses > 1 ? "s" : ""}{one.expires_at ? `, jusqu'au ${new Date(one.expires_at).toLocaleDateString("fr", { day: "numeric", month: "short" })}` : ""}</small></span>
            {one.max_uses === 1 ? null : <>
              <button type="button" className="ev-b" aria-label="Copier le lien" onClick={() => void navigator.clipboard.writeText(inviteUrl(one.code)).then(() => toast("Lien copié"), () => toast("Copie impossible", "err"))}><FxIcon name="copy" size={18} /></button>
              <button type="button" className="ev-b" aria-label="Afficher le code à viser" aria-expanded={shown === one.id} onClick={() => setShown(shown === one.id ? "" : one.id)}><FxIcon name="device" size={18} /></button>
            </>}
            <button type="button" className="ev-b" data-kind="out" aria-label="Annuler cette invitation" onClick={() => void dropInvite(one.id).then(onDone)}><FxIcon name="trash" size={18} /></button>
            {shown === one.id ? <div className="shq"><QrCode text={inviteUrl(one.code)} label="Code d’invitation" /></div> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bans({ group, keeping, onDone }: { group: string; keeping: Keeping; onDone: () => Promise<void> }) {
  if (keeping.bans.length === 0) return <p className="lvs-note">Personne n’est exclu. Pour exclure quelqu’un, passe par la liste des membres.</p>;
  return (
    <ul className="sec-l">
      {keeping.bans.map((one) => (
        <li key={one.user_id}>
          <Avatar name={one.person?.prenom} handle={one.person?.pseudo} src={one.person?.avatar_url} color={one.person?.avatar_color} px={40} />
          <span><b>{one.person?.prenom ?? "Compte supprimé"}</b><small>{one.reason || "Sans motif"}</small></span>
          <button type="button" className="ev-b" onClick={() => void unbanMember(group, one.user_id).then(onDone)}>Laisser revenir</button>
        </li>
      ))}
    </ul>
  );
}

function Settings({ group, creator, onSaved }: { group: Group; creator: boolean; onSaved: (next: Partial<Group>) => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ name: group.name, description: group.description ?? "", visibility: (group.visibility ?? "public") as Access, rules: group.rules ?? "" });
  const [busy, setBusy] = useState(false);
  if (!creator) return <p className="lvs-note">Seul le créateur du salon change ses réglages.</p>;
  async function save() {
    setBusy(true);
    const next = { ...values, name: values.name.trim(), description: values.description.trim(), rules: values.rules.trim() };
    const error = await saveGroup(group.id, next);
    setBusy(false);
    if (error) return toast("Réglages non gardés, réessaie", "err");
    toast("Réglages gardés");
    onSaved(next);
  }
  return (
    <div className="fm">
      <label>Nom<input className="cx-in" value={values.name} maxLength={60} onChange={(e) => setValues({ ...values, name: e.target.value })} /></label>
      <label>Description<input className="cx-in" value={values.description} maxLength={200} onChange={(e) => setValues({ ...values, description: e.target.value })} /></label>
      <AccessField value={values.visibility} onChange={(visibility) => setValues({ ...values, visibility })} />
      <label>Règles<textarea className="cx-in" rows={5} maxLength={2000} value={values.rules} onChange={(e) => setValues({ ...values, rules: e.target.value })} /></label>
      <button type="button" className="ev-cta" disabled={busy || !values.name.trim()} onClick={() => void save()}>Enregistrer</button>
    </div>
  );
}

/** Qui peut entrer dans un salon. */
export function AccessField({ value, onChange }: { value: Access; onChange: (next: Access) => void }) {
  return (
    <fieldset className="cx"><legend>Qui peut entrer</legend>
      <div className="pck">{ACCESS.map((one) => <button key={one.id} type="button" aria-pressed={value === one.id} onClick={() => onChange(one.id)}>{one.label}</button>)}</div>
      <p className="lvs-note">{ACCESS.find((one) => one.id === value)?.hint}</p>
    </fieldset>
  );
}

function Figures({ group }: { group: string }) {
  const [stats, setStats] = useState<GroupStats | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void fetchGroupStats(group).then((res) => {
      if (alive) setStats(res.data);
    });
    return () => {
      alive = false;
    };
  }, [group]);
  if (stats === undefined) return <p className="lvs-note" role="status">Calcul…</p>;
  if (!stats) return <p className="lvs-note">L’activité se lit une fois entré dans le salon.</p>;
  const most = Math.max(1, ...stats.days);
  return (
    <div className="fm">
      <dl className="gd-n">
        {[[stats.messages, "messages"], [stats.writers, "personnes ont écrit"], [stats.joined, "arrivées"], [stats.members, "membres"]].map(([n, label]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}
      </dl>
      <section><h3>Messages, 30 derniers jours</h3>
        <div className="gd-g" role="img" aria-label={`${stats.messages} messages en 30 jours, au plus ${Math.max(...stats.days)} en un jour`}>
          {stats.days.map((n, i) => <i key={i} data-none={n === 0 || undefined} style={{ height: `${n ? 8 + (n / most) * 92 : 4}%` }} />)}
        </div>
        <p className="gd-ax"><span>Il y a 30 jours</span><span>Aujourd’hui</span></p>
      </section>
      {stats.channels.length > 0 ? <section><h3>Canaux les plus actifs</h3><ul className="gd-l">{stats.channels.map((one) => <li key={one.name}><span><b># {one.name}</b></span>{one.messages}</li>)}</ul></section> : null}
      {stats.top.length > 0 ? <section><h3>Qui a le plus écrit</h3><ul className="sec-l">{stats.top.map((one) => (
        <li key={one.id}><Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={38} /><span><b>{one.prenom}</b></span>{one.messages}</li>
      ))}</ul></section> : null}
    </div>
  );
}

/** Exclure depuis la liste des membres : la personne ne peut plus revenir. */
export function BanButton({ group, user, name, onDone }: { group: string; user: string; name: string; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <button type="button" className="ev-b" onClick={() => setOpen(true)}>Exclure</button>
      <Sheet stacked open={open} onClose={() => setOpen(false)} title={`Exclure ${name} ?`}
        footer={<button type="button" className="ev-b" data-kind="out" onClick={() => void banMember(group, user, reason).then(({ error }) => {
          if (error) return toast(plainError(error, "Exclusion refusée"), "err");
          setOpen(false);
          toast(`${name} ne peut plus revenir`);
          onDone();
        })}>Exclure du salon</button>}>
        <div className="fm"><p className="lvs-note">Cette personne quitte le salon et ne peut plus y entrer, même avec un lien.</p>
          <label>Motif (vu par l’équipe et la personne)<input className="cx-in" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></label></div>
      </Sheet>
    </>
  );
}
