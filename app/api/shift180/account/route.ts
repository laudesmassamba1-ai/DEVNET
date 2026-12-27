/**
 * Relier son compte Shift180 : échanger le code, lire, écrire, délier.
 *
 * Chacun n'agit que sur son propre compte : l'identifiant vient de la session,
 * jamais de la requête. La clé de DevNet reste ici.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { linkAccount, readAccount, readCode, unlinkAccount, writeDay, type AccountProblem } from "@/lib/shift180/account";
import { catalogConfig, shift180Catalog } from "@/lib/shift180/catalog";

export const dynamic = "force-dynamic";

const NEVER = { "cache-control": "no-store" };
const STATUS: Record<AccountProblem | "no-session" | "unconfigured", number> = { code: 400, unlinked: 404, refused: 403, down: 502, "no-session": 401, unconfigured: 503 };
const no = (kind: keyof typeof STATUS) => NextResponse.json({ kind }, { status: STATUS[kind], headers: NEVER });

async function enter(action: string, limit: number) {
  const me = await currentUserId().catch(() => null);
  if (!me) return { response: no("no-session") };
  /* Un code a six signes : quelques essais suffisent à qui l'a sous les yeux. */
  const allowed = rateLimit(`shift180-${action}:${me}`, { limit, windowMs: 10 * 60_000 });
  if (!allowed.allowed) return { response: NextResponse.json({ kind: "slow" }, { status: 429, headers: rateLimitHeaders(allowed) }) };
  const key = catalogConfig()?.key;
  if (!key) return { response: no("unconfigured") };
  return { me, key };
}

export async function GET() {
  const gate = await enter("read", 20);
  if ("response" in gate) return gate.response;
  const read = await readAccount(gate.key, gate.me);
  return read.ok ? NextResponse.json({ done: read.value }, { headers: NEVER }) : no(read.problem);
}

export async function POST(request: Request) {
  const gate = await enter("link", 6);
  if ("response" in gate) return gate.response;
  const code = readCode(((await request.json().catch(() => null)) as { code?: unknown } | null)?.code);
  if (!code) return no("code");
  const linked = await linkAccount(gate.key, gate.me, code);
  if (!linked.ok) return no(linked.problem);
  const read = await readAccount(gate.key, gate.me);
  return NextResponse.json({ done: read.ok ? read.value : {} }, { headers: NEVER });
}

export async function PUT(request: Request) {
  const gate = await enter("write", 60);
  if ("response" in gate) return gate.response;
  const body = (await request.json().catch(() => null)) as { day?: unknown; completed?: unknown } | null;
  const day = body?.day;
  if (typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > 180 || typeof body?.completed !== "boolean") {
    return NextResponse.json({ kind: "invalid" }, { status: 400, headers: NEVER });
  }
  const catalog = await shift180Catalog();
  const positions = catalog.kind === "ok" ? (catalog.days.find((one) => one.dayNumber === day)?.checklist.map((one) => one.position) ?? []) : [];
  const wrote = await writeDay(gate.key, gate.me, day, body.completed, positions);
  return wrote.ok ? NextResponse.json({ saved: true }, { headers: NEVER }) : no(wrote.problem);
}

export async function DELETE() {
  const gate = await enter("unlink", 10);
  if ("response" in gate) return gate.response;
  const gone = await unlinkAccount(gate.key, gate.me);
  return gone.ok || gone.problem === "unlinked" ? NextResponse.json({ unlinked: true }, { headers: NEVER }) : no(gone.problem);
}
