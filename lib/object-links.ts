/** Reconnaître une adresse de DevNet dans un texte. Sans réseau : le serveur et la démonstration s'en servent aussi. */
import { splitContent } from "@/lib/text";

export type ObjectKind = "direct" | "publication" | "projet" | "lecon" | "chapitre" | "membre" | "communaute";
export type ObjectRef = { kind: ObjectKind; id: string; path: string };
const ROUTES: [ObjectKind, RegExp][] = [
  ["direct", /^\/live\/([\w-]{1,64})$/],
  ["publication", /^\/post\/([\w-]{1,64})$/],
  ["projet", /^\/projects\/([\w-]{1,64})$/],
  ["lecon", /^\/shift180\/jour\/(\d{1,3})$/],
  ["chapitre", /^\/shift180\/cours\/(\d{1,2})$/],
  ["membre", /^\/u\/([\w.%-]{1,64})$/],
  ["communaute", /^\/communities\/([\w-]{1,80})$/],
];

const HOSTS = new Set(["devnet-brown.vercel.app"]);
try {
  if (process.env.NEXT_PUBLIC_SITE_URL) HOSTS.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host);
} catch {
  /* adresse mal formée : seules les autres comptent */
}

/** L'objet désigné par une adresse, complète ou déjà réduite à son chemin. */
export function objectOf(raw: string): ObjectRef | null {
  let path = raw;
  if (!raw.startsWith("/")) {
    try {
      const url = new URL(raw);
      const here = typeof window !== "undefined" && url.host === window.location.host;
      if (!here && !HOSTS.has(url.host)) return null;
      path = url.pathname;
    } catch {
      return null;
    }
  }
  path = path.split(/[?#]/)[0].replace(/\/+$/, "");
  for (const [kind, shape] of ROUTES) {
    const id = shape.exec(path)?.[1];
    if (!id) continue;
    try {
      return { kind, id: decodeURIComponent(id), path };
    } catch {
      // « /u/%zz » : un code mal formé écrit par un membre reste un simple texte.
      return null;
    }
  }
  return null;
}

/** Les objets cités dans un texte, sans doublon. */
export function objectsIn(text: string, max = 2): ObjectRef[] {
  const found = new Map<string, ObjectRef>();
  for (const part of splitContent(text)) {
    const ref = part.href ? objectOf(part.href) : null;
    if (ref) found.set(ref.path, ref);
  }
  return [...found.values()].slice(0, max);
}

/** Le texte est-il seulement l'adresse d'un objet ? La carte suffit alors. */
export function onlyObject(text: string): boolean {
  const parts = splitContent(text).filter((part) => part.text.trim());
  return parts.length === 1 && Boolean(parts[0].href && objectOf(parts[0].href));
}
