/**
 * `npx tsx scripts/import-shift180.ts <dépôt Shift180>` : reprendre les leçons.
 *
 * Lit une copie du dépôt ENFLESHHQ/Shift180 et écrit `public/cours/shift180/`.
 * L'import repose sur l'accord écrit d'Enflesh (voir docs/enflesh-integration.md).
 *
 * Rien n'est exécuté et aucun HTML ne sort d'ici : chaque leçon devient un arbre
 * de balises connues. Une balise ou un attribut inattendu arrête l'import, on ne
 * laisse pas passer ce qu'on n'a pas regardé.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Chapter, Lesson, LessonNode, Video, Word } from "../lib/shift180/lesson";

const root = process.argv[2] ?? "";
const OUT = path.join(process.cwd(), "public/cours/shift180");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const SIGNS: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', "#39": "'", nbsp: "\u00a0", rarr: "→", larr: "←", copy: "©", hellip: "…", times: "×" };
const decode = (text: string) =>
  text.replace(/&(#?\w+);/g, (whole, name: string) => {
    if (SIGNS[name]) return SIGNS[name];
    if (/^#\d+$/.test(name)) return String.fromCodePoint(Number(name.slice(1)));
    return whole;
  });

const TEXT = new Set(["b", "i", "code", "h3", "h4", "ul", "ol", "li", "p", "div", "small", "pre", "table", "thead", "tbody", "tr", "td", "th", "sup", "section", "figure", "figcaption", "a", "br"]);
const DRAWING = new Set(["svg", "g", "rect", "text", "tspan", "circle", "path", "line", "polyline", "polygon"]);
const SAME: Record<string, string> = { strong: "b", em: "i", h2: "h3" };
const DRAW_ATTR = new Set(["viewBox", "aria-label", "x", "y", "x1", "y1", "x2", "y2", "dx", "dy", "cx", "cy", "r", "rx", "ry", "width", "height", "d", "points", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity", "text-anchor", "font-size", "font-weight", "font-family", "transform"]);
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>/g;

/** Les pictogrammes en tête d'encadré : la mise en page de DevNet les remplace. */
const PICTO = /[\u{1F000}-\u{1FAFF}\u2600-\u26FF]\uFE0F?\s*/gu;

/* Ce que l'ouverture d'une balise referme d'elle-même, comme dans un navigateur. */
const ENDS: Record<string, { ends: string[]; within: string[] }> = {
  li: { ends: ["li"], within: ["ul", "ol"] },
  tr: { ends: ["tr"], within: ["table"] },
  td: { ends: ["td", "th"], within: ["tr"] },
  th: { ends: ["td", "th"], within: ["tr"] },
};
/** Les réparations faites, pour les annoncer : une leçon ne change pas en silence. */
export const repairs: string[] = [];

type Open = { tag: string; attrs: Record<string, string>; kids: LessonNode[] };

export function parse(html: string): LessonNode[] {
  const top: Open = { tag: "", attrs: {}, kids: [] };
  const stack = [top];
  html = html.replaceAll("<code=", "<code>");
  let from = 0;
  const say = (raw: string) => {
    const here = stack[stack.length - 1];
    const inCode = stack.some((one) => one.tag === "code" || one.tag === "pre");
    const text = inCode ? decode(raw) : decode(raw).replace(PICTO, "").replace(/\s+/g, " ");
    if (text === "" || (text === " " && ["", "ul", "ol", "table", "thead", "tbody", "tr", "div", "section", "figure", "svg", "g"].includes(here.tag))) return;
    here.kids.push(text);
  };
  const close = () => {
    const one = stack.pop()!;
    const node: LessonNode = Object.keys(one.attrs).length ? [one.tag, one.kids, one.attrs] : [one.tag, one.kids];
    stack[stack.length - 1].kids.push(node);
  };
  const upTo = (tag: string) => {
    while (stack[stack.length - 1].tag !== tag) close();
    close();
  };
  for (const match of html.matchAll(TAG)) {
    say(html.slice(from, match.index));
    from = match.index + match[0].length;
    const tag = SAME[match[2]] ?? match[2];
    if (!TEXT.has(tag) && !DRAWING.has(tag)) throw new Error(`Balise inattendue : ${match[0]}`);
    if (match[1]) {
      if (stack[stack.length - 1].tag !== tag) repairs.push(match[0]);
      if (stack.some((one) => one.tag === tag)) upTo(tag);
      continue;
    }
    const rule = ENDS[tag];
    if (rule) {
      const holder = stack.findLastIndex((one) => rule.within.includes(one.tag));
      const open = stack.findLastIndex((one) => rule.ends.includes(one.tag));
      if (open > holder) {
        repairs.push(match[0]);
        upTo(stack[open].tag);
      }
    }
    const attrs: Record<string, string> = {};
    for (const [, name, value] of match[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) {
      const clean = decode(value ?? "");
      if (DRAWING.has(tag)) {
        if (/url\(|script/i.test(clean)) continue;
        if (DRAW_ATTR.has(name)) attrs[name] = clean;
      } else if (name === "href" && tag === "a") {
        if (!/^https:\/\//.test(clean)) throw new Error(`Lien inattendu : ${clean}`);
        attrs.href = clean;
      } else if (name === "class" && clean === "keepnote") attrs.kind = "note";
      else if (name === "class" && clean === "lesson-pc-only") attrs.kind = "pratique";
    }
    stack.push({ tag, attrs, kids: [] });
    if (match[4] || tag === "br") close();
  }
  say(html.slice(from));
  if (stack.length > 1) repairs.push(`fin dans ${stack[stack.length - 1].tag}`);
  while (stack.length > 1) close();
  /* Des puces sans liste (jour 21) : elles se regroupent. */
  return top.kids.reduce<LessonNode[]>((out, node) => {
    const last = out.at(-1);
    if (typeof node === "string" || node[0] !== "li") out.push(node);
    else if (last && typeof last !== "string" && last[0] === "ul" && last[2]?.kind === "suite") last[1].push(node);
    else out.push(["ul", [node], { kind: "suite" }]);
    return out;
  }, []);
}

const plain = (html: string) => decode(html.replace(/<\/?(?:b|i|code|strong|em)>/g, "")).replace(PICTO, "").trim();

/* Les valeurs SQL : 'texte ''échappé''', NULL. */
const Q = "'(?:[^']|'')*'";
const value = (raw: string) => (raw === "NULL" ? null : raw.slice(1, -1).replaceAll("''", "'"));
/* Shift180 écrit ses points tantôt en phrases, tantôt en objets. */
type Point = string | { position: number; label: string; required: boolean };
type Content = { html: string; glossary?: Word[]; checklist?: Point[] };

function rowsOf(sql: string) {
  const cell = `(NULL|${Q})`;
  const row = new RegExp(`\\((\\d+),(${Q}),${cell},(${Q})(?:::jsonb)?,(${Q})(?:::jsonb)?,${cell},${cell},${cell},`, "g");
  return [...sql.matchAll(row)].map((m) => ({
    day: Number(m[1]),
    title: value(m[2])!,
    content: JSON.parse(value(m[4])!) as Content,
    code: value(m[8]) ?? "",
  }));
}

const videosOf = (list: { title: string; videoId: string; channel: string; channelLabel?: string }[]): Video[] =>
  list
    .filter((one) => /^[\w-]{11}$/.test(one.videoId))
    .map((one) => ({ id: one.videoId, title: one.title, by: one.channelLabel ?? (one.channel === "g" ? "Grafikart.fr" : "Graven - Développement") }));

const words = (list: Word[] = []) => list.map(({ term, definition }) => ({ term: plain(term), definition: plain(definition) }));
const points = (list: Point[] = []) =>
  list.map((one, i) => (typeof one === "string" ? { position: i + 1, label: plain(one), required: true } : { position: one.position, label: plain(one.label), required: one.required }));

function codeOf(text: string): Lesson["code"] {
  const clean = text.replace(PICTO, "").trimEnd();
  if (!clean.trim()) return null;
  const lang = /from ['"]react/.test(clean) || /<App\s*\/>/.test(clean) ? "jsx" : /^\s*</.test(clean) ? "html" : "javascript";
  return { lang, text: clean };
}

const save = (name: string, body: unknown) => writeFileSync(path.join(OUT, `${name}.json`), `${JSON.stringify(body)}\n`);

function main() {
  if (!root) throw new Error("Chemin du dépôt Shift180 attendu.");
  mkdirSync(OUT, { recursive: true });
  const lessons = new Map(rowsOf(read("supabase/migrations/20261128104500_shift180_original_course_content.sql")).map((one) => [one.day, one]));
  const videos = JSON.parse(read("src/lib/lessonVideos.json")) as Record<string, Parameters<typeof videosOf>[0]>;
  if (lessons.size !== 180) throw new Error(`180 leçons attendues, ${lessons.size} lues.`);

  /* La pratique sur ordinateur, ajoutée par Shift180 à la suite de douze leçons. */
  const extra = read("supabase/migrations/20261128130000_restore_original_lesson_html.sql");
  for (const [, day, html] of extra.matchAll(new RegExp(`\\((\\d+),('<section class="lesson-pc-only">(?:[^']|'')*')\\)`, "g"))) {
    lessons.get(Number(day))!.content.html += value(html);
  }

  const index = [...lessons.values()]
    .sort((a, b) => a.day - b.day)
    .map(({ day, title, content, code }) => {
      const monthNumber = Math.floor((day - 1) / 30) + 1;
      const checklist = points(content.checklist);
      const before = repairs.length;
      const body = parse(content.html);
      if (repairs.length > before) console.log(`jour ${day}, balisage réparé : ${repairs.slice(before).join(" ")}`);
      const lesson: Lesson = {
        body,
        words: words(content.glossary),
        videos: videosOf(videos[String(day)] ?? []),
        code: codeOf(code),
        /* Shift180 n'a rédigé que les 60 premiers jours : ensuite, un canevas. */
      };
      save(`jour-${day}`, lesson);
      return { dayNumber: day, monthNumber, title: plain(title), summary: null, checklist };
    });

  const optional = read("supabase/migrations/20261223101000_optional_architecture_course_content.sql");
  const chapterRow = new RegExp(`'architecture-ordinateurs', (\\d+), ${Q}, (${Q}),\\s*(${Q}),\\s*\\$json\\$([\\s\\S]*?)\\$json\\$::jsonb,\\s*\\$json\\$([\\s\\S]*?)\\$json\\$::jsonb,\\s*(\\d+),`, "g");
  const chapters = [...optional.matchAll(chapterRow)].map((m): Chapter => {
    const content = JSON.parse(m[4]) as Content;
    const lesson: Lesson = { body: parse(content.html), words: words(content.glossary), videos: videosOf(JSON.parse(m[5])), code: null };
    const number = Number(m[1]);
    save(`chapitre-${number}`, lesson);
    return { number, title: value(m[2])!, summary: value(m[3])!, minutes: Number(m[6]), keep: points(content.checklist).map((one) => one.label) };
  });
  if (chapters.length !== 12) throw new Error(`12 chapitres attendus, ${chapters.length} lus.`);

  const glossary = JSON.parse(read("content/shift180-source/glossary.json")) as Record<string, Word>;
  const lexicon = words(Object.values(glossary)).sort((a, b) => a.term.localeCompare(b.term, "fr", { sensitivity: "base" }));

  save("programme", { days: index, chapters });
  save("lexique", lexicon);
  writeFileSync(path.join(OUT, "LICENSE.txt"), read("LICENSE"));
  console.log(`${index.length} leçons, ${chapters.length} chapitres, ${lexicon.length} mots.`);
}

if (process.argv[1]?.endsWith("import-shift180.ts")) main();
