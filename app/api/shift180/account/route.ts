/**
 * Relier son compte Shift180 : échanger le code, relire, écrire, délier.
 *
 * Chacun n'agit que sur son propre compte : l'identifiant vient de la session,
 * jamais de la requête. La clé de DevNet reste ici, et c'est le serveur qui
 * range l'avancement : le navigateur ne fait que l'afficher.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { enfleshConfigured } from "@/lib/enflesh/config";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { linkAccount, readAccount, readCode, readTicket, unlinkAccount, writeDay, type AccountProblem } from "@/lib/shift180/account";
import { catalogConfig, shift180Catalog } from "@/lib/shift180/catalog";
import { forgetLink, keepLink, keepRemote, readLink } from "@/lib/shift180/sync";

export const dynamic = "force-dynamic";

const NEVER = { "cache-control": "no-store" };
const STATUS: Record<AccountProblem | "no-session" | "unconfigured" | "enflesh", number> = { code: 400, unlinked: 404, refused: 403, down: 502, "no-session": 401, unconfigured: 503, enflesh: 409 };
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

/** Relit Shift180, range ce qui est neuf et rend l'état de la liaison. */
async function refresh({ me, key }: { me: string; key: NonNullable<NonNullable<ReturnType<typeof catalogConfig>>["key"]> }) {
  const read = await readAccount(key, me);
  if (!read.ok) return read;
  const brought = await keepRemote(me, read.value, "code");
  return { ok: true as const, brought };
}

export async function GET(request: Request) {
  const gate = await enter("read", 40);
  if ("response" in gate) return gate.response;
  const account = await readLink(gate.me);
  const enflesh = enfleshConfigured();
  /* Sans liaison, ou liée par Enflesh, il n'y a rien à demander à la clé. */
  if (!account || account.via === "enflesh" || new URL(request.url).searchParams.get("etat")) return NextResponse.json({ account, brought: 0, enflesh }, { headers: NEVER });
  const done = await refresh(gate);
  if (!done.ok) {
    /* Le lien a été retiré depuis Shift180 : on cesse de l'annoncer. */
    if (done.problem !== "unlinked") return no(done.problem);
    await forgetLink(gate.me);
    return NextResponse.json({ account: null, brought: 0, enflesh }, { headers: NEVER });
  }
  return NextResponse.json({ account: await readLink(gate.me), brought: done.brought, enflesh }, { headers: NEVER });
}

export async function POST(request: Request) {
  const gate = await enter("link", 6);
  if ("response" in gate) return gate.response;
  const raw = ((await request.json().catch(() => null)) as { code?: unknown } | null)?.code;
  /* Le code Enflesh ne s'échange qu'avec un compte Enflesh : la clé de DevNet n'y a pas droit. */
  if (readTicket(raw)) return no("enflesh");
  const code = readCode(raw);
  if (!code) return no("code");
  const linked = await linkAccount(gate.key, gate.me, code);
  if (!linked.ok) return no(linked.problem);
  const done = await refresh(gate);
  if (!done.ok) await keepLink(gate.me);
  /* Le code est pris : dire « relié » reste vrai, mais on dit aussi que la lecture a échoué. */
  return NextResponse.json({ account: await readLink(gate.me), brought: done.ok ? done.brought : 0, unread: !done.ok }, { headers: NEVER });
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
  if (!gone.ok && gone.problem !== "unlinked") return no(gone.problem);
  await forgetLink(gate.me);
  return NextResponse.json({ unlinked: true }, { headers: NEVER });
}
