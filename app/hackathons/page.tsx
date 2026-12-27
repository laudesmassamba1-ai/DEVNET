"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, Loading } from "@/components/Avatar";
import { NewEventSheet } from "@/components/agenda/NewEventSheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { fetchHackathons, stageOf, type Hackathon, type Stage } from "@/lib/hackathons";
import { toneFor } from "@/lib/ui/tone";

const GROUPS: [Stage, string][] = [["pendant", "En ce moment"], ["avant", "À venir"], ["fini", "Terminés"]];
const span = (event: Hackathon) => {
  const [from, to] = [new Date(event.starts_at), new Date(event.ends_at)];
  const day = (date: Date) => date.toLocaleDateString("fr", { day: "numeric", month: "long" });
  return day(from) === day(to) ? day(from) : `${day(from)} au ${day(to)}`;
};

export default function HackathonsPage() {
  const toast = useToast();
  const { profile } = useSession();
  const [data, setData] = useState<{ events: Hackathon[]; error: string | null } | null>(null);
  const [writing, setWriting] = useState(false);
  const load = useCallback(async () => setData(await fetchHackathons()), []);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);
  const create = <button type="button" className="btn pri" onClick={() => setWriting(true)}><FxIcon name="plus" size={18} /> Organiser un hackathon</button>;
  return (
    <AppShell title="Hackathons">
      {!data ? <Loading label="Chargement des hackathons" /> : data.error ? (
        <EmptyState title="Hackathons indisponibles" art="coucou" hint="Vérifie ta connexion." action={<button type="button" className="btn soft" onClick={() => void load()}>Réessayer</button>} />
      ) : data.events.length === 0 ? <EmptyState title="Aucun hackathon" art="coucou" hint="Choisis une date et un thème, les équipes se forment ici." action={create} /> : (
        <>
          <div className="pg-top">{create}</div>
          {GROUPS.map(([stage, label]) => {
            const events = data.events.filter((one) => stageOf(one) === stage);
            if (stage === "avant") events.reverse();
            return events.length === 0 ? null : (
              <section key={stage}>
                <div className="sec-t"><h2 className="disp">{label}</h2></div>
                <ul className="lsg casc">
                  {events.map((one) => {
                    const tone = toneFor(one.id);
                    return <li key={one.id}><Link href={`/hackathons/${one.id}`} style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}><b>{one.title}</b><span>{one.place || "En ligne"}</span><small>{span(one)}</small></Link></li>;
                  })}
                </ul>
              </section>
            );
          })}
        </>
      )}
      {writing && profile ? <NewEventSheet me={profile.id} day={null} preset={{ kind: "hackathon" }} onClose={() => setWriting(false)} onCreated={() => { setWriting(false); toast("Hackathon annoncé"); void load(); }} /> : null}
    </AppShell>
  );
}
