"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { EVENT_KINDS } from "@/components/agenda/kinds";
import { createEvent, dayKey, eventProblem } from "@/lib/events";
import { fetchProjects } from "@/lib/repo";
import type { EventKind } from "@/lib/types";

const FIELD =
  "h-(--h-input) w-full rounded-(--radius-input) border border-line-3 bg-surface px-3.5 text-15 placeholder:text-chalk-4";
const LABEL = "label mb-1.5 block text-chalk";

/** Ce qu'un autre écran sait déjà : le projet, le dépôt, le genre. */
export type EventPreset = { kind?: EventKind; title?: string; projectId?: string; repo?: string };

/** La prochaine demi-heure ronde, pour ne pas proposer une heure passée. */
function nextSlot(): { date: string; time: string } {
  const d = new Date(Date.now() + 30 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return { date: dayKey(d), time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
}

/** Annoncer un rendez-vous, programmer un direct, ou se noter une tâche. */
export function NewEventSheet({
  me,
  day,
  preset = {},
  onClose,
  onCreated,
}: {
  me: string;
  preset?: EventPreset;
  /** Jour choisi dans la bande : il préremplit la date. */
  day: string | null;
  onClose: () => void;
  onCreated: (day: string) => void;
}) {
  const [title, setTitle] = useState(preset.title ?? "");
  const [kind, setKind] = useState<EventKind>(preset.kind ?? "atelier");
  const [slot] = useState(nextSlot);
  const [date, setDate] = useState(day ?? slot.date);
  const [time, setTime] = useState(day && day !== slot.date ? "18:00" : slot.time);
  const [minutes, setMinutes] = useState(preset.kind === "hackathon" ? 1440 : 60);
  const [place, setPlace] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState(preset.projectId ?? "");
  const [repo, setRepo] = useState(preset.repo ?? "");
  const [shared, setShared] = useState(false);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const task = kind === "tache";

  useEffect(() => {
    if (!task) return;
    let alive = true;
    void fetchProjects(me).then((rows) => {
      if (alive) setProjects(rows);
    });
    return () => {
      alive = false;
    };
  }, [task, me]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const event = { title, kind, startsAt: new Date(`${date}T${time}`), minutes,
      place: task || kind === "direct" ? "" : place,
      url: task || kind === "direct" ? "" : url,
      description,
      visibility: (task && !shared ? "prive" : "public") as "prive" | "public",
      projectId: task ? projectId : null,
      repo: task ? repo : "",
    };
    const problem = eventProblem(event);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    const res = await createEvent(me, event);
    setBusy(false);
    if (res.error) {
      setError("Le rendez-vous n'a pas pu être enregistré. Réessaie.");
      return;
    }
    onCreated(dayKey(event.startsAt));
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={task ? "Planifier une tâche" : kind === "direct" ? "Programmer un direct" : "Annoncer un rendez-vous"}
      footer={
        <>
          {error ? <p role="alert" className="ev-err">{error}</p> : null}
          <button type="submit" form="ev-new" className="ev-cta" disabled={busy}>
            {busy ? "Enregistrement…" : task ? "Planifier" : kind === "direct" ? "Programmer" : "Annoncer"}
          </button>
        </>
      }
    >
      <form id="ev-new" onSubmit={submit} className="grid gap-4" noValidate>
        <div>
          <label htmlFor="ev-title" className={LABEL}>Titre</label>
          <input id="ev-title" className={FIELD} value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} placeholder={task ? "Corriger la page de connexion" : kind === "direct" ? "Je débogue mon API en Go" : "Atelier Git pour débuter"} />
        </div>
        <div className="ev-kinds" role="group" aria-label="Genre">
          {(Object.keys(EVENT_KINDS) as EventKind[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              style={{ "--bgc": `var(--av-${EVENT_KINDS[k].tone})`, "--fgc": `var(--av-${EVENT_KINDS[k].tone}-fg)` } as React.CSSProperties}
            >
              <FxIcon name={EVENT_KINDS[k].icon} size={18} />
              {EVENT_KINDS[k].label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ev-date" className={LABEL}>Jour</label>
            <input id="ev-date" type="date" className={FIELD} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="ev-time" className={LABEL}>Heure</label>
            <input id="ev-time" type="time" className={FIELD} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="ev-len" className={LABEL}>Durée</label>
          <select id="ev-len" className={FIELD} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            <option value={30}>30 minutes</option>
            <option value={60}>1 heure</option>
            <option value={120}>2 heures</option>
            <option value={240}>Une demi-journée</option>
            <option value={1440}>24 heures</option>
            <option value={2880}>48 heures</option>
            <option value={4320}>3 jours</option>
            <option value={10080}>Une semaine</option>
          </select>
        </div>
        {kind === "direct" ? (
          <p className="lvs-note">Le direct a lieu ici, sur DevNet. Tu pourras l&apos;ouvrir 15 minutes avant l&apos;heure.</p>
        ) : null}
        {task ? (
          <>
            {projects.length > 0 ? (
              <div>
                <label htmlFor="ev-project" className={LABEL}>Projet (facultatif)</label>
                <select id="ev-project" className={FIELD} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">Aucun</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            ) : null}
            <div>
              <label htmlFor="ev-repo" className={LABEL}>Dépôt GitHub (facultatif)</label>
              <input id="ev-repo" className={FIELD} value={repo} maxLength={160} autoCapitalize="none" spellCheck={false} onChange={(e) => setRepo(e.target.value)} placeholder="proprietaire/depot" />
            </div>
            <label className="skc-check">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              Visible par tout le monde
            </label>
          </>
        ) : null}
        {task || kind === "direct" ? null : <><div>
          <label htmlFor="ev-place" className={LABEL}>Lieu</label>
          <input id="ev-place" className={FIELD} value={place} maxLength={120} onChange={(e) => setPlace(e.target.value)} placeholder="En ligne, ou une adresse" />
        </div>
        <div>
          <label htmlFor="ev-url" className={LABEL}>Lien (facultatif)</label>
          <input id="ev-url" type="url" className={FIELD} value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        </div></>}
        <div>
          <label htmlFor="ev-desc" className={LABEL}>{task ? "Notes (facultatif)" : "Au programme (facultatif)"}</label>
          <textarea id="ev-desc" rows={3} className={`${FIELD} h-auto py-3`} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </form>
    </Sheet>
  );
}
