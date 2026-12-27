"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { StickerFace } from "@/components/StickerFace";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { haptic } from "@/lib/haptics";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import { hasOptions, isFinal, labelOf, leaders, percents, reached, votesOf, wordsOf } from "@/lib/live-count";
import type { LivePerson, LiveReactionKind, LiveRound, LiveTally } from "@/lib/types";
import { stillness } from "@/lib/ui/motion";

const GOAL: Record<LiveReactionKind, { icon: FxIconName; word: string }> = {
  flamme: { icon: "flame", word: "flammes" },
  coeur: { icon: "heart", word: "cœurs" },
  eclair: { icon: "zap", word: "éclairs" },
};

const voices = (n: number) => `${n} réponse${n > 1 ? "s" : ""}`;

/** Le temps qui reste : un trait qui se retire, et les secondes. */
function Countdown({ round, feed }: { round: LiveRound; feed: LiveFeed }) {
  const line = useRef<HTMLElement>(null);
  const end = Date.parse(round.ends_at ?? "");
  const [left, setLeft] = useState(() => Math.max(0, end - feed.now()));
  useEffect(() => {
    const timer = setInterval(() => setLeft(Math.max(0, end - feed.now())), 500);
    return () => clearInterval(timer);
  }, [end, feed]);
  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const rest = Math.max(0, end - feed.now());
    const from = Math.min(1, rest / Math.max(1, end - Date.parse(round.created_at)));
    if (stillness() || rest === 0) return void (el.style.transform = `scaleX(${from})`);
    const run = el.animate([{ transform: `scaleX(${from})` }, { transform: "scaleX(0)" }], { duration: rest, easing: "linear", fill: "forwards" });
    return () => run.cancel();
  }, [end, feed, round.created_at]);
  const seconds = Math.ceil(left / 1000);
  return (
    <>
      <span className="rc-time" role="timer" aria-label={`${seconds} secondes restantes`}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </span>
      <span className="rc-clock" aria-hidden="true"><i ref={line} /></span>
    </>
  );
}

/** Une marque qui se trace : juste, ou à côté. */
function Mark({ right }: { right: boolean }) {
  return (
    <svg className="rc-mark" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" pathLength="1" />
      <path d={right ? "m7.500 12.400 3 3 6-6.600" : "m8.500 8.500 7 7M15.500 8.500l-7 7"} pathLength="1" />
    </svg>
  );
}

/** Les réponses : on choisit, puis les parts se remplissent. */
function Options({ round, mine, lead, onAnswer, onOutcome }: {
  round: LiveRound;
  mine: number | null;
  lead: boolean;
  onAnswer: (choice: number) => void;
  /** L'hôte désigne l'issue d'un pronostic, ou la réponse d'un quiz. */
  onOutcome: ((choice: number) => void) | null;
}) {
  const over = round.state === "ferme";
  const shown = lead || over || mine !== null;
  const counts = round.options.map((_, i) => votesOf(round.tally)[i] ?? 0);
  const parts = percents(counts);
  const best = over && round.answer === null ? leaders(counts) : [];
  const locked = over ? !onOutcome : lead || (mine !== null && isFinal(round.kind));
  return (
    <div className="rc-options" role="group" aria-label={onOutcome ? "Choisis l'issue" : "Réponses"}>
      {round.options.map((option, i) => {
        const right = round.answer === i;
        const wrong = round.answer !== null && mine === i && !right;
        return (
          <button
            key={i}
            type="button"
            disabled={locked}
            data-shown={shown}
            data-best={best.includes(i) || right || undefined}
            data-dim={(over && !onOutcome && !best.includes(i) && !right && mine !== i) || undefined}
            aria-pressed={mine === i}
            data-haptic="none"
            onClick={() => (onOutcome ?? onAnswer)(i)}
            style={{ "--part": `${parts[i]}%` } as React.CSSProperties}
          >
            <i aria-hidden="true" />
            {right || wrong ? <Mark right={right} /> : mine === i ? <span className="rc-mine"><FxIcon name="check" size={16} /></span> : null}
            <span>{option}</span>
            {shown ? <b><Swap>{parts[i]}</Swap>%</b> : null}
          </button>
        );
      })}
    </div>
  );
}

/** Les mots de la salle. Quand l'un grossit, les autres se poussent sans sauter. */
function Cloud({ tally, mine }: { tally: LiveTally; mine: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(new Map<string, { x: number; y: number }>());
  const words = wordsOf(tally);
  const top = Math.max(1, ...words.map(([, n]) => n));
  // L'ordre ne dépend pas du compte : un mot reste où on l'a lu.
  const placed = [...words].sort((a, b) => a[0].localeCompare(b[0], "fr"));
  const size = (n: number) => Math.round(16 + 16 * Math.sqrt((n - 1) / Math.max(1, top - 1)));

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const old = before.current;
    const now = new Map<string, { x: number; y: number }>();
    for (const item of el.children as unknown as HTMLElement[]) {
      const word = item.dataset.word!;
      const at = { x: item.offsetLeft, y: item.offsetTop };
      now.set(word, at);
      if (stillness()) continue;
      const was = old.get(word);
      if (!was) item.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: "cubic-bezier(.22, .8, .25, 1)" });
      else if (was.x !== at.x || was.y !== at.y) item.animate([{ transform: `translate(${was.x - at.x}px, ${was.y - at.y}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.22, .8, .25, 1)" });
    }
    before.current = now;
  }, [tally]);

  return (
    <div className="rc-cloud" ref={box} role="list" aria-label="Mots de la salle">
      {placed.map(([word, n]) => (
        <span key={word} role="listitem" data-word={word} data-mine={word === mine || undefined} style={{ fontSize: size(n) }}>
          {word}
          {n > 1 ? <small>{n}</small> : null}
        </span>
      ))}
    </div>
  );
}

function Won({ people, text, sticker }: { people: LivePerson[]; text: string; sticker: string }) {
  return (
    <div className="rc-won">
      <StickerFace kind="image" builtin={sticker} assetId="" glyph="" fg="" bg="" size={58} motion="play" />
      <span className="rc-faces">
        {people.map((one) => <Avatar key={one.id} name={one.prenom} handle={one.pseudo} color={one.avatar_color} src={one.avatar_url} px={34} />)}
      </span>
      <p><small>{text}</small><b>{people.map((one) => one.prenom).join(", ")}</b></p>
    </div>
  );
}

/** Une manche en cours ou qui vient de finir : on y répond, on y lit le résultat. */
export function RoundCard({ feed, round, lead, canPlay, onProblem }: {
  feed: LiveFeed;
  round: LiveRound;
  lead: boolean;
  /** Il faut être connecté pour répondre. */
  canPlay: boolean;
  onProblem: (text: string) => void;
}) {
  const answer = useRoom(feed, (room) => room.answer, null);
  const counting = useRoom(feed, (room) => room.counting, false);
  const totals = useRoom(feed, (room) => room.totals, null);
  const [word, setWord] = useState("");
  const { kind } = round;
  const open = round.state === "ouvert";
  const done = kind === "objectif" && totals ? reached(round, totals) : 0;
  const met = kind === "objectif" && done >= round.target;
  const won = round.won ?? [];
  const found = round.answer !== null && answer?.choice === round.answer;

  async function send(choice: number | null, text: string | null = null) {
    if (!canPlay) return onProblem("Connecte-toi pour participer.");
    haptic("medium");
    const problem = await feed.answer(choice, text);
    if (problem) onProblem(problem);
  }

  const note = counting
    ? "On compte les dernières réponses…"
    : kind === "objectif"
      ? met ? "Objectif atteint" : open ? `Encore ${round.target - done} ${GOAL[round.goal_kind].word}` : "Objectif refermé"
      : kind === "tirage"
        ? open ? `${round.voters} participant${round.voters > 1 ? "s" : ""}` : won.length ? "Tirage terminé" : round.voters ? "On tire au sort…" : "Personne n'a participé"
        : kind === "quiz" && round.answer !== null && !lead && answer
          ? found ? "Bonne réponse" : "Ce n'était pas ça"
          : kind === "pronostic" && !open && round.answer === null
            ? lead ? "Touche l'issue quand tu la connais" : "L'hôte donnera l'issue"
            : `${voices(round.voters)}${open ? "" : ", c'est fermé"}`;

  return (
    <article className="rc" data-kind-of={kind} data-open={open} data-won={won.length > 0 || undefined} aria-label={`${labelOf(kind)} : ${round.title}`}>
      <header>
        <span>{labelOf(kind)}</span>
        {open && round.ends_at ? <Countdown round={round} feed={feed} /> : null}
        {!open ? (
          <button type="button" className="rc-x" aria-label="Ranger" onClick={() => feed.putAway()}><FxIcon name="x" size={18} /></button>
        ) : null}
      </header>
      <h3>{round.title}</h3>

      {hasOptions(kind) ? (
        <Options
          round={round}
          mine={answer?.choice ?? null}
          lead={lead}
          onAnswer={(choice) => void send(choice)}
          onOutcome={lead && !open && round.answer === null && kind !== "sondage" ? (choice) => void feed.reveal(choice) : null}
        />
      ) : null}

      {kind === "nuage" ? (
        <>
          {round.tally.length > 0 ? <Cloud tally={round.tally} mine={answer?.word ?? null} /> : null}
          {open && !lead ? (
            <form
              className="rc-word"
              onSubmit={(event) => {
                event.preventDefault();
                if (!word.trim()) return;
                void send(null, word);
                setWord("");
              }}
            >
              <input value={word} maxLength={24} onChange={(event) => setWord(event.target.value)} enterKeyHint="send" autoComplete="off" aria-label="Ton mot" placeholder={answer?.word ? `Changer « ${answer.word} »` : "Ton mot"} />
              <button type="submit" disabled={!word.trim()}>{answer ? "Changer" : "Envoyer"}</button>
            </form>
          ) : null}
        </>
      ) : null}

      {kind === "objectif" ? (
        <div className="rc-goal" data-kind={round.goal_kind} role="progressbar" aria-valuemin={0} aria-valuemax={round.target} aria-valuenow={done} aria-label={`${done} ${GOAL[round.goal_kind].word} sur ${round.target}`}>
          <span><i style={{ "--part": `${(100 * done) / Math.max(1, round.target)}%` } as React.CSSProperties} /></span>
          <b><FxIcon name={GOAL[round.goal_kind].icon} size={18} /><Swap>{done}</Swap> / {round.target}</b>
        </div>
      ) : null}
      {met ? <div className="rc-party"><StickerFace kind="image" builtin="cotillons" assetId="" glyph="" fg="" bg="" size={72} motion="play" /></div> : null}

      {kind === "tirage" && open && !lead ? (
        <button type="button" className="rc-join" aria-pressed={answer !== null} disabled={answer !== null} data-haptic="none" onClick={() => void send(0)}>
          <FxIcon name={answer ? "check" : "hand"} size={20} />
          <Swap>{answer ? "Tu participes" : "Participer"}</Swap>
        </button>
      ) : null}
      {won.length > 0 ? (
        <Won
          people={won}
          text={kind === "tirage" ? "Le sort a choisi" : won.length > 1 ? "Les plus rapides" : "A trouvé en premier"}
          sticker={kind === "tirage" ? "cadeau" : "coupe"}
        />
      ) : null}

      <footer>
        <p role="status">{note}</p>
        {lead && open ? (
          <button type="button" disabled={counting} data-haptic="medium" onClick={() => void feed.close()}>
            {kind === "tirage" ? "Tirer au sort" : kind === "quiz" ? "Donner la réponse" : "Fermer"}
          </button>
        ) : null}
      </footer>
    </article>
  );
}
