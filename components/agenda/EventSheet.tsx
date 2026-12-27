"use client";

import { useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { ShareSheet } from "@/components/ShareSheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sticker } from "@/components/flamme/Sticker";
import { EVENT_KINDS } from "@/components/agenda/kinds";
import { canStart, toIcs } from "@/lib/events";
import { clockTime } from "@/lib/utils";
import type { AgendaEvent } from "@/lib/types";

/** Le détail d'un rendez-vous : s'inscrire, l'ajouter à son agenda, le partager. */
export function EventSheet({
  event,
  me,
  busy,
  liveOpen,
  onStart,
  onDone,
  onClose,
  onGoing,
  onCancel,
}: {
  event: AgendaEvent;
  me: string;
  busy: boolean;
  /** Le salon de ce rendez-vous est ouvert en ce moment. */
  liveOpen: boolean;
  onStart: (event: AgendaEvent) => void;
  onDone: (event: AgendaEvent, done: boolean) => void;
  onClose: () => void;
  onGoing: (event: AgendaEvent, going: boolean) => void;
  onCancel: (event: AgendaEvent) => void;
}) {
  const [sharing, setSharing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const kind = EVENT_KINDS[event.kind];
  const mine = event.host_id === me;
  const task = event.kind === "tache";
  const done = Boolean(event.done_at);
  const [ready] = useState(() => canStart(event));
  const going = event.attendees.some((a) => a.id === me);
  const day = new Date(event.starts_at).toLocaleDateString("fr", { weekday: "long", day: "numeric", month: "long" });

  const download = () => {
    const url = URL.createObjectURL(new Blob([toIcs(event)], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "rendez-vous-devnet.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={event.title}
        footer={
          liveOpen && event.live_id ? (
            <Link className="ev-cta" href={`/live/${event.live_id}`}>
              <FxIcon name="live" size={20} /> {mine ? "Reprendre le direct" : "Rejoindre le direct"}
            </Link>
          ) : mine && ready ? (
            <button type="button" className="ev-cta" disabled={busy} onClick={() => onStart(event)}>
              <FxIcon name="live" size={20} /> Lancer le direct
            </button>
          ) : task ? (
            mine ? (
              <button
                type="button"
                className={`ev-cta${done ? " ev-cta--on" : ""}`}
                aria-pressed={done}
                disabled={busy}
                onClick={() => onDone(event, !done)}
              >
                <FxIcon name="check" size={20} />
                {done ? "Terminée" : "Marquer comme terminée"}
              </button>
            ) : undefined
          ) : (
          <button
            type="button"
            className={`ev-cta${going ? " ev-cta--on" : ""}`}
            aria-pressed={going}
            disabled={busy}
            onClick={() => onGoing(event, !going)}
          >
            <FxIcon name={going ? "check" : "plus"} size={20} />
            {going ? "Tu y vas" : "J'y vais"}
          </button>
          )
        }
      >
        <div className="ev-d">
          <Sticker tone={kind.tone} icon={kind.icon} size="md" slap>
            {kind.label}
          </Sticker>
          <ul className="ev-d__facts">
            <li>
              <FxIcon name="cal" size={20} />
              <span>
                <b>{day}</b>
                {clockTime(event.starts_at)} – {clockTime(event.ends_at)}
              </span>
            </li>
            {event.place ? (
              <li>
                <FxIcon name="pin" size={20} />
                <span>{event.place}</span>
              </li>
            ) : null}
            {event.url ? (
              <li>
                <FxIcon name="link" size={20} />
                <a href={event.url} target="_blank" rel="noopener noreferrer">
                  {event.url.replace("https://", "")}
                </a>
              </li>
            ) : null}
            {event.project ? (
              <li>
                <FxIcon name="fork" size={20} />
                <Link href={`/projects/${event.project.id}`}>{event.project.name}</Link>
              </li>
            ) : null}
            {event.repo ? (
              <li>
                <FxIcon name="git" size={20} />
                <Link href={`/github/${event.repo}`}>{event.repo}</Link>
              </li>
            ) : null}
            {task && event.visibility === "prive" ? (
              <li>
                <FxIcon name="lock" size={20} />
                <span>Visible par toi seul</span>
              </li>
            ) : null}
            {event.host && !(task && mine) ? (
              <li>
                <Avatar name={event.host.prenom} handle={event.host.pseudo} color={event.host.avatar_color} src={event.host.avatar_url} px={22} />
                <span>Proposé par {event.host.prenom}</span>
              </li>
            ) : null}
          </ul>
          {event.kind === "hackathon" ? <Link className="ev-b" href={`/hackathons/${event.id}`}><FxIcon name="users" size={18} /> Voir les équipes</Link> : null}
          {event.description ? <p className="ev-d__txt">{event.description}</p> : null}
          {task ? null : <p className="ev-d__n">
            {event.attendees.length === 0
              ? "Personne d'inscrit pour l'instant"
              : `${event.attendees.length} inscrit${event.attendees.length > 1 ? "s" : ""}`}
          </p>}
          {event.attendees.length > 0 ? (
            <ul className="ev-d__who">
              {event.attendees.slice(0, 12).map((a) => (
                <li key={a.id}>
                  <Avatar name={a.prenom} handle={a.pseudo} color={a.avatar_color} src={a.avatar_url} px={40} />
                  {a.prenom}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="ev-d__acts">
            <button type="button" onClick={download}>
              <FxIcon name="cal" size={18} /> Ajouter à mon agenda
            </button>
            {event.visibility === "public" ? (
              <button type="button" onClick={() => setSharing(true)}>
                <FxIcon name="share" size={18} /> Partager
              </button>
            ) : null}
            {mine ? (
              <button type="button" className="ev-d__del" disabled={busy} onClick={() => (confirming ? onCancel(event) : setConfirming(true))}>
                <FxIcon name="x" size={18} /> {task ? (confirming ? "Confirmer la suppression" : "Supprimer la tâche") : confirming ? "Confirmer l'annulation" : "Annuler le rendez-vous"}
              </button>
            ) : null}
          </div>
        </div>
      </Sheet>
      <ShareSheet
        open={sharing}
        onClose={() => setSharing(false)}
        title={event.title}
        url={typeof window === "undefined" ? "" : `${window.location.origin}/agenda?e=${encodeURIComponent(event.id)}`}
      />
    </>
  );
}
