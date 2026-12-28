"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { QrCode } from "@/components/QrCode";
import { useToast } from "@/components/Toast";
import { plainError } from "@/lib/api/call";
import { ACCESS, answerGroupRequest, createInvite, dropInvite, entryText, fetchGroupStats, inviteMember, inviteUrl, unbanMember, type Access, type GroupStats, type Keeping } from "@/lib/groups/admin";
import { searchPeople } from "@/lib/search";
import type { UserLite } from "@/lib/types";
import { listTime } from "@/lib/utils";

/** Qui attend une réponse pour entrer. */
export function Requests({ group, keeping, onDone }: { group: string; keeping: Keeping; onDone: () => Promise<void> }) {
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

/** Inviter une personne, ou créer un lien. */
export function Invites({ me, group, keeping, onDone }: { me: string; group: string; keeping: Keeping; onDone: () => Promise<void> }) {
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

export function Bans({ group, keeping, onDone }: { group: string; keeping: Keeping; onDone: () => Promise<void> }) {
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

/** Qui peut entrer dans un salon. */
export function AccessField({ value, onChange }: { value: Access; onChange: (next: Access) => void }) {
  return (
    <fieldset className="cx"><legend>Qui peut entrer</legend>
      <div className="pck">{ACCESS.map((one) => <button key={one.id} type="button" aria-pressed={value === one.id} onClick={() => onChange(one.id)}>{one.label}</button>)}</div>
      <p className="lvs-note">{ACCESS.find((one) => one.id === value)?.hint}</p>
    </fieldset>
  );
}

/** Trente jours du salon en quelques nombres. */
export function Figures({ group }: { group: string }) {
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

/** Ce que l'équipe a fait, du plus récent au plus ancien. */
export function Journal({ keeping }: { keeping: Keeping }) {
  if (keeping.log.length === 0) return <p className="lvs-note">Rien pour l’instant.</p>;
  return <ul className="gd-j">{keeping.log.map((one) => <li key={one.id}><span>{entryText(one)}{one.detail && one.action === "banni" ? ` : ${one.detail}` : ""}</span><time dateTime={one.created_at}>{listTime(one.created_at)}</time></li>)}</ul>;
}
