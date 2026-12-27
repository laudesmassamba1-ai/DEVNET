/** La page isolée d'un exercice : le code du membre, puis les vérifications. */
import { guardLoops, guardPage } from "@/lib/cours/boucles";

export type Kind = "html" | "js" | "react" | "node" | "terminal";
export type Exercise = {
  kind: Kind;
  start: string;
  solution: string;
  /** Du JavaScript (`test("…", () => {…})`), ou des vérifications de terminal. */
  tests: string;
  /** Posé avant le code du membre : un faux serveur, des données. */
  before: string;
};

const safe = (text: string) => text.replace(/<\/(script)/gi, "<\\/$1");
const SHEET = "<style>body{margin:16px;font:16px/1.5 system-ui,sans-serif;color:#141210;background:#fff}button,input,select,textarea{font:inherit}</style>";
/* Un module se lit d'un bloc : les vérifications voient ses noms sans import. */
const open = (text: string) => text.replace(/^export default (\w+);?\s*$/gm, "").replace(/^export default (?=async|function|class)/gm, "").replace(/^export (?=const|let|var|async|function|class)/gm, "");

/* Les noms du correcteur passent devant ceux du membre, dans ses seules vérifications. */
const TOOLS = "const {ok,egal,leve,monte,demonte,$,$$,texte,bouton,clic,ecris,envoie,attends,style,regles,pause,dit,serveur,requete,bdd}=__outils;";
/* Le texte écrit par le membre, pour vérifier ce que la page ne montre plus. */
const sourceOf = (code: string) => `const source=${JSON.stringify(code).replace(/</g, "\\u003c")};`;

export class Illisible extends Error {}

/** JSX et `import` deviennent du JavaScript de navigateur. */
async function compile(text: string, strict: boolean): Promise<string> {
  const { default: ts } = await import("typescript");
  const out = ts.transpileModule(open(text), {
    fileName: "exercice.jsx",
    reportDiagnostics: strict,
    compilerOptions: { allowJs: true, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const wrong = out.diagnostics?.find((one) => one.category === ts.DiagnosticCategory.Error);
  if (wrong) {
    const line = wrong.file && wrong.start !== undefined ? wrong.file.getLineAndCharacterOfPosition(wrong.start).line + 1 : null;
    throw new Illisible(`${line ? `Ligne ${line} : ` : ""}${ts.flattenDiagnosticMessageText(wrong.messageText, " ")}`);
  }
  return out.outputText.replace(/^"use strict";\s*/, "").replace(/^Object\.defineProperty\(exports, "__esModule".*$/m, "");
}

export async function pageFor({ kind, before, tests }: Pick<Exercise, "kind" | "before" | "tests">, code: string, engine: string): Promise<string> {
  const head = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${SHEET}<script src="${engine}"></script></head>`;
  if (kind === "html") {
    return `${head}<script>${safe(before)}</script><body>${guardPage(code)}<script>addEventListener("load",()=>__joue((test)=>{${TOOLS}${sourceOf(code)}${safe(tests)}\n}))</script></body></html>`;
  }
  const guarded = guardLoops(code);
  let text = guarded;
  let checks = tests;
  if (kind !== "js" || /^\s*import\s/m.test(code)) {
    await compile(code, true);
    text = await compile(`${guarded}\n;__corrige(async (test) => {${TOOLS}${sourceOf(code)}\n${tests}\n});`, false);
    checks = "";
  }
  const run = checks ? `${text}\n;await (async()=>{${TOOLS}${sourceOf(code)}${checks}\n})();` : text;
  return `${head}<body><div id="racine"></div><script>${safe(before)}</script><script>__joue(async(test)=>{const exports={},module={exports};let __fin;const __corrige=(run)=>{__fin=run(test)};\n${safe(run)}\n;await __fin;})</script></body></html>`;
}
