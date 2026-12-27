"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CodeEditor } from "@/components/CodeEditor";
import { useToast } from "@/components/Toast";
import { FxIcon } from "@/components/flamme/FxIcon";
import { LessonBody } from "@/components/shift180/LessonBody";
import { Results } from "@/components/shift180/Results";
import { engineUrl, playHidden } from "@/lib/cours/play";
import { inspect, nodePage, openShell, type, type Shell } from "@/lib/cours/terminal";
import { haptic } from "@/lib/haptics";
import type { Lesson } from "@/lib/shift180/lesson";

type Row = { kind: "dit" | "tape" | "faux"; text: string; at: string };
const HOME = "/projet";
/* Un clavier de téléphone cache ces signes derrière deux touches. */
const KEYS = ["-", "/", ".", "\"", ">", "&&"];
const placeOf = (shell: Shell) => (shell.cwd === HOME ? "projet" : shell.cwd.replace(`${HOME}/`, "projet/"));

/**
 * Le terminal : fichiers, Git, Node et npm, joués dans le navigateur. Rien n'y
 * touche l'appareil du membre ; il peut tout essayer.
 */
export function Terminal({ before, onChange }: { before: string; onChange?: (shell: Shell) => void }) {
  const [shell, setShell] = useState<Shell | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [line, setLine] = useState("");
  const [back, setBack] = useState(0);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<{ path: string; text: string } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void openShell(before).then((next) => {
      if (alive) setShell(next);
    });
    return () => {
      alive = false;
    };
  }, [before]);

  useLayoutEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
  }, [rows, busy]);

  async function enter() {
    if (!shell || busy) return;
    const typed = line;
    setLine("");
    setBack(0);
    setBusy(true);
    const reply = await type(shell, typed, async (files, entry, env) => {
      const ran = await playHidden(nodePage(files, entry, env, engineUrl()));
      const lines = ran.lines.map((one) => one.text);
      return { lines: ran.late ? [...lines, "Le programme ne s'arrête pas : interrompu."] : lines, failed: !ran.done };
    });
    setBusy(false);
    setShell(reply.shell);
    const at = placeOf(shell);
    if (reply.clear) setRows([]);
    else setRows((now) => [...now, { kind: "tape" as const, text: typed, at }, ...(reply.out ? [{ kind: reply.bad ? ("faux" as const) : ("dit" as const), text: reply.out, at }] : [])].slice(-200));
    if (reply.edit) setFile({ path: reply.edit, text: reply.shell.files[reply.edit] ?? "" });
    onChange?.(reply.shell);
  }

  /** Complète le dernier mot avec un fichier ou un dossier d'ici. */
  function complete() {
    if (!shell) return;
    const word = line.split(" ").at(-1) ?? "";
    const cut = word.lastIndexOf("/") + 1;
    const folder = `${shell.cwd}/${word.slice(0, cut)}`;
    const names = [...new Set([...Object.keys(shell.files), ...shell.dirs.map((dir) => `${dir}/`)].filter((path) => path.startsWith(folder) && path !== folder).map((path) => path.slice(folder.length).replace(/\/.*/, "/")))].filter((name) => name.startsWith(word.slice(cut)));
    if (names.length === 1) setLine(line.slice(0, line.length - word.length + cut) + names[0]);
    else if (names.length > 1) setRows((now) => [...now, { kind: "dit", text: names.join("  "), at: "" }]);
  }

  function recall(step: number) {
    const past = shell?.history ?? [];
    const next = Math.min(past.length, Math.max(0, back + step));
    setBack(next);
    setLine(next ? past[past.length - next] : "");
  }

  function put(text: string) {
    setLine((now) => now + text);
    field.current?.focus();
  }

  function saveFile() {
    if (!shell || !file) return;
    const next = { ...shell, files: { ...shell.files, [file.path]: file.text.endsWith("\n") || !file.text ? file.text : `${file.text}\n` } };
    setShell(next);
    setRows((now) => [...now, { kind: "dit", text: `${file.path.replace(`${HOME}/`, "")} enregistré`, at: "" }]);
    setFile(null);
    onChange?.(next);
    field.current?.focus();
  }

  return (
    <div className="s18-term">
      <div className="s18-term__in">
        <div ref={screen} className="s18-term__out" role="log" aria-label="Sortie du terminal" tabIndex={0}>
          {rows.length === 0 ? <p>Écris une commande. <code>help</code> donne la liste, <code>code fichier</code> ouvre un fichier.</p> : null}
          {rows.map((row, i) => (
            <pre key={i} data-kind={row.kind}>
              {row.kind === "tape" ? <b>{row.at} $ </b> : null}
              {row.text}
            </pre>
          ))}
          {busy ? <pre>…</pre> : null}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void enter();
          }}
        >
          <label>
            <span aria-hidden="true">{shell ? placeOf(shell) : "projet"} $</span>
            <span className="sr-only">Commande</span>
            <input
              ref={field}
              value={line}
              disabled={!shell}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="send"
              onChange={(event) => setLine(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                  event.preventDefault();
                  recall(event.key === "ArrowUp" ? 1 : -1);
                } else if (event.key === "Tab" && !event.shiftKey && line.trim()) {
                  event.preventDefault();
                  complete();
                } else if (event.key === "l" && event.ctrlKey) {
                  event.preventDefault();
                  setRows([]);
                }
              }}
            />
          </label>
        </form>
      </div>
      <div className="s18-term__keys" role="group" aria-label="Touches du terminal">
        <button type="button" onClick={() => recall(1)} aria-label="Commande précédente"><FxIcon name="up" size={17} /></button>
        <button type="button" onClick={complete}>Tab</button>
        {KEYS.map((key) => <button key={key} type="button" onClick={() => put(key)}>{key}</button>)}
      </div>
      {file ? (
        <div className="s18-term__file">
          <CodeEditor path={file.path.replace(`${HOME}/`, "")} value={file.text} onChange={(text) => setFile({ ...file, text })} onSave={saveFile} rows={8} />
          <div className="s18-ex__go">
            <button type="button" className="btn pri" onClick={saveFile}>Enregistrer</button>
            <button type="button" className="s18-undo" onClick={() => setFile(null)}>Fermer sans enregistrer</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Un exercice de terminal : les objectifs se cochent à mesure qu'on les atteint. */
export function Mission({ day, exercise, passed, onPass }: { day: number; exercise: NonNullable<Lesson["exercise"]>; passed: boolean; onPass: (code: string) => Promise<boolean> }) {
  const toast = useToast();
  const [goals, setGoals] = useState<{ nom: string; ok: boolean }[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [solution, setSolution] = useState(false);
  const [won, setWon] = useState(false);

  useEffect(() => {
    let alive = true;
    void openShell(exercise.before).then((shell) => {
      if (alive) setGoals(inspect(shell, exercise.tests));
    });
    return () => {
      alive = false;
    };
  }, [exercise, attempt]);

  function look(shell: Shell) {
    const next = inspect(shell, exercise.tests);
    setGoals(next);
    if (won || !next.every((one) => one.ok)) return;
    setWon(true);
    haptic("medium");
    if (!passed) {
      void onPass(shell.history.join("\n")).then((ok) => {
        if (!ok) toast("Réussi, mais pas enregistré. Vérifie ta connexion et recommence.", "err");
      });
    }
  }

  const reached = goals.filter((one) => one.ok).length;
  return (
    <div className="s18-ex">
      <LessonBody body={exercise.brief} words={[]} month={Math.ceil(day / 30)} />
      <Terminal key={`${day}-${attempt}`} before={exercise.before} onChange={look} />
      <p className="s18-ex__say" role="status" data-good={won || undefined}>
        {won ? "Exercice réussi." : passed ? "Tu as déjà réussi cet exercice." : `${reached} objectif${reached > 1 ? "s" : ""} atteint${reached > 1 ? "s" : ""} sur ${goals.length}`}
      </p>
      <Results results={goals} />
      <div className="s18-ex__go">
        <button type="button" className="s18-undo" onClick={() => { setAttempt((n) => n + 1); setWon(false); }}>Recommencer</button>
        <button type="button" className="s18-undo" aria-expanded={solution} onClick={() => setSolution((now) => !now)}>{solution ? "Cacher la solution" : "Voir une solution"}</button>
      </div>
      {solution ? <LessonBody body={[["pre", [["code", [exercise.solution]]]]]} words={[]} month={Math.ceil(day / 30)} /> : null}
    </div>
  );
}
