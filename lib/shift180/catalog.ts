/**
 * Le catalogue Shift180, lu par le serveur.
 *
 * Deux accès, ceux de l'application DevNet sur Enflesh Platform :
 *
 *  1. La clé historique `sh180_live_…` (droit `content:read`) : la seule qui
 *     donne les points à cocher de chaque jour.
 *  2. Enflesh API : `client_id` + `client_secret` contre un jeton court, puis
 *     la passerelle (droit `shift180.catalog.read`). Elle rend les jours sans
 *     leurs points, et prend le relais si la clé manque ou s'arrête.
 *
 * Ces secrets appartiennent à DevNet, pas au membre : ils ne vivent que dans
 * l'environnement serveur et ne sont jamais renvoyés. Une lecture sert à tout
 * le monde pendant une heure, et la dernière bonne lecture sert encore si
 * Shift180 ne répond plus.
 */
import type { Shift180Day } from "@/lib/shift180/course";

const KEY_URL = "https://yivntxzdlnsakbxwbzta.supabase.co/functions/v1/api/v1";
const GATEWAY_URL = "https://enflesh-api.pages.dev";
const FRESH_MS = 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const TIMEOUT_MS = 8000;
/** 180 jours : au-delà, un curseur qui tourne en rond serait une panne. */
const MAX_PAGES = 12;

export type CatalogResult =
  | { kind: "ok"; days: Shift180Day[] }
  | { kind: "unconfigured" }
  | { kind: "down" };

export type CatalogConfig = {
  app: { url: string; id: string; secret: string } | null;
  key: { url: string; key: string; publishable: string } | null;
};

export function catalogConfig(env: Record<string, string | undefined> = process.env): CatalogConfig | null {
  const read = (name: string) => (env[name] ?? "").trim();
  const base = (name: string, fallback: string) => read(name).replace(/\/+$/, "") || fallback;
  const id = read("SHIFT180_CLIENT_ID");
  const secret = read("SHIFT180_CLIENT_SECRET");
  const key = read("SHIFT180_API_KEY");
  const app = id && secret ? { url: base("SHIFT180_GATEWAY_URL", GATEWAY_URL), id, secret } : null;
  const legacy = key ? { url: base("SHIFT180_API_URL", KEY_URL), key, publishable: read("SHIFT180_PUBLISHABLE_KEY") } : null;
  return app || legacy ? { app, key: legacy } : null;
}

const SIGNS: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', "#39": "'", nbsp: " " };

/**
 * Shift180 met en forme ses points (`<b>`, `<code>`) et échappe le reste. On
 * garde le texte : la mise en forme s'en va d'abord, puis les signes échappés
 * reviennent, pour que `<code>&lt;img&gt;</code>` se lise « <img> ».
 */
const text = (value: unknown, max: number) =>
  typeof value === "string"
    ? value
        .replace(/<\/?(?:b|strong|i|em|u|code|kbd|br|span|small)\s*\/?>/gi, "")
        .replace(/&(lt|gt|amp|quot|#39|nbsp);/g, (_, name: string) => SIGNS[name])
        .trim()
        .slice(0, max)
    : "";

/** Les résumés posés par l'import de Shift180 ne disent rien de la leçon. */
const FILLER = /^Cours (?:détaillé )?du jour \d+\s*(?:—|,)\s*(?:canevas|importé)/i;
const whole = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;

/** La clé historique répond `{ days }`, la passerelle suit `{ data }`. */
function listOf(body: unknown): unknown[] | null {
  const root = body as { days?: unknown; data?: unknown } | null;
  const inner = root?.data as { days?: unknown } | undefined;
  return [root?.days, root?.data, inner?.days, body].find((one): one is unknown[] => Array.isArray(one)) ?? null;
}

/** Ne garde que ce que le contrat promet ; un jour mal formé est écarté. */
export function readDays(body: unknown): Shift180Day[] | null {
  const raw = listOf(body);
  if (!raw) return null;
  const days: Shift180Day[] = [];
  for (const item of raw as Record<string, unknown>[]) {
    const dayNumber = whole(item?.dayNumber ?? item?.day_number, 1, 180);
    const monthNumber = whole(item?.monthNumber ?? item?.month_number, 1, 6);
    const title = text(item?.title, 200);
    if (dayNumber === null || monthNumber === null || !title) continue;
    const checklist = (Array.isArray(item.checklist) ? (item.checklist as Record<string, unknown>[]) : [])
      .map((point) => ({
        position: whole(point?.position, 0, 1000),
        label: text(point?.label, 300),
        required: point?.required === true,
      }))
      .filter((point): point is Shift180Day["checklist"][number] => point.position !== null && point.label !== "")
      .sort((a, b) => a.position - b.position)
      .slice(0, 40);
    const summary = text(item.summary, 1200);
    days.push({ dayNumber, monthNumber, title, summary: summary && !FILLER.test(summary) ? summary : null, checklist });
  }
  return days.sort((a, b) => a.dayNumber - b.dayNumber);
}

const ask = (url: string, init: RequestInit) =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS), ...init });

/** Un code de refus, jamais un corps : il pourrait contenir un jeton. */
const refuse = (step: string, status: number) => {
  console.error(`[shift180] ${step} refusé (HTTP ${status})`);
  return null;
};

async function fromGateway({ url, id, secret }: NonNullable<CatalogConfig["app"]>): Promise<Shift180Day[] | null> {
  const granted = await ask(`${url}/v1/oauth/token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }),
  });
  if (!granted.ok) return refuse("jeton", granted.status);
  const token = ((await granted.json().catch(() => null)) as { access_token?: unknown } | null)?.access_token;
  if (typeof token !== "string" || !token) return refuse("jeton", 200);

  const days: Shift180Day[] = [];
  let cursor = "";
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const answer = await ask(`${url}/v1/products/shift180/catalog/days${query}`, {
      headers: { accept: "application/json", authorization: `Bearer ${token}` },
    });
    if (!answer.ok) return refuse("catalogue", answer.status);
    const body = (await answer.json().catch(() => null)) as { nextCursor?: unknown } | null;
    const read = readDays(body);
    if (!read) return refuse("catalogue", answer.status);
    days.push(...read);
    if (typeof body?.nextCursor !== "string" || !body.nextCursor || body.nextCursor === cursor) break;
    cursor = body.nextCursor;
  }
  return [...new Map(days.map((day) => [day.dayNumber, day])).values()].sort((a, b) => a.dayNumber - b.dayNumber);
}

async function fromKey({ url, key, publishable }: NonNullable<CatalogConfig["key"]>): Promise<Shift180Day[] | null> {
  const answer = await ask(`${url}/catalog/days`, {
    headers: { accept: "application/json", authorization: `Bearer ${key}`, ...(publishable ? { apikey: publishable } : {}) },
  });
  if (!answer.ok) return refuse("catalogue (clé)", answer.status);
  return readDays(await answer.json().catch(() => null));
}

let good: { at: number; days: Shift180Day[] } | null = null;
let failedAt = 0;
let running: Promise<CatalogResult> | null = null;

/** Une lecture sans mémoire : la clé, puis la passerelle Enflesh. */
export async function readCatalogOnce(config: CatalogConfig): Promise<Shift180Day[] | null> {
  const quiet = (error: unknown) => {
    console.error("[shift180] injoignable", error instanceof Error ? error.name : "");
    return null;
  };
  /* Une liste vide du premier accès laisse sa chance au second. */
  let days = config.key ? await fromKey(config.key).catch(quiet) : null;
  if (!days?.length && config.app) days = (await fromGateway(config.app).catch(quiet)) ?? days;
  return days;
}

async function read(config: CatalogConfig): Promise<CatalogResult> {
  const days = await readCatalogOnce(config);
  if (days) {
    good = { at: Date.now(), days };
    return { kind: "ok", days };
  }
  failedAt = Date.now();
  return good ? { kind: "ok", days: good.days } : { kind: "down" };
}

export async function shift180Catalog(config = catalogConfig()): Promise<CatalogResult> {
  if (!config) return { kind: "unconfigured" };
  const now = Date.now();
  if (good && now - good.at < FRESH_MS) return { kind: "ok", days: good.days };
  if (now - failedAt < RETRY_MS) return good ? { kind: "ok", days: good.days } : { kind: "down" };
  running ??= read(config).finally(() => {
    running = null;
  });
  return running;
}
