import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { exportChunks } from "@/lib/data-export";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { serverSecurity } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };

/** Toutes les données du membre connecté, envoyées au fil de la lecture. */
export async function GET(): Promise<Response> {
  const me = await currentUserId();
  if (!me) return NextResponse.json({ error: "Session requise." }, { status: 401, headers });
  const limit = rateLimit(`export:${me}`, { limit: 5, windowMs: 60 * 60_000, blockMs: 60 * 60_000 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Tu as déjà exporté tes données plusieurs fois. Réessaie dans une heure." }, { status: 429, headers: { ...headers, ...rateLimitHeaders(limit) } });
  }
  let account: Record<string, unknown>;
  try {
    account = await serverSecurity.accountFacts(me);
  } catch {
    return NextResponse.json({ error: "L'export est indisponible, réessaie." }, { status: 503, headers });
  }
  const chunks = exportChunks(me, account);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await chunks.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
}
