/**
 * Un seul appel pour tout ce qui peut avoir changé sous les yeux du membre.
 *
 * Il remplace les relectures complètes du fil, des messages, des groupes, de la
 * cloche et de la sonnerie. La réponse ne porte que les nouveautés.
 */
import { NextResponse, after } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { noteSeen } from "@/lib/messages-server";
import { lineTicket } from "@/lib/news/line";
import { readNews } from "@/lib/news/server";
import { MAX_WATCHES, type NewsReply, type NewsRequest } from "@/lib/news/watched";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

const short = (value: unknown): value is string => typeof value === "string" && value.length <= 160;

function readAsk(body: unknown): NewsRequest | null {
  if (!body || typeof body !== "object") return null;
  const { w, line } = body as { w?: unknown; line?: unknown };
  if (!Array.isArray(w) || w.length > MAX_WATCHES) return null;
  const fits = w.every((one) =>
    Array.isArray(one) && short(one[0]) && (one[1] === null || short(one[1])) && (one[2] === null || short(one[2])));
  return fits ? { w: w.map((one) => [one[0], one[1], one[2]]), line: line === true } : null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const ask = readAsk(await request.json().catch(() => null));
  if (!ask) return NextResponse.json({ error: "demande illisible" }, { status: 400, headers: NO_STORE });
  try {
    const userId = await currentUserId();
    if (!userId) return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
    after(() => noteSeen(userId));
    const reply: NewsReply = await readNews(userId, ask.w);
    if (ask.line) reply.line = lineTicket(userId);
    return NextResponse.json(reply, { headers: NO_STORE });
  } catch (error) {
    console.error("[nouveau] lecture impossible", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "nouveautés indisponibles" }, { status: 503, headers: NO_STORE });
  }
}
