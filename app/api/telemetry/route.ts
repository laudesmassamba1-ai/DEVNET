/**
 * Ingestion de la télémétrie produit.
 *
 * Les événements sont **persistés** dans `public.telemetry_events` par la
 * fonction bornée `record_telemetry_batch` (migration 098), puis résumés en
 * une ligne de journal (`[telemetry] …`) pour le drain de l'hébergeur.
 *
 * La persistance est un confort : sans base joignable, le lot est accepté et
 * journalisé, jamais refusé. Un incident de stockage ne doit pas casser le
 * collecteur du navigateur ni remplir sa file locale.
 *
 * Deux sorties optionnelles, côté serveur uniquement :
 *  - `TELEMETRY_FORWARD_URL` : recopie le lot vers un collecteur externe
 *    (drain, stockage objet) sans qu'aucun SDK ne touche le navigateur ;
 *  - le journal applicatif, toujours.
 *
 * Ce qui est refusé : un corps trop gros, plus de 50 événements, un lot
 * répété plus de 60 fois par minute et par adresse. Un client compromis ne
 * doit pas pouvoir noyer le journal.
 */
import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { recordMetric } from "@/lib/metrics";
import { parseTelemetryEvent, type IncomingTelemetryEvent } from "@/lib/telemetry-schema";
import { withAnon } from "@/platform/infrastructure/postgres/with-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 64_000;
const MAX_EVENTS = 50;
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

const NO_STORE = { "Cache-Control": "no-store" } as const;

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const address =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  return address.slice(0, 64);
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (buckets.size > 5_000) buckets.clear();
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT;
}

function shortId(value: unknown): string {
  return typeof value === "string" ? value.slice(0, 8) : "inconnu";
}

async function forward(payload: unknown): Promise<void> {
  const url = process.env.TELEMETRY_FORWARD_URL;
  if (!url) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2_500);
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    // Le drain externe est un confort, pas une dépendance : son échec ne
    // fait pas échouer l'ingestion locale.
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Écrit le lot en base, sans jamais faire échouer l'ingestion.
 *
 * La fonction SQL revalide chaque ligne : type d'événement, nom, session,
 * horodatage et taille des propriétés. Un lot partiellement invalide est
 * tronqué, pas rejeté en bloc.
 */
async function persist(
  events: IncomingTelemetryEvent[],
  device: string,
  session: string,
  userId: string | null,
): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) return;
  try {
    await withAnon((query) =>
      query<{ inserted: number }>(
        `select public.record_telemetry_batch($1, $2, $3, $4::jsonb) as inserted`,
        [userId, device, session, JSON.stringify(events)],
      ),
    );
  } catch (error) {
    console.error(
      "[telemetry] persistance impossible",
      error instanceof Error ? error.message : "erreur inconnue",
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (isRateLimited(clientKey(request))) {
    return NextResponse.json(
      { error: "trop de lots" },
      { status: 429, headers: NO_STORE },
    );
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json(
      { error: "corps illisible" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (raw.length > MAX_BYTES) {
    return NextResponse.json(
      { error: "lot trop volumineux" },
      { status: 413, headers: NO_STORE },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "JSON invalide" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "lot invalide" },
      { status: 400, headers: NO_STORE },
    );
  }

  const record = body as Record<string, unknown>;
  const list = Array.isArray(record.events) ? record.events.slice(0, MAX_EVENTS) : [];
  if (list.length === 0) {
    return NextResponse.json({ ok: true, accepted: 0 }, { headers: NO_STORE });
  }

  const now = Date.now();
  const events = list
    .map((item) => parseTelemetryEvent(item, now))
    .filter((item): item is IncomingTelemetryEvent => item !== null);

  if (events.length === 0) {
    return NextResponse.json(
      { error: "aucun événement lisible" },
      { status: 422, headers: NO_STORE },
    );
  }

  const names: Record<string, number> = {};
  for (const event of events) {
    names[event.name] = (names[event.name] ?? 0) + 1;
  }
  const errors = events.filter((event) => event.kind === "error").length;
  const first = events[0];
  const last = events[events.length - 1];

  console.info(
    `[telemetry] ${JSON.stringify({
      device: shortId(record.device),
      session: shortId(record.session),
      count: events.length,
      errors,
      names,
      firstAt: new Date(first.at).toISOString(),
      lastAt: new Date(last.at).toISOString(),
    })}`,
  );
  recordMetric("telemetry.events", events.length, {
    errors,
    screens: Object.keys(names).length,
  });

  const userId = await currentUserId().catch(() => null);
  await persist(
    events,
    typeof record.device === "string" ? record.device.slice(0, 64) : "",
    first.session,
    userId,
  );

  await forward({
    source: "devnet",
    receivedAt: new Date(now).toISOString(),
    device: shortId(record.device),
    session: shortId(record.session),
    events,
  });

  return NextResponse.json(
    { ok: true, accepted: events.length },
    { status: 202, headers: NO_STORE },
  );
}
