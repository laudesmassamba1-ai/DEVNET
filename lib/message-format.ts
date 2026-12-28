/**
 * La mise en forme d'un message : *gras*, _italique_, ~barré~, ||caché||,
 * `code`, un bloc entre trois accents graves, et « > » pour citer.
 *
 * Module pur : il rend un arbre de texte, jamais du HTML. Une adresse garde
 * tous ses caractères, même `_` et `~`.
 */
import { splitContent } from "@/lib/text";

export type Run =
  | { kind: "text" | "code"; text: string }
  | { kind: "bold" | "italic" | "strike" | "hidden"; runs: Run[] };
export type Block =
  | { kind: "code"; lang: string; text: string }
  | { kind: "quote" | "line"; runs: Run[] };

const MARKS: Record<string, "bold" | "italic" | "strike" | "hidden"> = {
  "**": "bold", "*": "bold", _: "italic", "~~": "strike", "~": "strike", "||": "hidden",
};
const CODE = /`([^`\n]+)`/;
/* La marque colle au mot des deux côtés : « 2 * 3 * 4 » et `__init__` restent tels quels. */
const STYLE = /(?<![\w*_~|])(\*\*|\|\||~~|[*_~])(?=[^\s*_~|])([^\n]*?[^\s*_~|]|[^\s*_~|])\1(?![\w*_~|])/;

/** Le même texte, où chaque adresse est remplacée par des signes neutres. */
function masked(text: string): string {
  return splitContent(text).map((part) => (part.href || part.tag || part.mention ? "x".repeat(part.text.length) : part.text)).join("");
}

export function inline(text: string, mask = masked(text)): Run[] {
  const code = CODE.exec(mask);
  const style = STYLE.exec(mask);
  const first = code && (!style || code.index <= style.index) ? code : style;
  if (!first) return text ? [{ kind: "text", text }] : [];
  const end = first.index + first[0].length;
  const before = inline(text.slice(0, first.index), mask.slice(0, first.index));
  const after = inline(text.slice(end), mask.slice(end));
  if (first === code) return [...before, { kind: "code", text: text.slice(first.index + 1, end - 1) }, ...after];
  const width = first[1].length;
  return [...before, { kind: MARKS[first[1]], runs: inline(text.slice(first.index + width, end - width), mask.slice(first.index + width, end - width)) }, ...after];
}

export function blocks(text: string): Block[] {
  const found: Block[] = [];
  const lines = (part: string) => {
    let kept: string[] = [];
    let quoted = false;
    const flush = () => {
      if (kept.length > 0) found.push({ kind: quoted ? "quote" : "line", runs: inline(kept.join("\n")) });
      kept = [];
    };
    for (const line of part.split("\n")) {
      const quote = /^> ?(.+)$/.exec(line);
      if (Boolean(quote) !== quoted) { flush(); quoted = Boolean(quote); }
      kept.push(quote ? quote[1] : line);
    }
    flush();
  };
  let at = 0;
  for (const fence of text.matchAll(/```([a-z0-9+#.-]{0,16})\n?([\s\S]*?)```/gi)) {
    if (!fence[2].trim()) continue;
    const before = text.slice(at, fence.index).replace(/\n$/, "");
    if (before) lines(before);
    // Sur une seule ligne, le premier mot est du code, pas un nom de langage.
    const oneLine = !fence[0].includes("\n");
    found.push({ kind: "code", lang: oneLine ? "" : fence[1].toLowerCase(), text: (oneLine ? fence[1] + fence[2] : fence[2]).replace(/\n$/, "") });
    at = fence.index + fence[0].length;
  }
  const rest = text.slice(at).replace(at > 0 ? /^\n/ : /(?!)/, "");
  if (rest) lines(rest);
  return found;
}

/** Un à trois emojis seuls s'affichent en grand. */
export const onlyEmojis = (text: string): boolean =>
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u.test(text.trim());

/** Le texte sans ses marques, pour un aperçu d'une ligne. */
export function plainText(text: string): string {
  const flat = (runs: Run[]): string => runs.map((run) => ("runs" in run ? (run.kind === "hidden" ? "•••" : flat(run.runs)) : run.text)).join("");
  return blocks(text).map((block) => (block.kind === "code" ? block.text : flat(block.runs))).join(" ").replace(/\s+/g, " ").trim();
}
