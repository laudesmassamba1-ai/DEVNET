"use client";

import { useEffect, useRef, useState } from "react";
import { CodeEditor } from "@/components/CodeEditor";
import { useToast } from "@/components/Toast";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { LessonBody } from "@/components/shift180/LessonBody";
import { Console, Results } from "@/components/shift180/Results";
import { engineUrl, listen, playHidden, SANDBOX, type Played } from "@/lib/cours/play";
import { Illisible, pageFor } from "@/lib/cours/page";
import { haptic } from "@/lib/haptics";
import { readPass } from "@/lib/shift180/client";
import type { Lesson } from "@/lib/shift180/lesson";

const FILE = { html: "index.html", js: "script.js", react: "App.jsx", node: "serveur.js" } as const;
const PREVIEW_WAIT = 500;

/** Le brouillon reste sur l'appareil : quitter la page ne perd rien. */
const keyOf = (day: number) => `devnet.cours.jour-${day}`;
function draft(day: number): string | null {
  try {
    return localStorage.getItem(keyOf(day));
  } catch {
    return null;
  }
}
function keep(day: number, code: string | null) {
  try {
    if (code === null) localStorage.removeItem(keyOf(day));
    else localStorage.setItem(keyOf(day), code);
  } catch {
    /* Stockage plein ou refusé : le code reste à l'écran. */
  }
}

/** L'exercice corrigé : écrire, vérifier, comprendre ce qui manque, recommencer. */
export function Exercice({
  day,
  me,
  exercise,
  passed,
  onPass,
}: {
  day: number;
  me: string | null;
  exercise: NonNullable<Lesson["exercise"]>;
  passed: boolean;
  onPass: (code: string) => Promise<boolean>;
}) {
  const toast = useToast();
  const kind = exercise.kind as keyof typeof FILE;
  const [code, setCode] = useState(() => draft(day) ?? exercise.start);
  const [played, setPlayed] = useState<Played | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState<{ page: string; run: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [solution, setSolution] = useState(false);
  const [page, setPage] = useState<string | null>(null);
  const touched = useRef(false);
  const live = useRef(true);
  const answer = useRef<((played: Played) => void) | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  /* Réussi ailleurs, rien d'écrit ici : on retrouve le code qui a réussi. */
  useEffect(() => {
    if (!me || !passed || draft(day) !== null) return;
    void readPass(me, day).then((found) => {
      if (found && live.current && !touched.current) setCode(found);
    });
  }, [me, passed, day]);

  /* Une page web se voit pendant qu'on l'écrit. */
  useEffect(() => {
    if (kind !== "html") return;
    const timer = window.setTimeout(() => {
      void pageFor({ kind, before: exercise.before, tests: "" }, code, engineUrl()).then((next) => live.current && setPage(next));
    }, PREVIEW_WAIT);
    return () => window.clearTimeout(timer);
  }, [code, kind, exercise.before]);

  /* Un composant React s'affiche dans le cadre où on le vérifie. */
  useEffect(() => {
    if (!shown || !frame.current) return;
    return listen(frame.current, (value) => answer.current?.(value));
  }, [shown]);

  function write(next: string) {
    touched.current = true;
    setCode(next);
    keep(day, next === exercise.start ? null : next);
  }

  async function check() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const text = await pageFor(exercise, code, engineUrl());
      const value =
        kind === "react"
          ? await new Promise<Played>((resolve) => {
              answer.current = resolve;
              setShown((now) => ({ page: text, run: (now?.run ?? 0) + 1 }));
            })
          : await playHidden(text);
      if (!live.current) return;
      setPlayed(value);
      const good = value.done && value.results.length > 0 && value.results.every((one) => one.ok);
      haptic(good ? "medium" : "light");
      if (value.late) setProblem("Ton code ne répond pas. Une boucle ou une attente ne se termine sans doute jamais.");
      if (good && !passed && !(await onPass(code))) toast("Réussi, mais pas enregistré. Vérifie ta connexion et recommence.", "err");
    } catch (error) {
      if (!live.current) return;
      setPlayed(null);
      setProblem(error instanceof Illisible ? error.message : "L’exercice ne s’est pas lancé. Vérifie ta connexion, puis réessaie.");
    } finally {
      if (live.current) setBusy(false);
    }
  }

  const results = played?.done ? played.results : [];
  const good = results.length > 0 && results.every((one) => one.ok);
  const missing = results.filter((one) => !one.ok).length;
  const verdict = busy
    ? "Vérification…"
    : problem ?? (played && !played.done ? "Ton code s’arrête sur une erreur. Elle est écrite dans la console." : good ? "Exercice réussi." : played ? `Encore ${missing} point${missing > 1 ? "s" : ""} à corriger sur ${results.length}.` : passed ? "Tu as déjà réussi cet exercice." : null);

  return (
    <div className="s18-ex">
      <LessonBody body={exercise.brief} words={[]} month={Math.ceil(day / 30)} />
      <CodeEditor path={FILE[kind]} value={code} onChange={write} onRun={() => void check()} rows={14} />
      <div className="s18-ex__go">
        <button type="button" className="btn pri lg" disabled={busy} onClick={() => void check()}>
          <FxIcon name={good ? "check" : "play"} size={18} />
          <Swap>{busy ? "Vérification…" : good ? "Vérifier encore" : "Vérifier"}</Swap>
        </button>
        {code !== exercise.start ? (
          <button type="button" className="s18-undo" onClick={() => { write(exercise.start); setPlayed(null); setProblem(null); }}>Recommencer</button>
        ) : null}
        {played || problem || passed ? (
          <button type="button" className="s18-undo" aria-expanded={solution} onClick={() => setSolution((now) => !now)}>
            {solution ? "Cacher la solution" : "Voir une solution"}
          </button>
        ) : null}
      </div>
      <p className="s18-ex__say" role="status" data-good={good || undefined}>{verdict}</p>
      <Results results={results} />
      {solution ? <LessonBody body={[["pre", [["code", [exercise.solution]]]]]} words={[]} month={Math.ceil(day / 30)} /> : null}
      {kind === "html" && page ? <iframe className="s18-screen" title="Ta page" sandbox={SANDBOX} srcDoc={page} /> : null}
      {shown ? <iframe key={shown.run} ref={frame} className="s18-screen" title="Ton composant" sandbox={SANDBOX} srcDoc={shown.page} /> : null}
      <Console lines={played?.lines ?? []} />
    </div>
  );
}
