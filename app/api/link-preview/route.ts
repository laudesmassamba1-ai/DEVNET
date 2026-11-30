/**
 * Aperçu d'un article — la seule sortie réseau vers un site tiers.
 *
 * Une publication qui partage un lien affiche son image et son titre. Le
 * navigateur ne va pas chercher ces métadonnées lui-même : il ne peut pas
 * (CORS) et il ne devrait pas (une requête par carte, vers un tiers, avec
 * l'IP du lecteur). C'est donc le serveur qui lit la page, une fois, et
 * recopie cinq champs.
 *
 * Trois garde-fous, parce qu'une route qui va chercher une adresse
 * fournie par l'utilisateur est un vecteur SSRF classique :
 *
 *  1. Session obligatoire — pas d'aperçu pour un visiteur anonyme, sauf
 *     en mode démonstration forcé, où la session vit dans le navigateur
 *     et n'existe pas côté serveur (voir `GET`).
 *  2. Adresse publique seulement : schéma http(s), nom résolu par DNS,
 *     aucune adresse privée, aucune redirection vers une adresse privée.
 *  3. Lecture bornée : 6 s, 512 Ko, contenu HTML uniquement. Une page de
 *     300 Mo n'est pas un aperçu.
 *
 * Les mêmes protections ne vivent **que** ici : `lib/link-preview.ts`
 * ne fait aucun réseau.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { domainOf, normalizeUrl, parseLinkPreview, type LinkPreview } from "@/lib/link-preview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const TIMEOUT_MS = 6_000;
const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_LIMIT = 200;

/** Cache mémoire borné : un fil qui recharge la même carte ne rescanne pas. */
const cache = new Map<string, { at: number; preview: LinkPreview }>();

function cached(url: string): LinkPreview | null {
  const hit = cache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(url);
    return null;
  }
  return hit.preview;
}

function remember(url: string, preview: LinkPreview): void {
  cache.set(url, { at: Date.now(), preview });
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

class PreviewError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "PreviewError";
  }
}

function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 6) {
    const value = address.toLowerCase();
    if (value === "::" || value === "::1") return true;
    if (value.startsWith("fe80") || value.startsWith("fc") || value.startsWith("fd")) return true;
    const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }

  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return true;

  return (
    parts[0] === 0 ||
    parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) ||
    parts[0] >= 224
  );
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/\.$/, "");

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home")
  ) {
    throw new PreviewError(400, "Adresse locale refusée");
  }

  if (isIP(host) !== 0) {
    if (isPrivateAddress(host)) throw new PreviewError(400, "Adresse privée refusée");
    return;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new PreviewError(400, "Site introuvable");
  }

  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new PreviewError(400, "Adresse privée refusée");
  }
}

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      chunks.push(value.slice(0, Math.max(0, MAX_BYTES - (total - value.byteLength))));
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
  }

  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
}

async function loadPreview(rawUrl: string): Promise<LinkPreview> {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) throw new PreviewError(400, "Adresse invalide");

  let current = new URL(normalized);
  let response: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (current.protocol !== "https:" && current.protocol !== "http:") {
      throw new PreviewError(400, "Schéma refusé");
    }
    await assertPublicHost(current.hostname);

    try {
      response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          accept: "text/html,application/xhtml+xml",
          // Un User-Agent identifiable : un site peut refuser un client
          // inconnu, mais il ne doit pas nous prendre pour un navigateur.
          "user-agent": "DevNet-LinkPreview/1.0 (+https://devnet.app)",
        },
      });
    } catch {
      throw new PreviewError(502, "Le site ne répond pas");
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new PreviewError(502, "Redirection invalide");
      if (hop === MAX_REDIRECTS) throw new PreviewError(502, "Trop de redirections");
      current = new URL(location, current);
      continue;
    }

    break;
  }

  if (!response) throw new PreviewError(502, "Le site ne répond pas");
  if (!response.ok) throw new PreviewError(502, `Le site répond ${response.status}`);

  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("html") && !contentType.includes("xml")) {
    const site = domainOf(current.toString());
    return { url: current.toString(), title: site, description: "", image: "", site };
  }

  const html = await readLimited(response);
  return parseLinkPreview(html, current.toString());
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const reader = await currentUserId();
  // En démonstration, il n'y a **pas de session serveur** : le compte est
  // choisi dans le navigateur et vit dans `localStorage`. Exiger un
  // cookie ici rendait l'aperçu systématiquement inaccessible alors que
  // l'écran affichait un utilisateur connecté — le compositeur répondait
  // « Connecte-toi » à quelqu'un qui venait de le faire.
  //
  // L'exemption est réservée au mode démo explicitement forcé ; elle ne
  // touche ni les contrôles d'hôte public, ni les limites de lecture, qui
  // restent la vraie barrière SSRF. En production, sans session, la
  // route refuse toujours.
  const demo = process.env.NEXT_PUBLIC_FORCE_DEMO === "true";
  if (!reader && !demo) {
    return NextResponse.json(
      { error: "Connecte-toi pour ajouter un aperçu" },
      { status: 401, headers: NO_STORE },
    );
  }

  const raw = request.nextUrl.searchParams.get("url") ?? "";
  const normalized = normalizeUrl(raw);
  if (!normalized) {
    return NextResponse.json({ error: "Adresse invalide" }, { status: 400, headers: NO_STORE });
  }

  const hit = cached(normalized);
  if (hit) {
    return NextResponse.json(
      { preview: hit },
      { headers: { "Cache-Control": "private, max-age=3600" } },
    );
  }

  try {
    const preview = await loadPreview(normalized);
    remember(normalized, preview);
    return NextResponse.json(
      { preview },
      { headers: { "Cache-Control": "private, max-age=3600" } },
    );
  } catch (error) {
    if (error instanceof PreviewError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE },
      );
    }
    console.error(
      "[link-preview] lecture impossible",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json(
      { error: "Aperçu indisponible" },
      { status: 502, headers: NO_STORE },
    );
  }
}
