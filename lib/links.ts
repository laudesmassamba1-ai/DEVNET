/**
 * Liens d'un statut : une adresse devient une pastille cliquable, jamais
 * du texte mort. Un schéma manquant (`exemple.com`) est complété en
 * `https://` — c'est ce que le doigt tape, pas ce qu'un parseur attend.
 *
 * Rien de ce qui sort d'ici n'est `javascript:` ni `data:` : seuls http(s)
 * passent, et un hôte sans point est refusé (ce n'est pas un domaine).
 */
export function safeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || url.hostname.endsWith(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Adresses http(s) d'un texte, dans l'ordre, sans doublon ni ponctuation finale. */
export function extractLinks(text: string): string[] {
  const found = text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? [];
  const links: string[] = [];
  for (const candidate of found) {
    const clean = candidate.replace(/[.,;:!?)\]]+$/u, "");
    const safe = safeHttpUrl(clean);
    if (safe && !links.includes(safe)) links.push(safe);
  }
  return links;
}

/** Hôte lisible pour une pastille : « exemple.com ». */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
