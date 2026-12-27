"use client";

import { useState } from "react";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { PinForm } from "@/components/live/LivePin";
import { RoundMark, type PlayKind } from "@/components/live/RoundMark";
import { haptic } from "@/lib/haptics";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import { hasOptions, labelOf, recentRounds, ROUNDS, type RoundDraft } from "@/lib/live-rounds";
import { roundsWork } from "@/lib/live-pulse";
import type { LiveReactionKind, LiveRoundKind } from "@/lib/types";

const TILES: { kind: PlayKind; label: string; note: string }[] = [
  { kind: "question", label: "Question ouverte", note: "La salle répond dans le chat" },
  ...ROUNDS,
  { kind: "epingle", label: "Épingler un lien", note: "Une leçon, un projet, un post" },
];

const TIMES = [
  { seconds: 30, label: "30 s" },
  { seconds: 60, label: "1 min" },
  { seconds: 120, label: "2 min" },
  { seconds: 300, label: "5 min" },
  { seconds: 0, label: "Sans limite" },
];
const TARGETS = [25, 50, 100, 250];
const GOALS: { kind: LiveReactionKind; icon: FxIconName; label: string }[] = [
  { kind: "flamme", icon: "flame", label: "Flammes" },
  { kind: "coeur", icon: "heart", label: "Cœurs" },
  { kind: "eclair", icon: "zap", label: "Éclairs" },
];

/** Ce qu'on demande, selon la manche. */
const ASK: Record<LiveRoundKind | "question", { label: string; hint: string }> = {
  question: { label: "Ta question", hint: "Vous utilisez quoi pour vos tests ?" },
  sondage: { label: "Ta question", hint: "On refait cette page en direct ?" },
  quiz: { label: "Ta question", hint: "Que renvoie typeof null ?" },
  pronostic: { label: "Ce qu'il faut deviner", hint: "Le build passe du premier coup ?" },
  nuage: { label: "Ce que tu demandes", hint: "Ton langage préféré, en un mot" },
  objectif: { label: "Ce que tu fais si c'est atteint", hint: "Je montre le code source" },
  tirage: { label: "Ce qu'on gagne", hint: "Une relecture de ton portfolio" },
};

/** Choisir une façon de faire participer la salle, la remplir, la lancer. */
export function RoundMaker({ feed, me, onDone }: { feed: LiveFeed; me: string; onDone: () => void }) {
  const [kind, setKind] = useState<PlayKind | null>(null);
  const [draft, setDraft] = useState<RoundDraft | null>(null);
  const round = useRoom(feed, (room) => room.round, null);
  const live = useRoom(feed, (room) => room.live, null);
  const open = round?.state === "ouvert" ? round : null;
  const recents = roundsWork() ? recentRounds() : [];

  if (!kind) {
    return (
      <div className="mk">
        {open ? <p className="mk-note">{labelOf(open.kind)} en cours : lancer autre chose le ferme.</p> : null}
        <div className="mk-tiles">
          {TILES.filter((tile) => roundsWork() || tile.kind === "question" || tile.kind === "epingle").map((tile) => (
            <button key={tile.kind} type="button" data-kind-of={tile.kind} data-haptic="select" onClick={() => { setDraft(null); setKind(tile.kind); }}>
              <RoundMark kind={tile.kind} />
              <span><b>{tile.label}</b><small>{tile.note}</small></span>
            </button>
          ))}
        </div>
        {recents.length > 0 ? (
          <section>
            <h3>Reprendre</h3>
            <ul>
              {recents.map((one, i) => (
                <li key={i}>
                  <button type="button" onClick={() => { setDraft(one); setKind(one.kind); }}>
                    <FxIcon name="repost" size={18} />
                    <span><b>{one.title}</b><small>{labelOf(one.kind)}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mk">
      <button type="button" className="mk-back" onClick={() => setKind(null)}><FxIcon name="back" size={19} /> {TILES.find((tile) => tile.kind === kind)?.label}</button>
      {kind === "epingle" ? (
        <PinForm me={me} href={live?.pin_href ?? ""} onPin={(choice) => { void feed.change({ pin_href: choice?.path ?? "", pin_title: (choice?.title ?? "").slice(0, 140) }); onDone(); }} />
      ) : kind === "question" ? (
        <Ask initial={live?.prompt ?? ""} onAsk={(prompt) => { void feed.change({ prompt }); onDone(); }} />
      ) : (
        <Fill key={kind} kind={kind} from={draft} onLaunch={async (ready) => {
          if (!(await feed.launch(ready))) return false;
          haptic("connect");
          onDone();
          return true;
        }} />
      )}
    </div>
  );
}

function Ask({ initial, onAsk }: { initial: string; onAsk: (prompt: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <form className="mk-form" onSubmit={(event) => { event.preventDefault(); if (text.trim().length > 1) onAsk(text.trim()); }}>
      <label>{ASK.question.label}<input className="skc-field" value={text} maxLength={160} onChange={(event) => setText(event.target.value)} placeholder={ASK.question.hint} /></label>
      <button type="submit" className="mk-go" disabled={text.trim().length < 2}>{initial ? "Changer la question" : "Poser la question"}</button>
      {initial ? <button type="button" className="mk-off" onClick={() => onAsk("")}>Retirer la question</button> : null}
    </form>
  );
}

function Fill({ kind, from, onLaunch }: { kind: LiveRoundKind; from: RoundDraft | null; onLaunch: (draft: RoundDraft) => Promise<boolean> }) {
  const [title, setTitle] = useState(from?.title ?? "");
  const [options, setOptions] = useState<string[]>(from?.options?.length ? from.options : ["", ""]);
  const [answer, setAnswer] = useState(from?.answer ?? 0);
  const [seconds, setSeconds] = useState(from?.seconds ?? (kind === "quiz" ? 30 : 60));
  const [target, setTarget] = useState(from?.target ?? 50);
  const [goal, setGoal] = useState<LiveReactionKind>(from?.goal_kind ?? "flamme");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const choices = hasOptions(kind);
  const change = (i: number, value: string) => setOptions((all) => all.map((one, k) => (k === i ? value : one)));

  async function launch(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const filled = options.map((one) => one.trim());
    if (title.trim().length < 2) return setProblem("Écris d'abord ce que tu demandes.");
    if (choices && filled.some((one) => !one)) return setProblem("Remplis chaque réponse, ou enlève celle qui est vide.");
    if (choices && new Set(filled.map((one) => one.toLowerCase())).size < filled.length) return setProblem("Deux réponses sont identiques.");
    if (kind === "objectif" && !(target > 0)) return setProblem("Donne un nombre à atteindre.");
    setBusy(true);
    const ok = await onLaunch({
      kind,
      title,
      ...(choices ? { options: filled } : {}),
      ...(kind === "quiz" ? { answer } : {}),
      ...(kind === "objectif" ? { target, goal_kind: goal } : { seconds }),
    });
    if (ok) return;
    setBusy(false);
    setProblem("Ça n'est pas parti. Réessaie.");
  }

  return (
    <form className="mk-form" onSubmit={(event) => void launch(event)} noValidate>
      <label>{ASK[kind].label}<input className="skc-field" value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder={ASK[kind].hint} /></label>
      {choices ? (
        <fieldset>
          <legend>{kind === "quiz" ? "Réponses, avec la bonne cochée" : "Réponses"}</legend>
          {options.map((option, i) => (
            <span key={i} className="mk-option">
              {kind === "quiz" ? (
                <button type="button" role="radio" aria-checked={answer === i} aria-label={`La réponse ${i + 1} est la bonne`} data-haptic="select" onClick={() => setAnswer(i)}><FxIcon name="check" size={18} /></button>
              ) : null}
              <input className="skc-field" value={option} maxLength={60} aria-label={`Réponse ${i + 1}`} placeholder={`Réponse ${i + 1}`} onChange={(event) => change(i, event.target.value)} />
              {options.length > 2 ? (
                <button
                  type="button"
                  aria-label={`Enlever la réponse ${i + 1}`}
                  onClick={() => {
                    setOptions(options.filter((_, k) => k !== i));
                    if (answer >= i && answer > 0) setAnswer(answer - 1);
                  }}
                >
                  <FxIcon name="x" size={18} />
                </button>
              ) : null}
            </span>
          ))}
          <span className="mk-chips">
            {options.length < 5 ? <button type="button" onClick={() => setOptions([...options, ""])}><FxIcon name="plus" size={17} /> Ajouter</button> : null}
            {options.every((one) => !one.trim()) ? <button type="button" onClick={() => setOptions(["Oui", "Non"])}>Oui / Non</button> : null}
          </span>
        </fieldset>
      ) : null}
      {kind === "objectif" ? (
        <>
          <fieldset>
            <legend>Quelle réaction ?</legend>
            <span className="mk-chips" role="radiogroup" aria-label="Réaction">
              {GOALS.map((one) => <button key={one.kind} type="button" role="radio" aria-checked={goal === one.kind} onClick={() => setGoal(one.kind)}><FxIcon name={one.icon} size={18} /> {one.label}</button>)}
            </span>
          </fieldset>
          <fieldset>
            <legend>Combien ?</legend>
            <span className="mk-chips">
              {TARGETS.map((one) => <button key={one} type="button" aria-pressed={target === one} onClick={() => setTarget(one)}>{one}</button>)}
              <input className="skc-field mk-number" type="number" inputMode="numeric" min={1} max={100000} value={target || ""} aria-label="Nombre à atteindre" onChange={(event) => setTarget(Math.max(0, Math.min(100000, Math.trunc(Number(event.target.value)))))} />
            </span>
          </fieldset>
        </>
      ) : (
        <fieldset>
          <legend>Durée</legend>
          <span className="mk-chips" role="radiogroup" aria-label="Durée">
            {TIMES.map((one) => <button key={one.seconds} type="button" role="radio" aria-checked={seconds === one.seconds} onClick={() => setSeconds(one.seconds)}>{one.label}</button>)}
          </span>
        </fieldset>
      )}
      {problem ? <p role="alert" className="ev-err">{problem}</p> : null}
      <button type="submit" className="mk-go" disabled={busy}>{busy ? "Lancement…" : `Lancer ${kind === "nuage" ? "le nuage" : kind === "objectif" ? "l'objectif" : `le ${labelOf(kind).toLowerCase()}`}`}</button>
    </form>
  );
}
