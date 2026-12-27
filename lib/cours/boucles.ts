/**
 * Une boucle qui ne finit pas gèlerait la page entière : on glisse un
 * `__tour()` dans la condition de chaque `while` et `for`. L'atelier y compte
 * le temps et lève une erreur lisible. Le reste du code ne bouge pas.
 */

/** Où finit ce qui commence en `i` : texte, commentaire, expression régulière. */
function past(text: string, i: number): number {
  const c = text[i];
  if (c === "/" && text[i + 1] === "/") return end(text.indexOf("\n", i), text);
  if (c === "/" && text[i + 1] === "*") return end(text.indexOf("*/", i + 2) + 1, text);
  if (c === "/") {
    if (!/(^|[(,=:[!&|?{};\n]|=>|return)\s*$/.test(text.slice(Math.max(0, i - 24), i))) return i + 1;
    let inside = false;
    for (let at = i + 1; at < text.length && text[at] !== "\n"; at += 1) {
      if (text[at] === "\\") at += 1;
      else if (text[at] === "[") inside = true;
      else if (text[at] === "]") inside = false;
      else if (text[at] === "/" && !inside) return at + 1;
    }
    return i + 1;
  }
  if (c === '"' || c === "'") {
    for (let at = i + 1; at < text.length && text[at] !== "\n"; at += 1) {
      if (text[at] === "\\") at += 1;
      else if (text[at] === c) return at + 1;
    }
    /* Une apostrophe dans du JSX : ce n'est pas un texte entre guillemets. */
    return i + 1;
  }
  for (let at = i + 1; at < text.length; at += 1) {
    if (text[at] === "\\") at += 1;
    else if (text[at] === "`") return at + 1;
    else if (text[at] === "$" && text[at + 1] === "{") at = close(text, at + 1);
  }
  return text.length;
}
const end = (at: number, text: string) => (at <= 0 ? text.length : at + 1);

/** La parenthèse ou l'accolade qui ferme celle en `i`. */
function close(text: string, i: number): number {
  let depth = 0;
  for (let at = i; at < text.length; ) {
    const c = text[at];
    if ("\"'`/".includes(c)) {
      at = past(text, at);
      continue;
    }
    if ("([{".includes(c)) depth += 1;
    if (")]}".includes(c) && --depth === 0) return at;
    at += 1;
  }
  return text.length;
}

function clauses(text: string): string[] {
  const parts: string[] = [];
  let from = 0;
  for (let at = 0; at < text.length; ) {
    if ("\"'`/".includes(text[at])) at = past(text, at);
    else if ("([{".includes(text[at])) at = close(text, at) + 1;
    else {
      if (text[at] === ";") {
        parts.push(text.slice(from, at));
        from = at + 1;
      }
      at += 1;
    }
  }
  return [...parts, text.slice(from)];
}

export function guardLoops(text: string): string {
  let out = "";
  for (let at = 0; at < text.length; ) {
    const c = text[at];
    if ("\"'`/".includes(c)) {
      const next = past(text, at);
      out += text.slice(at, next);
      at = next;
      continue;
    }
    const loop = /^(while|for)\s*\(/.exec(text.slice(at, at + 40));
    if (!loop || /[\w$.]/.test(text[at - 1] ?? "")) {
      out += c;
      at += 1;
      continue;
    }
    const open = at + loop[0].length - 1;
    const shut = close(text, open);
    if (shut >= text.length) return text;
    const inside = text.slice(open + 1, shut);
    const parts = clauses(inside);
    let next = guardLoops(inside);
    if (loop[1] === "while") next = `__tour(),(${next})`;
    else if (parts.length === 3) next = [parts[0], `__tour(),(${guardLoops(parts[1]).trim() || "true"})`, parts[2]].join(";");
    out += `${loop[0]}${next})`;
    at = shut + 1;
  }
  return out;
}

/** Dans une page, seuls les scripts tournent. */
export const guardPage = (html: string) => html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, open: string, code: string, shut: string) => open + guardLoops(code) + shut);
