/**
 * Passer un examen et recevoir son certificat.
 *
 * Le serveur tire le sujet, corrige et délivre : le navigateur ne reçoit jamais
 * une bonne réponse. En démonstration il n'y a pas de base : le sujet voyage
 * avec la page, et ce qui en sort est marqué sans valeur.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { cleanName, FINAL, isExam, MINUTES, missingFor, TRIES_A_DAY, type Certificate, type Graded, type Opened } from "@/lib/cours/examens/regles";
import { draw, grade, newCode, show, type Pick } from "@/lib/cours/examens/tirage";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const dynamic = "force-dynamic";

const NEVER = { "cache-control": "no-store" };
const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: NEVER });
const untilOf = (started: Date) => new Date(started.getTime() + MINUTES * 60_000).toISOString();
const isDemo = () => process.env.NEXT_PUBLIC_FORCE_DEMO === "true";

type Body = { action?: unknown; exam?: unknown; attempt?: unknown; answers?: unknown; name?: unknown };

function demo(body: Body) {
  if (body.action === "ouvrir" && isExam(body.exam)) {
    const picks = draw(body.exam);
    return answer({ attempt: Buffer.from(JSON.stringify(picks)).toString("base64url"), until: untilOf(new Date()), questions: show(picks) } satisfies Opened);
  }
  if (body.action === "rendre" && typeof body.attempt === "string") {
    try {
      return answer(grade(JSON.parse(Buffer.from(body.attempt, "base64url").toString()) as Pick[], body.answers));
    } catch {
      return answer({ kind: "invalid" }, 400);
    }
  }
  return answer({ kind: "invalid" }, 400);
}

export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) ?? {}) as Body;
  if (isDemo()) return demo(body);

  const me = await currentUserId().catch(() => null);
  if (!me) return answer({ kind: "session" }, 401);
  const allowed = rateLimit(`shift180-examen:${me}`, { limit: 30, windowMs: 10 * 60_000 });
  if (!allowed.allowed) return NextResponse.json({ kind: "slow" }, { status: 429, headers: rateLimitHeaders(allowed) });

  const pool = getPostgresPool();
  if (body.action === "rendre") {
    if (typeof body.attempt !== "string" || !/^[0-9a-f-]{36}$/i.test(body.attempt)) return answer({ kind: "invalid" }, 400);
    const { rows } = await pool.query<{ picks: Pick[]; late: boolean }>(
      `select picks, started_at < now() - make_interval(mins => $3) as late
         from public.shift180_exams where id = $1 and user_id = $2 and finished_at is null`,
      [body.attempt, me, MINUTES + 1],
    );
    if (!rows[0]) return answer({ kind: "closed" }, 409);
    /* Hors délai, la copie est rendue vide : la tentative compte. */
    const graded: Graded = grade(rows[0].picks, rows[0].late ? {} : body.answers);
    const { rowCount } = await pool.query(
      "update public.shift180_exams set finished_at = now(), score = $3, passed = $4 where id = $1 and user_id = $2 and finished_at is null",
      [body.attempt, me, graded.score, graded.passed],
    );
    return rowCount ? answer(rows[0].late ? { ...graded, late: true } : graded) : answer({ kind: "closed" }, 409);
  }

  if (!isExam(body.exam)) return answer({ kind: "invalid" }, 400);
  const exam = body.exam;

  if (body.action === "ouvrir") {
    const { rows } = await pool.query<{ days: number[]; certificates: number[]; tries: number; open: { id: string; picks: Pick[]; started_at: string } | null }>(
      `select coalesce((select array_agg(day_number::int) from public.shift180_exercises where user_id = $1), '{}') as days,
              coalesce((select array_agg(exam::int) from public.shift180_certificates where user_id = $1), '{}') as certificates,
              (select count(*)::int from public.shift180_exams where user_id = $1 and exam = $2 and started_at > now() - interval '24 hours') as tries,
              (select to_jsonb(e) from public.shift180_exams e where user_id = $1 and exam = $2 and finished_at is null
                 and started_at > now() - make_interval(mins => $3) order by started_at desc limit 1) as open`,
      [me, exam, MINUTES],
    );
    const { days, certificates, tries, open } = rows[0];
    /* Une page rechargée retrouve son sujet, sans perdre une tentative. */
    if (open) return answer({ attempt: open.id, until: untilOf(new Date(open.started_at)), questions: show(open.picks) } satisfies Opened);
    if (missingFor(exam, days, certificates) > 0) return answer({ kind: "early" }, 403);
    if (tries >= TRIES_A_DAY) return answer({ kind: "tired" }, 429);
    const picks = draw(exam);
    const made = await pool.query<{ id: string; started_at: Date }>(
      "insert into public.shift180_exams (user_id, exam, picks, total) values ($1, $2, $3, $4) returning id, started_at",
      [me, exam, JSON.stringify(picks), picks.length],
    );
    return answer({ attempt: made.rows[0].id, until: untilOf(new Date(made.rows[0].started_at)), questions: show(picks) } satisfies Opened);
  }

  if (body.action === "delivrer") {
    const name = cleanName(body.name);
    if (!name) return answer({ kind: "name" }, 400);
    const best = await pool.query<{ score: number }>(
      "select round(100.0 * max(score::numeric / total))::int as score from public.shift180_exams where user_id = $1 and exam = $2 and passed",
      [me, exam],
    );
    if (best.rows[0]?.score == null) return answer({ kind: "early" }, 403);
    if (exam === FINAL) {
      const six = await pool.query<{ n: number }>("select count(*)::int as n from public.shift180_certificates where user_id = $1 and exam < $2", [me, FINAL]);
      if (six.rows[0].n < FINAL - 1) return answer({ kind: "early" }, 403);
    }
    /* Un second clic rend le certificat déjà délivré, avec son nom d'origine. */
    await pool.query(
      "insert into public.shift180_certificates (code, user_id, exam, name, score) values ($1, $2, $3, $4, $5) on conflict (user_id, exam) do nothing",
      [newCode(), me, exam, name, best.rows[0].score],
    );
    const { rows } = await pool.query<Certificate>("select code, exam, name, score, issued_at from public.shift180_certificates where user_id = $1 and exam = $2", [me, exam]);
    return answer(rows[0]);
  }
  return answer({ kind: "invalid" }, 400);
}
