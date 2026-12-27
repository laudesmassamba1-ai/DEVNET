"use client";

import { Fragment, createElement, useState, type ReactNode } from "react";
import { CodeBlock } from "@/components/CodeBlock";
import { Sheet } from "@/components/Sheet";
import { toneOf } from "@/components/shift180/CourseList";
import type { LessonNode, Word } from "@/lib/shift180/lesson";

/* Les seules balises qu'une leçon peut poser. Le reste se lit comme du texte. */
const PLAIN = new Set(["b", "i", "code", "h4", "ul", "ol", "li", "p", "small", "tr", "td", "th", "thead", "tbody", "sup", "section", "br", "figcaption"]);
const DRAWN = new Set(["svg", "g", "rect", "text", "tspan", "circle", "path", "line", "polyline", "polygon"]);
const camel = (name: string) => (name.startsWith("aria-") ? name : name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()));

const textOf = (nodes: LessonNode[]): string => nodes.map((one) => (typeof one === "string" ? one : one[0] === "br" ? "\n" : textOf(one[1]))).join("");

/** Le langage d'un extrait, à ses premiers signes : Shift180 ne le dit pas. */
function langOf(code: string): string {
  if (/^\s*</.test(code)) return "html";
  if (/^\s*(?:\$ |npm |npx |git |cd |node |mkdir |ssh)/m.test(code)) return "bash";
  if (/\b(?:const|let|function|=>|console\.|return|import|await|class)\b|=>/.test(code)) return "javascript";
  if (/^\s*(?:SELECT|INSERT|CREATE|UPDATE|DELETE)\b/im.test(code)) return "sql";
  if (/[.#@\w-]+\s*\{[^}]*:[^}]*[;}]/.test(code)) return "css";
  return "text";
}

/**
 * Une leçon. Le premier passage d'un mot du lexique s'ouvre au toucher : on
 * apprend sans quitter sa phrase.
 */
export function LessonBody({ body, words, month }: { body: LessonNode[]; words: Word[]; month: number }) {
  const [word, setWord] = useState<Word | null>(null);
  const [open, setOpen] = useState(false);
  const left = new Map(words.map((one) => [one.term.toLowerCase(), one]));
  const terms = words.map((one) => one.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const finder = terms.length ? new RegExp(`(?<![\\p{L}\\d])(${terms.join("|")})(?![\\p{L}\\d])`, "giu") : null;

  function prose(text: string): ReactNode {
    if (!finder) return text;
    const out: ReactNode[] = [];
    let from = 0;
    for (const match of text.matchAll(finder)) {
      const known = left.get(match[0].toLowerCase());
      if (!known) continue;
      left.delete(match[0].toLowerCase());
      out.push(
        text.slice(from, match.index),
        <button
          key={match.index}
          type="button"
          className="s18-word"
          onClick={() => {
            setWord(known);
            setOpen(true);
          }}
        >
          {match[0]}
        </button>,
      );
      from = match.index + match[0].length;
    }
    return out.length ? [...out, text.slice(from)] : text;
  }

  function draw(nodes: LessonNode[], quiet = false): ReactNode {
    return nodes.map((node, i) => {
      if (typeof node === "string") return <Fragment key={i}>{quiet ? node : prose(node)}</Fragment>;
      const [tag, kids, attrs = {}] = node;
      if (tag === "pre") {
        const code = textOf(kids).replace(/^\n+|\s+$/g, "");
        return <CodeBlock key={i} code={code} lang={langOf(code)} label={`Exemple ${i + 1}`} />;
      }
      if (tag === "h3") return <h2 key={i}>{draw(kids, true)}</h2>;
      if (tag === "table") {
        return (
          <div key={i} className="s18-table" role="region" aria-label="Tableau" tabIndex={0}>
            <table>{kids.some((one) => typeof one !== "string" && one[0] === "tr") ? <tbody>{draw(kids)}</tbody> : draw(kids)}</table>
          </div>
        );
      }
      if (tag === "a") {
        return (
          <a key={i} href={attrs.href} target="_blank" rel="noreferrer">
            {draw(kids, true)}
          </a>
        );
      }
      if (tag === "figure") return <figure key={i} className="s18-fig">{draw(kids, true)}</figure>;
      if (attrs.kind === "note") return <div key={i} className="s18-note">{draw(kids)}</div>;
      if (attrs.kind === "pratique") return <section key={i} className="s18-pc">{draw(kids)}</section>;
      if (tag === "br") return <br key={i} />;
      if (DRAWN.has(tag)) {
        const props = Object.fromEntries(Object.entries(attrs).map(([name, value]) => [camel(name), value]));
        return createElement(tag, { key: i, ...props, ...(tag === "svg" ? { role: "img" } : {}) }, ...[draw(kids, true)].flat());
      }
      return createElement(PLAIN.has(tag) ? tag : "div", { key: i }, draw(kids, quiet || tag === "code"));
    });
  }

  return (
    <div className="s18-text" style={toneOf(month)}>
      {draw(body)}
      <Sheet open={open} onClose={() => setOpen(false)} title={word?.term ?? "Lexique"}>
        <p className="s18-def">{word?.definition}</p>
      </Sheet>
    </div>
  );
}
