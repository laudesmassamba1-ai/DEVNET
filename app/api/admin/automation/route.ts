/**
 * Administration des automatisations Cloudflare.
 *
 * La route ne parle jamais directement à Cloudflare depuis le navigateur :
 * elle lit `AUTOMATION_ADMIN_TOKEN` côté serveur et relaie les appels. L'URL
 * du Worker vient d'une variable d'environnement, jamais d'une entrée
 * utilisateur — pas de SSRF possible.
 *
 * Si le jeton n'est pas configuré, la réponse le dit (`configured: false`)
 * au lieu d'afficher un tableau de bord vide qui ressemblerait à une panne.
 */
import { NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_BASE = "https://devnet-automation.laudesmassamba1.workers.dev";

function baseUrl(): string {
  return (process.env.DEVNET_AUTOMATION_URL ?? DEFAULT_BASE).replace(/\/$/, "");
}

function token(): string {
  return process.env.AUTOMATION_ADMIN_TOKEN?.trim() ?? "";
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: ADMIN_NO_STORE });
}

async function worker(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("authorization", `Bearer ${token()}`);
  return fetch(`${baseUrl()}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  });
}

export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) return json({ error: admin.error }, admin.status);

  if (!token()) {
    return json({
      configured: false,
      error: "AUTOMATION_ADMIN_TOKEN absent côté application",
      baseUrl: baseUrl(),
    });
  }

  try {
    const [statusResponse, usageResponse] = await Promise.all([
      worker("/internal/status"),
      worker("/internal/usage"),
    ]);

    if (!statusResponse.ok) {
      return json(
        {
          configured: true,
          reachable: false,
          status: statusResponse.status,
          error: "le Worker refuse ou ne répond pas",
          baseUrl: baseUrl(),
        },
        503,
      );
    }

    const status = (await statusResponse.json()) as Record<string, unknown>;
    const usage = usageResponse.ok
      ? ((await usageResponse.json()) as Record<string, unknown>)
      : { usage: [] };

    return json({ configured: true, reachable: true, baseUrl: baseUrl(), status, usage });
  } catch (error) {
    return json(
      {
        configured: true,
        reachable: false,
        error: error instanceof Error ? error.message : "Worker injoignable",
        baseUrl: baseUrl(),
      },
      503,
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) return json({ error: admin.error }, admin.status);
  if (!token()) return json({ error: "automatisation non configurée" }, 503);

  const body = (await request.json().catch(() => null)) as { eventId?: string } | null;
  const eventId = body?.eventId;
  if (!eventId || !/^[0-9a-f-]{36}$/i.test(eventId)) {
    return json({ error: "eventId invalide" }, 400);
  }

  try {
    const response = await worker("/internal/replay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventId }),
    });
    const result = await response.json().catch(() => ({}));
    return json(result, response.status);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "rejeu impossible" },
      503,
    );
  }
}
