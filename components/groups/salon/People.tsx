"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { titleOfFellow } from "@/components/groups/salon/Room";
import type { Fellow, SalonApi } from "@/components/groups/salon/useSalon";
import { ProtectionMenu } from "@/components/ProtectionMenu";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { plainError } from "@/lib/api/call";
import { fold } from "@/lib/fold";
import { focusOnMount } from "@/lib/focus-on-mount";
import { banMember } from "@/lib/groups/admin";
import { removeMember, setMemberRole } from "@/lib/groups/members";
import { giveSalon, setNickname, silence } from "@/lib/groups/salon";
import { fetchSeen, isOnline, seenLabel, type Seen } from "@/lib/privacy";
import type { GroupRole } from "@/lib/types";
import { badgeFor, xpOf } from "@/lib/verification";

const SEEN_EVERY = 60_000;

/** Les membres : l'équipe, les rôles mis à part, puis qui est là. */
export function MemberList({ salon, me, onPerson, onInvite }: { salon: SalonApi; me: string; onPerson: (id: string) => void; onInvite?: () => void }) {
  const [words, setWords] = useState("");
  const [seen, setSeen] = useState<Seen>({});
  const crowd = useMemo(() => [...salon.people.keys()].slice(0, 200).join(","), [salon.people]);
  useEffect(() => {
    if (!crowd) return;
    let alive = true;
    const load = () => { if (document.visibilityState === "visible") void fetchSeen(crowd.split(",")).then((next) => { if (alive) setSeen(next); }); };
    load();
    const timer = setInterval(load, SEEN_EVERY);
    return () => { alive = false; clearInterval(timer); };
  }, [crowd]);

  const word = fold(words.trim());
  const shown = [...salon.people.values()].filter((one) => !word || fold(`${one.name} ${one.prenom} ${one.pseudo}`).includes(word)).sort((a, b) => a.name.localeCompare(b.name));
  const on = (one: Fellow) => one.id === me || isOnline(seen[one.id]);
  const team = shown.filter((one) => one.role !== "member").sort((a) => (a.role === "owner" ? -1 : 1));
  const apart = salon.roles.filter((role) => role.shown).map((role) => ({ role, list: shown.filter((one) => one.role === "member" && one.roleId === role.id) }));
  const placed = new Set([...team, ...apart.flatMap((one) => one.list)].map((one) => one.id));
  const rest = shown.filter((one) => !placed.has(one.id));
  const blocks = [
    { title: "Équipe", list: team },
    ...apart.map((one) => ({ title: one.role.name, list: one.list })),
    { title: "En ligne", list: rest.filter(on) },
    { title: "Hors ligne", list: rest.filter((one) => !on(one)) },
  ].filter((one) => one.list.length > 0);

  return (
    <div className="mb">
      {salon.people.size > 8 ? <label className="search ms-pick__q"><FxIcon name="search" size={19} /><input value={words} placeholder="Chercher un membre" aria-label="Chercher un membre" onChange={(e) => setWords(e.target.value)} /></label> : null}
      {onInvite ? <button type="button" className="mb-inv" onClick={onInvite}><span aria-hidden="true"><FxIcon name="plus" size={20} /></span>Inviter quelqu&apos;un</button> : null}
      {blocks.map((block) => (
        <section key={block.title}>
          <h3>{block.title}<span>{block.list.length}</span></h3>
          <ul>
            {block.list.map((one) => (
              <li key={one.id}>
                <button type="button" className="mb-p" data-off={!on(one) || undefined} onClick={() => onPerson(one.id)}>
                  <span className="ms-ava" data-on={on(one)} style={{ "--s": "36px" } as React.CSSProperties}><Avatar name={one.prenom} handle={one.pseudo} color={one.color} src={one.photo} px={36} /></span>
                  <span><b className="ms-name" data-tone={one.tone || undefined}>{one.name}</b>{one.row.quiet_until && Date.parse(one.row.quiet_until) > Date.now() ? <small>Sans la parole</small> : one.role === "owner" ? <small>Créateur</small> : null}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {word && shown.length === 0 ? <p className="lvs-note">Personne ne correspond.</p> : null}
    </div>
  );
}

const SILENCES = [
  { minutes: 10, label: "10 min" },
  { minutes: 60, label: "1 h" },
  { minutes: 1440, label: "1 jour" },
  { minutes: 10_080, label: "1 semaine" },
];
type View = "" | "surnom" | "role" | "silence" | "sortir" | "donner";

/** Une personne du salon : qui elle est ici, et ce que je peux faire. */
export function PersonSheet({ salon, me, id, onClose }: { salon: SalonApi; me: string; id: string; onClose: () => void }) {
  const toast = useToast();
  const one = salon.people.get(id);
  const [view, setView] = useState<View>("");
  const [name, setName] = useState(one?.row.nickname ?? "");
  const [reason, setReason] = useState("");
  const [forever, setForever] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const [seen, setSeen] = useState<string | undefined>();
  useEffect(() => {
    let alive = true;
    void fetchSeen([id]).then((next) => { if (alive) setSeen(next[id]); });
    return () => { alive = false; };
  }, [id]);
  if (!one) return <Sheet open onClose={onClose} title="Ancien membre"><p className="lvs-note">Cette personne n&apos;est plus dans le salon. Ses messages restent.</p></Sheet>;

  const self = id === me;
  const title = titleOfFellow(one, salon);
  const quiet = one.row.quiet_until && Date.parse(one.row.quiet_until) > now;
  // Comme la base : on ne sanctionne ni l'équipe, ni quelqu'un qui peut sanctionner.
  const guards = one.role !== "member" || (salon.roles.find((role) => role.id === one.roleId)?.rights.includes("exclure") ?? false);
  const reach = !self && salon.rights.has("exclure") && !guards;
  const demote = !self && salon.creator;
  async function run(work: Promise<string | null | { error: string | null }>, said: string, close = true) {
    setBusy(true);
    const result = await work;
    setBusy(false);
    const error = typeof result === "string" || result === null ? result : result.error;
    if (error) return toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    toast(said);
    await salon.reloadPeople();
    if (close) onClose(); else setView("");
  }
  const back = <button type="button" className="ms-back" onClick={() => setView("")}><FxIcon name="back" size={18} />{one.name}</button>;
  const setRole = (role: GroupRole, roleId: string | null, said: string) => void run(setMemberRole(salon.id, id, role, roleId), said, false);

  return (
    <Sheet open onClose={onClose} title={view === "surnom" ? "Surnom" : view === "role" ? "Rôle" : view === "silence" ? "Couper la parole" : view === "sortir" ? "Retirer du salon" : view === "donner" ? "Donner le salon" : one.name}>
      {view === "" ? (
        <>
          <div className="ms-id">
            <span className="ms-ava" data-on={isOnline(seen)} style={{ "--s": "88px" } as React.CSSProperties}><Avatar name={one.prenom} handle={one.pseudo} color={one.color} src={one.photo} px={88} /></span>
            <b>{one.name}{one.row.user && (one.row.user.verified || one.row.user.is_admin) ? <> <VerifiedBadge tier={badgeFor(one.row.user, xpOf(one.row.user))} /></> : null}</b>
            <span>{one.name !== one.prenom ? `${one.prenom}, ` : ""}@{one.pseudo}</span>
            {title ? <em className="gm-tag" data-tone={one.tone || undefined}>{title}</em> : null}
            <span>{seenLabel(seen) ? <>{seenLabel(seen)!.charAt(0).toUpperCase() + seenLabel(seen)!.slice(1)}<br /></> : null}Dans le salon depuis le {new Date(one.row.joined_at).toLocaleDateString("fr", { day: "numeric", month: "long", year: "numeric" })}</span>
            {quiet ? <p className="lvs-note">Sans la parole jusqu&apos;au {new Date(one.row.quiet_until!).toLocaleString("fr", { weekday: "short", hour: "2-digit", minute: "2-digit" })}.</p> : null}
          </div>
          <div className="dm-acts">
            <Link href={`/u/${one.pseudo}`}><FxIcon name="user" size={20} /> Voir le profil</Link>
            {self ? null : <Link href={`/messages?to=${encodeURIComponent(one.pseudo)}`}><FxIcon name="msg" size={20} /> Écrire en privé</Link>}
            {self || salon.staff ? <button type="button" onClick={() => setView("surnom")}><FxIcon name="edit" size={20} /> {self ? "Changer mon nom ici" : "Donner un surnom"}</button> : null}
            {demote ? <button type="button" onClick={() => setView("role")}><FxIcon name="crown" size={20} /> Changer son rôle</button> : null}
            {reach ? quiet ? <button type="button" disabled={busy} onClick={() => void run(silence(salon.id, id, 0), "La parole est rendue")}><FxIcon name="mic" size={20} /> Rendre la parole</button> : <button type="button" onClick={() => setView("silence")}><FxIcon name="micoff" size={20} /> Couper la parole</button> : null}
            {demote ? <button type="button" onClick={() => setView("donner")}><FxIcon name="crown" size={20} /> Lui donner le salon</button> : null}
            {self ? null : <ProtectionMenu targetId={id} targetPseudo={one.pseudo} />}
            {reach || (demote && one.role !== "owner") ? <button type="button" className="dm-del" onClick={() => setView("sortir")}><FxIcon name="logout" size={20} /> Retirer du salon</button> : null}
          </div>
        </>
      ) : null}
      {view === "surnom" ? (
        <form className="fm ms-view" onSubmit={(e) => { e.preventDefault(); void run(setNickname(salon.id, id, name.trim()), name.trim() ? "Nom changé" : "Prénom remis", false); }}>
          {back}
          <label>{self ? "Ton nom dans ce salon" : "Son nom dans ce salon"}<input ref={focusOnMount} className="cx-in" value={name} maxLength={32} placeholder={one.prenom} onChange={(e) => setName(e.target.value)} /></label>
          <p className="lvs-note">Vide, c&apos;est le prénom qui s&apos;affiche. Les anciens messages gardent le nom du moment.</p>
          <button type="submit" className="ev-cta" disabled={busy}>Enregistrer</button>
        </form>
      ) : null}
      {view === "role" ? (
        <div className="fm ms-view">
          {back}
          <div className="ms-choices" role="group" aria-label="Rôle">
            {[{ id: "", label: "Membre", say: "Écrit et réagit, sans pouvoir sur le salon.", role: "member" as const }, ...salon.roles.map((role) => ({ id: role.id, label: role.name, say: role.rights.length === 0 ? "Un titre, sans droit de plus." : `${role.rights.length} droit${role.rights.length > 1 ? "s" : ""}`, role: "member" as const })), { id: "moderator", label: "Modérateur", say: "Tient les canaux, les membres et les messages.", role: "moderator" as const }].map((choice) => {
              const checked = choice.role === "moderator" ? one.role === "moderator" : one.role === "member" && (one.roleId ?? "") === choice.id;
              return <label key={choice.id || "membre"}><input type="radio" name="role" disabled={busy} checked={checked} onChange={() => setRole(choice.role, choice.role === "moderator" ? null : choice.id || null, `${one.name} : ${choice.label}`)} /><span><b>{choice.label}</b><small>{choice.say}</small></span><i className="ms-tick"><FxIcon name="check" size={15} /></i></label>;
            })}
          </div>
        </div>
      ) : null}
      {view === "silence" ? (
        <div className="fm ms-view">
          {back}
          <p className="lvs-note">{one.name} pourra lire et réagir, sans écrire.</p>
          <div className="pck">{SILENCES.map((choice) => <button key={choice.minutes} type="button" disabled={busy} onClick={() => void run(silence(salon.id, id, choice.minutes), `${one.name} n'écrit plus pendant ${choice.label}`)}>{choice.label}</button>)}</div>
        </div>
      ) : null}
      {view === "sortir" ? (
        <div className="fm ms-view">
          {back}
          <label className="ms-switch"><span><b>Empêcher de revenir</b><small>Même avec un lien d&apos;invitation.</small></span><input type="checkbox" role="switch" checked={forever} onChange={(e) => setForever(e.target.checked)} /></label>
          {forever ? <label>Motif, vu par l&apos;équipe et la personne<input className="cx-in" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></label> : null}
          <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(forever ? banMember(salon.id, id, reason.trim()).then(({ error }) => error) : removeMember(salon.id, id), forever ? `${one.name} ne peut plus revenir` : `${one.name} n'est plus dans le salon`)}>Retirer {one.name}</button>
        </div>
      ) : null}
      {view === "donner" ? (
        <div className="fm ms-view">
          {back}
          <p className="lvs-note">{one.name} pourra tout changer, et toi tu deviens modérateur. Tu ne pourras pas reprendre le salon sans son accord.</p>
          <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(giveSalon(salon.id, id).then((error) => { if (!error) salon.change({ created_by: id }); return error; }), `Le salon est à ${one.name}`)}>Donner le salon à {one.name}</button>
        </div>
      ) : null}
    </Sheet>
  );
}
