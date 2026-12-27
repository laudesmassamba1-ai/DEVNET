/**
 * `npm run cours` : fabrique les leçons et exercices écrits par DevNet.
 *
 * Lit `content/cours/*.md`, écrit `public/cours/devnet/` et compile l'atelier.
 * Les fichiers de Shift180 (`public/cours/shift180/`) ne sont jamais touchés :
 * les deux auteurs restent séparés.
 *
 *   # 61 | Titre                    une journée
 *   (texte : ## titre, - liste, 1. liste, > note, | tableau |, ```code```)
 *   @points  - à cocher             seulement pour une leçon complète
 *   @exercice react                 html, js, react, node ou terminal
 *   (consigne)
 *   @avant / @depart / @solution / @tests
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { buildSync } from "esbuild";
import type { Kind } from "../lib/cours/page";
import type { LessonNode } from "../lib/shift180/lesson";

const KINDS: Kind[] = ["html", "js", "react", "node", "terminal"];
export type Day = {
  day: number;
  title: string;
  body: LessonNode[];
  points: string[];
  exercise: { kind: Kind; brief: LessonNode[]; before: string; start: string; solution: string; tests: string };
};

function inline(text: string): LessonNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (part.startsWith("`") ? ["code", [part.slice(1, -1)]] : part.startsWith("**") ? ["b", inline(part.slice(2, -2))] : part));
}
export function markdown(text: string): LessonNode[] {
  const out: LessonNode[] = [];
  const lines = text.trim().split("\n");
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const take = (test: RegExp) => {
      const got: string[] = [];
      while (i < lines.length && test.test(lines[i])) got.push(lines[i++].replace(test, ""));
      return got;
    };
    if (!line.trim()) i += 1;
    else if (line.startsWith("```")) {
      const end = lines.indexOf("```", i + 1);
      if (end < 0) throw new Error(`Bloc de code non fermé : ${line}`);
      out.push(["pre", [["code", [lines.slice(i + 1, end).join("\n")]]]]);
      i = end + 1;
    } else if (line.startsWith("## ")) out.push(["h3", inline(lines[i++].slice(3))]);
    else if (line.startsWith("> ")) out.push(["div", inline(take(/^> /).join(" ")), { kind: "note" }]);
    else if (line.startsWith("- ")) out.push(["ul", take(/^- /).map((one) => ["li", inline(one)] as LessonNode)]);
    else if (/^\d+\. /.test(line)) out.push(["ol", take(/^\d+\. /).map((one) => ["li", inline(one)] as LessonNode)]);
    else if (line.startsWith("|")) {
      const [head, , ...rows] = take(/^\|/).map((one) => one.replace(/\|\s*$/, "").split("|").map((cell) => cell.trim()));
      const row = (cells: string[], tag: string) => ["tr", cells.map((cell) => [tag, inline(cell)] as LessonNode)] as LessonNode;
      out.push(["table", [["thead", [row(head, "th")]], ["tbody", rows.map((one) => row(one, "td"))]]]);
    } else out.push(["p", inline(take(/^(?!```|## |> |- |\d+\. |\||\s*$)/).join(" "))]);
  }
  return out;
}

export function readDays(text: string): Day[] {
  return text.split(/^# (?=\d+ \|)/m).slice(1).map((block) => {
    const [head, ...rest] = block.split("\n");
    const [number, title] = head.split("|").map((one) => one.trim());
    const parts: Record<string, string> = {};
    let name = "texte";
    let kind = "";
    for (const line of rest) {
      const mark = line.match(/^@(points|exercice|avant|depart|solution|tests)(?: (\w+))?$/);
      if (mark) {
        name = mark[1];
        kind = mark[2] ?? kind;
        if (name in parts) throw new Error(`Jour ${number} : @${name} en double.`);
        parts[name] = "";
      } else parts[name] = `${parts[name] ?? ""}${line}\n`;
    }
    const get = (key: string) => (parts[key] ?? "").replace(/^\n+|\s+$/g, "");
    if (!KINDS.includes(kind as Kind)) throw new Error(`Jour ${number} : genre d'exercice « ${kind} » inconnu.`);
    for (const key of ["exercice", "solution", "tests"]) if (!get(key)) throw new Error(`Jour ${number} : @${key} manque.`);
    return {
      day: Number(number),
      title,
      body: markdown(get("texte")),
      points: get("points").split("\n").filter(Boolean).map((one) => one.replace(/^- /, "")),
      exercise: { kind: kind as Kind, brief: markdown(get("exercice")), before: get("avant"), start: get("depart"), solution: get("solution"), tests: get("tests") },
    };
  });
}
export const allDays = () => readdirSync("content/cours").filter((one) => one.endsWith(".md")).sort().flatMap((one) => readDays(readFileSync(`content/cours/${one}`, "utf8"))).sort((a, b) => a.day - b.day);

export function buildEngine(target = "public/cours/atelier.js") {
  buildSync({ entryPoints: ["lib/cours/atelier/moteur.ts"], bundle: true, minify: true, format: "iife", target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, outfile: target, logLevel: "error", logOverride: { "empty-import-meta": "silent" } });
}
if (process.argv[1]?.endsWith("build-cours.ts")) {
  const days = allDays();
  const home = "public/cours/devnet";
  rmSync(home, { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  for (const { day, body, exercise } of days) writeFileSync(`${home}/jour-${day}.json`, JSON.stringify({ body, exercise }));
  writeFileSync(`${home}/programme.json`, JSON.stringify(days.filter((one) => one.points.length).map(({ day, title, points }) => ({ day, title, points }))));
  buildEngine();
  console.log(`${days.length} journées, dont ${days.filter((one) => one.body.length).length} leçons écrites par DevNet.`);
}
