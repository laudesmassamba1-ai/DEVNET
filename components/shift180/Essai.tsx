"use client";

import { useState } from "react";
import { CodeEditor } from "@/components/CodeEditor";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Console } from "@/components/shift180/Results";
import { engineUrl, playHidden, SANDBOX, type Line } from "@/lib/cours/play";
import { Illisible, pageFor, type Kind } from "@/lib/cours/page";
import type { Lesson } from "@/lib/shift180/lesson";

type Code = NonNullable<Lesson["code"]>;

/** Le dernier composant écrit : c'est lui que le cours veut montrer. */
const componentOf = (text: string) => [...text.matchAll(/function\s+([A-Z]\w*)\s*\(/g)].at(-1)?.[1];

/** Le code de départ du cours, à modifier et à lancer librement. */
export function Essai({ code, day }: { code: Code; day: number }) {
  const [text, setText] = useState(code.text);
  const [page, setPage] = useState<{ text: string; run: number } | null>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const kind: Kind = code.lang === "html" ? "html" : code.lang === "jsx" || componentOf(code.text) ? "react" : "js";

  async function run() {
    const name = kind === "react" ? componentOf(text) : undefined;
    const tests = name ? `await monte(<${name} />);` : "";
    try {
      const made = await pageFor({ kind, before: "", tests }, text, engineUrl());
      if (kind !== "js") setPage((now) => ({ text: made, run: (now?.run ?? 0) + 1 }));
      setLines((await playHidden(made)).lines);
    } catch (error) {
      setLines([{ kind: "error", text: error instanceof Illisible ? error.message : "Le code ne s’est pas lancé. Vérifie ta connexion." }]);
    }
  }

  return (
    <div className="s18-ex">
      <CodeEditor path={`cours-${day}.${kind === "html" ? "html" : kind === "react" ? "jsx" : "js"}`} value={text} onChange={setText} onRun={() => void run()} rows={12} />
      <div className="s18-ex__go">
        <button type="button" className="btn pri lg" onClick={() => void run()}>
          <FxIcon name="play" size={18} />
          Lancer le code
        </button>
        {text !== code.text ? <button type="button" className="s18-undo" onClick={() => setText(code.text)}>Reprendre le code de départ</button> : null}
      </div>
      {page ? <iframe key={page.run} className="s18-screen" title="Résultat de ton code" sandbox={SANDBOX} srcDoc={page.text} /> : null}
      {lines ? <Console lines={lines} empty={kind === "js" ? "Rien dans la console." : undefined} /> : null}
    </div>
  );
}
