/**
 * Aperçu d'un article partagé — contrat commun au serveur et à l'écran.
 *
 * Deux responsabilités, volontairement séparées :
 *
 *  · `parseLinkPreview` lit les balises Open Graph d'un document HTML.
 *    C'est une fonction **pure** : elle ne fait aucun réseau, donc elle
 *    se teste sans serveur et ne peut pas devenir un vecteur SSRF.
 *  · `fetchLinkPreview` appelle notre route `/api/link-preview`, qui est
 *    la seule à sortir sur Internet. Le navigateur ne contacte jamais le
 *    site de l'article : l'image, elle, est chargée par le navigateur
 *    depuis le CDN du site, ce qui est le comportement attendu d'une
 *    carte d'article.
 *
 * Le texte stocké est borné aux mêmes longueurs que les contraintes de
 * la migration 082. Un titre de 4 000 caractères ne casse pas la base
 * (elle refuserait), il casse la carte : on tronque à la source.
 */

export interface LinkPreview {
  /** Adresse absolue de l'article. */
  url: string;
  title: string;
  description: string;
  /** Image distante, ou vide si le site n'en déclare pas. */
  image: string;
  /** Nom du site, ou son domaine. */
  site: string;
}

const MAX_TITLE = 300;
const MAX_DESCRIPTION = 500;
const MAX_URL = 2048;
const MAX_SITE = 120;

const ABSOLUTE_URL_RE = /https?:\/\/[^\s<>"'\u2019\u00ab\u00bb]+/i;

/** Première adresse absolue d'un texte, ponctuation finale retirée. */
export function firstUrl(text: string): string | null {
  const match = text.match(ABSOLUTE_URL_RE);
  if (!match) return null;
  const cleaned = match[0].replace(/[.,;:!?)\]}]+$/g, "");
  return normalizeUrl(cleaned);
}

/**
 * Normalise une adresse saisie.
 *
 * `example.com/article` devient `https://example.com/article` : on ne
 * demande pas à quelqu'un de taper un schéma pour partager un lien. Les
 * autres schémas (`javascript:`, `data:`, `file:`) sont refusés — un
 * `href` ne doit jamais exécuter ce qu'il contient.
 */
export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL) return null;

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname) return null;
    // Un nom d'hôte sans point n'est pas un site public (sauf localhost,
    // que le serveur refuse de toute façon : aucun intérêt à l'accepter ici).
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Domaine lisible : `www.example.com` → `example.com`. */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function clamp(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

/** Attributs d'une balise, quel que soit l'ordre ou le type de guillemets. */
function attributesOf(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tag)) !== null) {
    out[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return out;
}

function absoluteImage(raw: string, baseUrl: string): string {
  if (!raw) return "";
  try {
    const url = new URL(decodeEntities(raw.trim()), baseUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

/**
 * Extrait l'aperçu Open Graph d'un document HTML.
 *
 * Ordre de priorité : Open Graph, puis Twitter Card, puis les balises
 * HTML historiques. C'est l'ordre que les sites respectent eux-mêmes —
 * un site qui déclare `og:title` veut que ce soit ce titre-là qui
 * s'affiche, pas celui de l'onglet.
 *
 * Aucune dépendance, aucune exécution : le HTML est lu comme du texte.
 */
export function parseLinkPreview(html: string, url: string): LinkPreview {
  const fallbackSite = domainOf(url);
  const meta: Record<string, string> = {};

  const metaRe = /<meta\b[^>]*>/gi;
  let tag: RegExpExecArray | null;
  while ((tag = metaRe.exec(html)) !== null) {
    const attributes = attributesOf(tag[0]);
    const key = (attributes.property ?? attributes.name ?? attributes.itemprop ?? "").toLowerCase();
    const content = attributes.content;
    if (key && content !== undefined && meta[key] === undefined) {
      meta[key] = decodeEntities(content).trim();
    }
  }

  const documentTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";

  const title =
    meta["og:title"] ||
    meta["twitter:title"] ||
    decodeEntities(documentTitle).trim() ||
    fallbackSite;

  const description =
    meta["og:description"] ||
    meta["twitter:description"] ||
    meta["description"] ||
    "";

  const image =
    absoluteImage(
      meta["og:image:secure_url"] ||
        meta["og:image:url"] ||
        meta["og:image"] ||
        meta["twitter:image"] ||
        meta["twitter:image:src"] ||
        "",
      url,
    );

  const site = meta["og:site_name"] || meta["application-name"] || fallbackSite;

  return {
    url,
    title: clamp(title.replace(/\s+/g, " "), MAX_TITLE),
    description: clamp(description.replace(/\s+/g, " "), MAX_DESCRIPTION),
    image,
    site: clamp(site.replace(/\s+/g, " "), MAX_SITE),
  };
}

/**
 * Demande l'aperçu au serveur.
 *
 * Le serveur est **le seul** à sortir sur Internet : il vérifie le
 * schéma, résout le nom d'hôte et refuse les adresses privées. Une erreur
 * n'empêche jamais de publier : on partage alors le lien nu.
 */
export async function fetchLinkPreview(
  rawUrl: string,
): Promise<{ preview: LinkPreview | null; error: string | null }> {
  const url = normalizeUrl(rawUrl);
  if (!url) return { preview: null, error: "Adresse invalide" };

  try {
    const response = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { accept: "application/json" },
    });

    const body = (await response.json().catch(() => null)) as
      | { preview?: LinkPreview; error?: string }
      | null;

    if (!response.ok || !body?.preview) {
      return {
        preview: null,
        error: body?.error ?? "Aperçu indisponible — le lien reste publiable",
      };
    }

    return { preview: body.preview, error: null };
  } catch {
    return { preview: null, error: "Aperçu indisponible — le lien reste publiable" };
  }
}
