import { NextResponse } from "next/server";
import { ageProblem } from "@/lib/age";
import { currentUserId } from "@/lib/api/server";
import { readObjectBody, stringField } from "@/modules/auth/http/request";
import { serverSecurity } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** La date de naissance est-elle connue ? Elle-même ne ressort jamais. */
export async function GET(): Promise<NextResponse> {
  const me = await currentUserId();
  if (!me) return NextResponse.json({ error: "Session requise." }, { status: 401, headers });
  try {
    return NextResponse.json({ known: await serverSecurity.hasBirth(me) }, { headers });
  } catch {
    return NextResponse.json({ error: "Indisponible." }, { status: 503, headers });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const me = await currentUserId();
  if (!me) return NextResponse.json({ error: "Session requise." }, { status: 401, headers });
  const body = await readObjectBody(request);
  const date = (body && stringField(body, "date")) ?? "";
  const problem = ageProblem(date);
  if (problem) return NextResponse.json({ error: problem }, { status: 400, headers });
  try {
    await serverSecurity.setBirth(me, date);
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ error: "Ta date de naissance n'a pas pu être gardée, réessaie." }, { status: 503, headers });
  }
}
