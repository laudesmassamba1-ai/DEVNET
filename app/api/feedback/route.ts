/**
 * Réception des retours utilisateurs (bug, idée, question).
 *
 * Même contrainte que l'ingestion de télémétrie : pas de table nouvelle.
 * Le retour validé part sur une ligne `[feedback] …` — lisible par le
 * propriétaire via son drain — et, si `FEEDBACK_FORWARD_URL` est défini,
 * vers la boîte ou le webhook choisi. La réponse porte une référence que
 * la personne peut citer.
 *
 * Ce qui est nettoyé : la catégorie (liste fermée), les longueurs, les
 * caractères de contrôle, l'écran (normalisé) et le diagnostic
 * (environnement borné, trois erreurs au plus). Rien d'autre n'est accepté.
 */
import { NextRequest, NextResponse } from "next/server";
import { recordMetric } from "@/lib/metrics";
import {
  cleanTelemetryProps,
  redactScreen,
  type TelemetryValue,
} from "@/lib/telemetry-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 16_000;
const MAX_MESSAGE = 4_000;
const MAX_CONTACT = 200;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;
const KINDS = new Set(["bug", "idea", "question"]);

const NO_STORE = { "Cache-Control": "no-store" } as const;

type Diagnostics = {
  screen: string;
  appVersion: string;
  environment: Record<string, TelemetryValue>;
  errors: string[];
};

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

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

function cleanDiagnostics(raw: unknown): Diagnostics | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const errors = Array.isArray(record.errors)
    ? record.errors
        .filter((item): item is string => typeof item === "string")
        .slice(0, 3)
        .map((item) => cleanText(item, 300))
    : [];
  return {
    screen: redactScreen(typeof record.screen === "string" ? record.screen : "/"),
    appVersion: cleanText(record.appVersion, 24) || "inconnue",
    environment: cleanTelemetryProps(record.environment),
    errors,
  };
}

function reference(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `DN-${stamp}-${random}`;
}

async function forward(payload: unknown): Promise<void> {
  const url = process.env.FEEDBACK_FORWARD_URL;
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
    // Un webhook en panne ne doit pas faire perdre la référence à l'utilisateur.
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (isRateLimited(clientKey(request))) {
    return NextResponse.json(
      { error: "trop de retours en une minute" },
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
      { error: "message trop volumineux" },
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
      { error: "retour invalide" },
      { status: 400, headers: NO_STORE },
    );
  }

  const record = body as Record<string, unknown>;
  const kind = typeof record.kind === "string" ? record.kind : "";
  const message = cleanText(record.message, MAX_MESSAGE);

  if (!KINDS.has(kind)) {
    return NextResponse.json(
      { error: "catégorie inconnue" },
      { status: 422, headers: NO_STORE },
    );
  }
  if (message.length < 10) {
    return NextResponse.json(
      { error: "message trop court" },
      { status: 422, headers: NO_STORE },
    );
  }

  const ticket = {
    reference: reference(),
    kind,
    message,
    contact: cleanText(record.contact, MAX_CONTACT),
    screen: redactScreen(
      typeof record.screen === "string" ? record.screen : "/",
    ),
    diagnostics: cleanDiagnostics(record.diagnostics),
    consent: record.consent === true,
    receivedAt: new Date().toISOString(),
  };

  console.info(`[feedback] ${JSON.stringify(ticket)}`);
  recordMetric("feedback.received", 1, {
    kind,
    screen: ticket.screen,
    diagnostic: Boolean(ticket.diagnostics),
  });

  await forward({ source: "devnet", ...ticket });

  return NextResponse.json(
    { ok: true, reference: ticket.reference },
    { status: 202, headers: NO_STORE },
  );
}
