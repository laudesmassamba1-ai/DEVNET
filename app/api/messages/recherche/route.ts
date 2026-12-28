/** Chercher un mot dans ses messages privés ou dans un salon. */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { searchMessages } from "@/lib/messages-server";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const text = (value: unknown, max: number): string | null => (typeof value === "string" && value.length <= max ? value : null);

/** En POST : les mots cherchés ne traînent pas dans une adresse. */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const words = text(body?.words, 100)?.trim();
  if (!words || words.length < 2) return NextResponse.json({ hits: [], next: null }, { headers: NO_STORE });
  try {
    const userId = await currentUserId();
    if (!userId) return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
    const limit = rateLimit(`messages:search:${userId}`, { limit: 40, windowMs: 60_000, blockMs: 20_000 });
    if (!limit.allowed) return NextResponse.json({ error: "Attends un instant avant de chercher encore." }, { status: 429, headers: NO_STORE });
    const before = text(body?.before, 40);
    const page = await searchMessages(userId, {
      words,
      where: body?.where === "salon" ? "salon" : "prive",
      place: text(body?.place, 120),
      before: before && Number.isFinite(Date.parse(before)) ? before : null,
    });
    return NextResponse.json(page, { headers: NO_STORE });
  } catch (error) {
    console.error("[recherche] messages", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "La recherche n'a pas marché, réessaie." }, { status: 503, headers: NO_STORE });
  }
}
