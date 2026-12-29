"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { FlairTag } from "@/components/communities/FlairTag";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { Go, Switch } from "@/components/messages/Rows";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { plainError } from "@/lib/api/call";
import { fetchCommunityMembers, inviteTo, ROLE_LABEL, type CommunityMemberRow } from "@/lib/communities";
import { banMember, giveCommunity, removeMember, setContentManager, setRole } from "@/lib/communities-team";
import { focusOnMount } from "@/lib/focus-on-mount";
import { fold } from "@/lib/fold";
import { searchPeople } from "@/lib/search";
import type { UserLite } from "@/lib/types";
import { listTime } from "@/lib/utils";

export const BAN_DAYS: [number | null, string][] = [[1, "1 jour"], [7, "7 jours"], [30, "30 jours"], [null, "Toujours"]];

/** Les membres : les chercher, les inviter, et pour l'équipe, leur rôle. */
export function People({ api, me, onClose }: { api: CommunityApi; me: string; onClose: () => void }) {
  const toast = useToast();
  const { place, staff, owner } = api;
  const [members, setMembers] = useState<CommunityMemberRow[] | null>(null);
  const [words, setWords] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const id = place?.id;
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void fetchCommunityMembers(id).then((rows) => { if (alive) setMembers(rows); });
    return () => { alive = false; };
  }, [id]);
  if (!place) return null;
  const word = fold(words.trim());
  const shown = (members ?? []).filter((one) => !word || fold(`${one.user?.prenom} ${one.user?.pseudo} ${one.flair?.name ?? ""}`).includes(word));
  const one = members?.find((row) => row.user_id === open) ?? null;
  const refresh = async () => { setMembers(await fetchCommunityMembers(place.id)); await api.reloadParts(); };

  return (
    <Sheet open onClose={onClose} title={inviting ? "Inviter" : one ? one.user?.prenom ?? "Compte supprimé" : `${place.member_count} membre${place.member_count > 1 ? "s" : ""}`}>
      {inviting ? <div className="ms-view" key="inviter"><Back label="Membres" onClick={() => setInviting(false)} /><Invite place={place.id} members={new Set(members?.map((row) => row.user_id))} onDone={(name) => toast(`Invitation envoyée à ${name}`)} /></div>
        : one ? <div className="ms-view" key={one.user_id}><Back label="Membres" onClick={() => setOpen(null)} /><MemberTools member={one} api={api} owner={owner} me={me} onDone={async () => { setOpen(null); await refresh(); }} onGiven={async () => { onClose(); await api.reload(); }} /></div>
          : (
            <div className="mb">
              {(members?.length ?? 0) > 8 ? <label className="search ms-pick__q"><FxIcon name="search" size={19} /><input value={words} placeholder="Chercher un membre" aria-label="Chercher un membre" onChange={(e) => setWords(e.target.value)} /></label> : null}
              {api.inside && (staff || place.visibility !== "private") ? <button type="button" className="mb-inv" onClick={() => setInviting(true)}><span aria-hidden="true"><FxIcon name="plus" size={20} /></span>Inviter quelqu&apos;un</button> : null}
              {members === null ? <p className="lvs-note" role="status">Chargement…</p> : null}
              <ul className="cm-mb">
                {shown.map((row) => {
                  const body = <><Avatar name={row.user?.prenom} handle={row.user?.pseudo} src={row.user?.avatar_url} color={row.user?.avatar_color} px={40} /><span><b className="ms-name">{row.user?.prenom ?? "Compte supprimé"}{row.user_id === me ? " (toi)" : ""}</b><small>{row.role === "member" ? `Depuis ${listTime(row.joined_at)}` : ROLE_LABEL[row.role]}</small></span></>;
                  return <li key={row.user_id}>{staff && row.user_id !== me ? <button type="button" className="mb-p" onClick={() => setOpen(row.user_id)}>{body}</button> : <Link className="mb-p" href={`/u/${row.user?.pseudo ?? ""}`}>{body}</Link>}{row.flair ? <FlairTag flair={row.flair} /> : null}</li>;
                })}
              </ul>
              {members && shown.length === 0 ? <p className="lvs-note">Aucun membre à ce nom.</p> : null}
            </div>
          )}
    </Sheet>
  );
}
export function Back({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="ms-back" onClick={onClick}><FxIcon name="back" size={18} />{label}</button>;
}

function Invite({ place, members, onDone }: { place: string; members: Set<string>; onDone: (name: string) => void }) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<UserLite[]>([]);
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => {
    const timer = window.setTimeout(() => void (query.trim().length > 1 ? searchPeople(query) : Promise.resolve({ data: [] })).then((res) => setPeople(res.data.slice(0, 8))), 220);
    return () => window.clearTimeout(timer);
  }, [query]);
  return (
    <div className="fm">
      <label>Qui<input className="cx-in" ref={focusOnMount} value={query} placeholder="Prénom ou pseudo" onChange={(e) => setQuery(e.target.value)} /></label>
      <ul className="sec-l">
        {people.map((one) => (
          <li key={one.id}><Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={40} /><span><b>{one.prenom}</b><small>@{one.pseudo}</small></span>
            <button type="button" className="ev-b" disabled={members.has(one.id) || sent.has(one.id)} onClick={() => void inviteTo(place, one.id).then((error) => { if (error) return toast(plainError(error, "Invitation non envoyée, réessaie"), "err"); setSent((prev) => new Set(prev).add(one.id)); onDone(one.prenom); })}>{members.has(one.id) ? "Membre" : sent.has(one.id) ? "Invité" : "Inviter"}</button></li>
        ))}
      </ul>
    </div>
  );
}

function MemberTools({ member, api, owner, me, onDone, onGiven }: { member: CommunityMemberRow; api: CommunityApi; owner: boolean; me: string; onDone: () => Promise<void>; onGiven: () => Promise<void> }) {
  const toast = useToast();
  const [asking, setAsking] = useState<"" | "exclure" | "donner">("");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState<number | null>(7);
  const [busy, setBusy] = useState(false);
  const place = api.place!;
  const name = member.user?.prenom ?? "ce compte";
  // Un modérateur ne touche ni au créateur ni aux autres modérateurs.
  const may = member.user_id !== me && member.role !== "owner" && (owner || member.role === "member");
  async function run(work: Promise<string | null>, said: string, after = onDone) {
    setBusy(true);
    const error = await work;
    setBusy(false);
    if (error) return toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    toast(said);
    await after();
  }
  return (
    <div className="fm">
      <div className="ms-id"><Avatar name={member.user?.prenom} handle={member.user?.pseudo} src={member.user?.avatar_url} color={member.user?.avatar_color} px={76} /><b>{name}</b><span>{ROLE_LABEL[member.role]}</span>{member.flair ? <FlairTag flair={member.flair} /> : null}</div>
      {asking === "exclure" ? (
        <>
          <label>Raison, que {name} verra<input className="cx-in" value={reason} maxLength={300} placeholder="Facultatif" onChange={(e) => setReason(e.target.value)} /></label>
          <fieldset className="cx"><legend>Pendant</legend><div className="pck">{BAN_DAYS.map(([value, label]) => <button key={label} type="button" aria-pressed={days === value} onClick={() => setDays(value)}>{label}</button>)}</div></fieldset>
          <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(banMember(place.id, member.user_id, reason.trim(), days), `${name} n'a plus accès à ${place.name}`)}>Exclure {name}</button>
        </>
      ) : asking === "donner" ? (
        <><p className="lvs-note">{name} devient le créateur de {place.name}. Tu restes dans l&apos;équipe de modération.</p><button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(giveCommunity(place.id, member.user_id), `${place.name} est à ${name}`, onGiven)}>Donner la communauté à {name}</button></>
      ) : (
        <div className="ms-gos">
          <Link className="ms-go" href={`/u/${member.user?.pseudo ?? ""}`}><FxIcon name="user" size={20} /><span><b>Voir le profil</b></span><FxIcon name="chev" size={18} /></Link>
          {owner && member.role !== "owner" ? (
            <Switch
              label="Peut gérer le règlement"
              say="Autorise aussi la gestion des étiquettes et des guides. Ne donne pas les droits de modération."
              on={Boolean(member.can_manage_content)}
              disabled={busy}
              onChange={(enabled) => void run(
                setContentManager(place.id, member.user_id, enabled),
                enabled ? "Permission de gestion du contenu accordée" : "Permission de gestion du contenu retirée",
              )}
            />
          ) : null}
          {may && owner ? <Go icon="shield" label={member.role === "moderator" ? "Retirer de la modération" : "Nommer à la modération"} say={member.role === "moderator" ? undefined : "Relire, retirer, exclure et régler la communauté"} onClick={() => void run(setRole(place.id, member.user_id, member.role === "moderator" ? "member" : "moderator"), member.role === "moderator" ? `${name} est redevenu membre` : `${name} rejoint la modération`)} /> : null}
          {may && owner ? <Go icon="crown" label="Donner la communauté" onClick={() => setAsking("donner")} /> : null}
          {may ? <Go danger icon="logout" label="Retirer de la communauté" say={place.visibility === "private" ? undefined : "Rien n'empêche de revenir ensuite"} onClick={() => void run(removeMember(place.id, member.user_id), `${name} n'est plus membre`)} /> : null}
          {may ? <Go danger icon="shield" label="Exclure" say="Ni lire une communauté privée, ni publier, ni commenter" onClick={() => setAsking("exclure")} /> : null}
        </div>
      )}
    </div>
  );
}
