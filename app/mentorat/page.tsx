"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { plainError } from "@/lib/api/call";
import { answerMentor, askMentor, dropMentorRequest, fetchMentoring, MORE_TOPICS, REQUEST_STATES, saveMentor, stopMentoring, type Mentor, type MentorRequest } from "@/lib/mentoring";
import { LANGAGES } from "@/lib/types";

type View = "mentors" | "demandes";
type Data = { mentors: Mentor[]; requests: MentorRequest[]; error: string | null };

export default function MentoringPage() {
  const toast = useToast();
  const { profile } = useSession();
  const me = profile?.id;
  const [data, setData] = useState<Data | null>(null);
  const [view, setView] = useState<View>("mentors");
  const [topic, setTopic] = useState("");
  const [asking, setAsking] = useState<Mentor | null>(null);
  const [goal, setGoal] = useState("");
  const [offering, setOffering] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (me) setData(await fetchMentoring(me));
  }, [me]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- vue demandée par l'adresse (notification)
    if (new URLSearchParams(window.location.search).get("vue") === "demandes") setView("demandes");
  }, []);

  const mine = data?.mentors.find((one) => one.user_id === me) ?? null;
  const topics = useMemo(() => [...new Set((data?.mentors ?? []).filter((one) => one.open).flatMap((one) => one.topics))].slice(0, 14), [data]);
  const busyWith = (mentor: string) => data?.requests.find((one) => one.mentor_id === mentor && (one.state === "attente" || one.state === "acceptee"));
  const waiting = data?.requests.filter((one) => one.mentor_id === me && one.state === "attente").length ?? 0;
  const mentors = (data?.mentors ?? []).filter((one) => one.open && one.user_id !== me && one.person && (!topic || one.topics.includes(topic)));

  async function act(run: Promise<string | null>, said: string) {
    setBusy(true);
    const error = await run;
    setBusy(false);
    if (error) return toast(plainError(error, "Ça n'a pas marché, réessaie"), "err");
    toast(said);
    setAsking(null);
    setOffering(false);
    setGoal("");
    await load();
  }
  return (
    <AppShell title="Mentorat">
      <div className="rk-f">
        <div className="cx-seg" role="group" aria-label="Vue">
          <SlideMark on={view} />
          <button type="button" aria-pressed={view === "mentors"} onClick={() => setView("mentors")}>Mentors</button>
          <button type="button" aria-pressed={view === "demandes"} onClick={() => setView("demandes")}>Mes demandes{waiting ? ` (${waiting})` : ""}</button>
        </div>
      </div>
      {!data ? <Loading label="Chargement" /> : data.error ? (
        <EmptyState title="Mentorat indisponible" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => void load()}>Réessayer</button>} />
      ) : view === "mentors" ? (
        <>
          <div className="mtr-me">
            <div><b>{mine ? (mine.open ? "Tu accompagnes des membres" : "Tu es en pause") : "Tu peux aider quelqu’un ?"}</b><p>{mine ? `${mine.topics.join(", ")}. ${mine.seats} place${mine.seats > 1 ? "s" : ""}.` : "Choisis tes sujets et le nombre de personnes que tu peux suivre."}</p></div>
            <button type="button" className="btn" onClick={() => setOffering(true)}>{mine ? "Modifier" : "Devenir mentor"}</button>
          </div>
          {topics.length > 1 ? <div className="svs" role="group" aria-label="Sujet">{topics.map((one) => <button key={one} type="button" className={`chip${topic === one ? " on" : ""}`} aria-pressed={topic === one} onClick={() => setTopic(topic === one ? "" : one)}>{one}</button>)}</div> : null}
          {mentors.length === 0 ? <EmptyState title="Aucun mentor disponible" art="dort" hint={topic ? `Personne pour « ${topic} » en ce moment.` : "Les membres qui proposent leur aide arrivent ici."} /> : (
            <ul className="mtr casc">
              {mentors.map((one) => {
                const state = busyWith(one.user_id)?.state;
                return (
                  <li key={one.user_id}>
                    <div><Avatar name={one.person!.prenom} handle={one.person!.pseudo} src={one.person!.avatar_url} color={one.person!.avatar_color} px={54} /><span><Link href={`/u/${one.person!.pseudo}`}><b>{one.person!.prenom}</b></Link><small>{[one.person!.filiere, one.person!.niveau].filter(Boolean).join(", ")}</small></span></div>
                    <p className="mtr-t">{one.topics.join(", ")}</p>
                    {one.about ? <p>{one.about}</p> : null}
                    {state ? <span className="ofd-s" data-state={state === "acceptee" ? "retenue" : undefined}>{REQUEST_STATES[state]}</span> : <button type="button" className="btn pri" onClick={() => setAsking(one)}>Demander de l’aide</button>}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : data.requests.length === 0 ? <EmptyState title="Aucune demande" art="coucou" hint="Celles que tu envoies et celles que tu reçois arrivent ici." /> : (
        <ul className="mtr casc">
          {data.requests.map((one) => {
            const received = one.mentor_id === me;
            const other = received ? one.mentee : one.mentor;
            return (
              <li key={one.id}>
                <div><Avatar name={other?.prenom} handle={other?.pseudo} src={other?.avatar_url} color={other?.avatar_color} px={46} /><span><Link href={`/u/${other?.pseudo}`}><b>{other?.prenom}</b></Link><small>{received ? "te demande de l’aide" : "à qui tu as demandé"}</small></span><small className="mtr-s">{REQUEST_STATES[one.state]}</small></div>
                <p>{one.goal}</p>
                <div className="sec-b">
                  {received && one.state === "attente" ? <>
                    <button type="button" className="ev-b" data-kind="or" disabled={busy} onClick={() => void act(answerMentor(one.id, "acceptee"), "Demande acceptée")}>Accepter</button>
                    <button type="button" className="ev-b" disabled={busy} onClick={() => void act(answerMentor(one.id, "refusee"), "Réponse envoyée")}>Refuser</button>
                  </> : null}
                  {!received && one.state === "attente" ? <button type="button" className="ev-b" disabled={busy} onClick={() => void act(dropMentorRequest(one.id), "Demande retirée")}>Retirer ma demande</button> : null}
                  {one.state === "acceptee" && other ? <>
                    <Link className="ev-b" data-kind="or" href={`/messages?to=${other.pseudo}`}><FxIcon name="msg" size={17} /> Écrire</Link>
                    <button type="button" className="ev-b" disabled={busy} onClick={() => void act(answerMentor(one.id, "terminee"), "Accompagnement terminé")}>Terminer</button>
                  </> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={asking !== null} onClose={() => setAsking(null)} title={`Demander à ${asking?.person?.prenom ?? ""}`} footer={<button type="button" className="ev-cta" disabled={busy || goal.trim().length < 10} onClick={() => asking && me && void act(askMentor(asking.user_id, me, goal), "Demande envoyée")}>Envoyer</button>}>
        <div className="fm"><label>Ce que tu veux réussir<textarea className="cx-in" rows={5} maxLength={600} value={goal} placeholder="Où tu en es, ce qui te bloque, ce que tu voudrais savoir faire" onChange={(e) => setGoal(e.target.value)} /></label></div>
      </Sheet>
      {offering && me ? <OfferHelp me={me} mentor={mine} busy={busy} onClose={() => setOffering(false)} act={act} /> : null}
    </AppShell>
  );
}

function OfferHelp({ me, mentor, busy, onClose, act }: { me: string; mentor: Mentor | null; busy: boolean; onClose: () => void; act: (run: Promise<string | null>, said: string) => Promise<void> }) {
  const [values, setValues] = useState({ topics: mentor?.topics ?? [], about: mentor?.about ?? "", seats: mentor?.seats ?? 2, open: mentor?.open ?? true });
  const flip = (one: string) => setValues((prev) => ({ ...prev, topics: prev.topics.includes(one) ? prev.topics.filter((was) => was !== one) : [...prev.topics, one].slice(0, 8) }));
  return (
    <Sheet open onClose={onClose} title={mentor ? "Ton aide" : "Devenir mentor"} footer={<button type="button" className="ev-cta" disabled={busy || values.topics.length === 0} onClick={() => void act(saveMentor(me, Boolean(mentor), values), "C’est enregistré")}>Enregistrer</button>}>
      <div className="fm">
        <fieldset className="cx"><legend>Tes sujets, huit au plus</legend><div className="pck">{[...MORE_TOPICS, ...LANGAGES].map((one) => <button key={one} type="button" aria-pressed={values.topics.includes(one)} onClick={() => flip(one)}>{one}</button>)}</div></fieldset>
        <label>Comment tu peux aider (facultatif)<textarea className="cx-in" rows={4} maxLength={600} value={values.about} onChange={(e) => setValues({ ...values, about: e.target.value })} /></label>
        <label>Personnes en même temps<select className="cx-in" value={values.seats} onChange={(e) => setValues({ ...values, seats: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 8, 10].map((n) => <option key={n}>{n}</option>)}</select></label>
        {mentor ? <>
          <label className="skc-check"><input type="checkbox" checked={values.open} onChange={(e) => setValues({ ...values, open: e.target.checked })} /><span>J’accepte de nouvelles demandes</span></label>
          <button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void act(stopMentoring(me), "Tu n’es plus dans la liste")}>Ne plus être mentor</button>
        </> : null}
      </div>
    </Sheet>
  );
}
