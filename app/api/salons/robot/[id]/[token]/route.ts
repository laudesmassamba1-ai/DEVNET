/** Écrire dans un canal depuis un outil : intégration continue, alerte, script. */
import { after, NextResponse } from "next/server";
import { robotSays } from "@/lib/groups/robots-server";
import { tellLine } from "@/lib/news/line";
import { rateLimit } from "@/lib/security/rate-limit";
import { hasDatabaseUrl } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" } as const;
const no = (status: number, error: string, more: Record<string, string> = {}) => NextResponse.json({ error }, { status, headers: { ...NO_STORE, ...more } });

export async function POST(request: Request, { params }: { params: Promise<{ id: string; token: string }> }): Promise<NextResponse> {
  const { id, token } = await params;
  if (!UUID.test(id) || !/^[0-9a-f]{64}$/.test(token) || !hasDatabaseUrl()) return no(404, "Ce robot n'existe pas ou plus.");
  const limit = rateLimit(`robot:${id}`, { limit: 30, windowMs: 60_000, blockMs: 30_000 });
  if (!limit.allowed) return no(429, "Trente messages par minute au plus.", { "Retry-After": String(limit.retryAfterSeconds) });
  const raw = await request.text().catch(() => "");
  if (raw.length > 20_000) return no(413, "Message trop long.");
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(raw);
    body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return no(400, "Envoie un JSON avec un champ « text ».");
  }
  try {
    const said = await robotSays(id, token, body);
    if (!said.ok) return no(said.status, said.error);
    after(async () => { await Promise.all([said.after(), tellLine()]); });
    return NextResponse.json({ id: said.id }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.error("[robot]", error instanceof Error ? error.message : String(error));
    return no(503, "Le message n'est pas parti, réessaie.");
  }
}
