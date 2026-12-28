/** Offres, hackathons, rendez-vous et projets qui recrutent, en un appel. */
import { NextResponse } from "next/server";
import { readTableau } from "@/lib/annonces/server";
import { currentUserId } from "@/lib/api/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(): Promise<NextResponse> {
  try {
    const userId = await currentUserId();
    if (!userId) return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
    return NextResponse.json(await readTableau(userId), { headers: NO_STORE });
  } catch (error) {
    console.error("[annonces] lecture impossible", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "annonces indisponibles" }, { status: 503, headers: NO_STORE });
  }
}
