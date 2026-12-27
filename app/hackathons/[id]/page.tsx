"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SubmitForm, TeamForm } from "@/components/hackathon/TeamSheets";
import { ShareSheet } from "@/components/ShareSheet";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { plainError } from "@/lib/api/call";
import { awardTeam, dropTeam, fetchHackathon, joinTeam, leaveTeam, RANKS, setTeamOpen, stageOf, type Hackathon, type Team } from "@/lib/hackathons";
import { toneFor } from "@/lib/ui/tone";

const at = (iso: string) => new Date(iso).toLocaleString("fr", { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const WAIT = { avant: "Commence", pendant: "En cours, se termine", fini: "Terminé" };

export default function HackathonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const { profile } = useSession();
  const me = profile?.id;
  const [data, setData] = useState<{ event: Hackathon; teams: Team[] } | null | undefined>(undefined);
  const [panel, setPanel] = useState<"" | "equipe" | "rendre" | "partager" | "dissoudre">("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setData(await fetchHackathon(id)), [id]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (data === undefined) return <AppShell title="Hackathon"><Loading label="Chargement du hackathon" /></AppShell>;
  if (data === null) return <AppShell title="Hackathon"><EmptyState title="Hackathon introuvable" art="loupe" action={<Link href="/hackathons" className="btn soft">Voir les hackathons</Link>} /></AppShell>;
  const { event, teams } = data;
  const stage = stageOf(event);
  const mine = teams.find((one) => one.members.some((person) => person.id === me));
  const host = event.host_id === me;
  const tone = toneFor(event.id);

  async function act(run: Promise<string | null>, said: string) {
    setBusy(true);
    const error = await run;
    setBusy(false);
    if (error) return toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    toast(said);
    setPanel("");
    await load();
  }
  const done = (said: string) => { setPanel(""); toast(said); void load(); };
  return (
    <AppShell title={event.title}>
      <article className="ofd">
        <header style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
          <span>{WAIT[stage]}{stage === "fini" ? "" : ` ${at(stage === "avant" ? event.starts_at : event.ends_at)}`}</span>
          <h1 className="disp">{event.title}</h1>
          <p>{event.place || "En ligne"}</p>
        </header>
        <ul className="ofd-f">
          <li><FxIcon name="cal" size={19} /> {at(event.starts_at)}, jusqu’au {at(event.ends_at)}</li>
          {event.url ? <li><FxIcon name="link" size={19} /><a href={event.url} target="_blank" rel="noopener noreferrer">{event.url.replace("https://", "")}</a></li> : null}
          {event.host ? <li><Avatar name={event.host.prenom} handle={event.host.pseudo} src={event.host.avatar_url} color={event.host.avatar_color} px={24} /><Link href={`/u/${event.host.pseudo}`}>Organisé par {event.host.prenom}</Link></li> : null}
        </ul>
        {event.description ? <p className="ofd-t">{event.description}</p> : null}
        <div className="pg-top">
          {!mine && stage !== "fini" ? <button type="button" className="btn pri" onClick={() => setPanel("equipe")}><FxIcon name="plus" size={18} /> Créer une équipe</button> : null}
          {mine && mine.owner_id === me && stage === "pendant" ? <button type="button" className="btn pri" onClick={() => setPanel("rendre")}><FxIcon name="send" size={18} /> {mine.submitted_at ? "Rendre à nouveau" : "Rendre notre projet"}</button> : null}
          <button type="button" className="btn soft" onClick={() => setPanel("partager")}><FxIcon name="share" size={18} /> Partager</button>
        </div>
        <section className="tms">
          <h2 className="disp">{teams.length === 0 ? "Pas encore d’équipe" : `${teams.length} équipe${teams.length > 1 ? "s" : ""}`}</h2>
          <ul className="casc">
            {teams.map((team) => {
              const free = team.seats - team.members.length;
              const own = team.owner_id === me;
              return (
                <li key={team.id} data-rank={team.rank ?? undefined}>
                  <div className="tms-h"><b>{team.name}</b>{team.rank ? <span><FxIcon name="trophy" size={17} /> {RANKS[team.rank]}</span> : team.submitted_at ? <span><FxIcon name="check" size={17} /> Rendu</span> : null}</div>
                  {team.pitch ? <p>{team.pitch}</p> : null}
                  <ul className="tms-m">{team.members.map((one) => <li key={one.id}><Link href={`/u/${one.pseudo}`}><Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={30} /> {one.id === me ? "Toi" : one.prenom}</Link></li>)}</ul>
                  {stage !== "fini" ? <small>{!team.open || free <= 0 ? "Équipe complète" : `${free} place${free > 1 ? "s" : ""} libre${free > 1 ? "s" : ""}`}</small> : null}
                  <div className="sec-b">
                    {team.project ? <Link className="ev-b" href={`/projects/${team.project.id}`}><FxIcon name="fork" size={17} /> {team.project.name}</Link> : null}
                    {team.demo_url ? <a className="ev-b" href={team.demo_url} target="_blank" rel="noopener noreferrer nofollow"><FxIcon name="link" size={17} /> Voir la démo</a> : null}
                    {!mine && team.open && free > 0 && stage !== "fini" ? <button type="button" className="ev-b" data-kind="or" disabled={busy} onClick={() => void act(joinTeam(team.id), `Tu es dans ${team.name}`)}>Rejoindre</button> : null}
                    {team === mine && !own && me ? <button type="button" className="ev-b" disabled={busy} onClick={() => void act(leaveTeam(team.id, me), "Équipe quittée")}>Quitter</button> : null}
                    {own && stage !== "fini" ? <button type="button" className="ev-b" disabled={busy} onClick={() => void act(setTeamOpen(team.id, !team.open), team.open ? "Plus personne ne peut entrer" : "L’équipe est ouverte")}>{team.open ? "Fermer l’équipe" : "Ouvrir l’équipe"}</button> : null}
                    {own && !team.submitted_at ? <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => setPanel("dissoudre")}>Dissoudre</button> : null}
                    {host && team.submitted_at && stage !== "avant" ? (
                      <select className="cx-in tms-a" aria-label={`Classer ${team.name}`} value={team.rank ?? 0} disabled={busy} onChange={(e) => void act(awardTeam(team.id, Number(e.target.value)), "Classement gardé")}>
                        <option value={0}>Sans rang</option>{[1, 2, 3].map((n) => <option key={n} value={n}>{RANKS[n]}</option>)}
                      </select>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </article>
      {panel === "equipe" && me ? <TeamForm me={me} event={event.id} onClose={() => setPanel("")} onDone={() => done("Équipe créée")} /> : null}
      {panel === "rendre" && me && mine ? <SubmitForm me={me} team={mine} onClose={() => setPanel("")} onDone={() => done("Projet rendu")} /> : null}
      <Sheet open={panel === "dissoudre"} onClose={() => setPanel("")} title="Dissoudre l’équipe ?" footer={<button type="button" className="ev-cta" disabled={busy} onClick={() => mine && void act(dropTeam(mine.id), "Équipe dissoute")}>Dissoudre l’équipe</button>}>
        <p className="lvs-note">Ses membres redeviennent libres d’en rejoindre une autre.</p>
      </Sheet>
      <ShareSheet open={panel === "partager"} onClose={() => setPanel("")} url={typeof window === "undefined" ? "" : `${window.location.origin}/hackathons/${event.id}`} title={event.title} qr />
    </AppShell>
  );
}
