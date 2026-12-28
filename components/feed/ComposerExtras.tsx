"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { AUDIENCES, defaultSlot, slotProblem, type Audience } from "@/lib/post-drafts";
import { EMPTY_POLL, POLL_DAYS, pollProblem, type PollDraft } from "@/lib/polls";

export type Extras = { audience: Audience; warning: string | null; poll: PollDraft | null; slot: string | null };
export const NO_EXTRAS: Extras = { audience: "public", warning: null, poll: null, slot: null };

/** Ce qui empêche d'envoyer ces réglages, ou `null`. */
export function extrasProblem(extras: Extras): string | null {
  return (extras.poll ? pollProblem(extras.poll) : null) ?? (extras.slot ? slotProblem(extras.slot) : null);
}

const TOOL = "dn-tool";

/** Les outils ajoutés à la barre du composeur : sondage, avertissement, heure d'envoi. */
export function ExtraTools({ extras, onChange, bare = false }: { extras: Extras; onChange: (next: Extras) => void; /** Sans heure d'envoi : dans une communauté. */ bare?: boolean }) {
  return (
    <>
      <button type="button" className={TOOL} aria-pressed={extras.poll !== null}
        onClick={() => onChange({ ...extras, poll: extras.poll ? null : EMPTY_POLL })}>
        <FxIcon name="poll" size={16} /> Sondage
      </button>
      <button type="button" className={TOOL} aria-pressed={extras.warning !== null}
        onClick={() => onChange({ ...extras, warning: extras.warning === null ? "" : null })}>
        <FxIcon name="eye" size={16} /> Avertissement
      </button>
      {bare ? null : <button type="button" className={TOOL} aria-pressed={extras.slot !== null}
        onClick={() => onChange({ ...extras, slot: extras.slot ? null : defaultSlot() })}>
        <FxIcon name="timer" size={16} /> Programmer
      </button>}
    </>
  );
}

export function ExtraFields({ extras, onChange, bare = false }: { extras: Extras; onChange: (next: Extras) => void; /** Sans portée : la communauté la décide. */ bare?: boolean }) {
  const { poll } = extras;
  const [slotMin] = useState(() => defaultSlot(new Date(Date.now() - 86_400_000)).slice(0, 10));
  const setPoll = (next: Partial<PollDraft>) => poll && onChange({ ...extras, poll: { ...poll, ...next } });
  const why = extras.slot ? slotProblem(extras.slot) : null;
  return (
    <>
      {poll ? (
        <fieldset className="cx">
          <legend>Sondage</legend>
          <input className="cx-in" aria-label="Question du sondage" placeholder="Ta question" maxLength={300}
            value={poll.question} onChange={(e) => setPoll({ question: e.target.value })} />
          {poll.options.map((one, i) => (
            <div className="cx-row" key={i}>
              <input className="cx-in" aria-label={`Réponse ${i + 1}`} placeholder={`Réponse ${i + 1}`} maxLength={120} value={one}
                onChange={(e) => setPoll({ options: poll.options.map((was, k) => (k === i ? e.target.value : was)) })} />
              {poll.options.length > 2 ? (
                <button type="button" className="ib" aria-label={`Retirer la réponse ${i + 1}`}
                  onClick={() => setPoll({ options: poll.options.filter((_, k) => k !== i) })}>
                  <FxIcon name="x" size={18} />
                </button>
              ) : null}
            </div>
          ))}
          {poll.options.length < 6 ? (
            <button type="button" className="cx-add" onClick={() => setPoll({ options: [...poll.options, ""] })}>
              <FxIcon name="plus" size={16} /> Ajouter une réponse
            </button>
          ) : null}
          <div className="cx-seg" role="group" aria-label="Durée du sondage">
            <SlideMark on={poll.days} />
            {POLL_DAYS.map((one) => (
              <button key={one.days} type="button" aria-pressed={poll.days === one.days} onClick={() => setPoll({ days: one.days })}>{one.label}</button>
            ))}
          </div>
          <label className="skc-check">
            <input type="checkbox" checked={poll.multiple} onChange={(e) => setPoll({ multiple: e.target.checked })} />
            Autoriser plusieurs réponses
          </label>
        </fieldset>
      ) : null}
      {extras.warning !== null ? (
        <fieldset className="cx">
          <legend>Avertissement</legend>
          <input className="cx-in" aria-label="Avertissement" maxLength={80} value={extras.warning}
            placeholder="Fin d'un film, image difficile…" onChange={(e) => onChange({ ...extras, warning: e.target.value })} />
          <p className="lvs-note">Le contenu reste replié. Chacun choisit de l&apos;afficher.</p>
        </fieldset>
      ) : null}
      {extras.slot !== null ? (
        <fieldset className="cx">
          <legend>Heure d&apos;envoi</legend>
          <input className="cx-in" type="datetime-local" aria-label="Date et heure d'envoi" min={`${slotMin}T00:00`} value={extras.slot}
            onChange={(e) => onChange({ ...extras, slot: e.target.value })} />
          <p className="lvs-note" role={why ? "alert" : undefined}>{why ?? "Elle part sans toi, même si DevNet est fermé sur ton appareil."}</p>
        </fieldset>
      ) : null}
      {bare ? null : <fieldset className="cx">
        <legend>Qui peut la voir</legend>
        <div className="cx-seg" role="group" aria-label="Qui peut voir la publication">
          <SlideMark on={extras.audience} />
          {AUDIENCES.map((one) => (
            <button key={one.id} type="button" aria-pressed={extras.audience === one.id} onClick={() => onChange({ ...extras, audience: one.id })}>
              <FxIcon name={one.icon} size={16} /> {one.label}
            </button>
          ))}
        </div>
      </fieldset>}
    </>
  );
}
