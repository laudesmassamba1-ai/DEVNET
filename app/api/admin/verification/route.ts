/**
 * Le badge « vérifié » : les demandes en attente, et la décision.
 *
 * Même règle que l'écran de vérification (`lib/verification-data.ts`) : accepter
 * pose le badge et le statut d'un coup, refuser ne retire jamais un badge déjà
 * donné. La base garde les colonnes et signe le journal.
 */
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS: Record<string, string> = {
  accept: "verified = true, verification_status = 'acceptee'",
  refuse: "verification_status = 'refusee'",
  revoke: "verified = false, verification_status = 'none', verification_note = ''",
};
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: ADMIN_NO_STORE });

export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) return reply({ error: admin.error }, admin.status);
  try {
    const { rows } = await getPostgresPool().query(
      `select id::text as id, prenom, pseudo, account_type, verification_note as note, created_at::text as created_at,
              (select count(*)::int from public.posts p where p.author_id = u.id) as posts
         from public.users u where verification_status = 'attente' order by created_at limit 200`,
    );
    return reply({ requests: rows });
  } catch {
    return reply({ error: "demandes de vérification indisponibles" }, 503);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) return reply({ error: admin.error }, admin.status);
  const body = (await request.json().catch(() => null)) as { userId?: unknown; decision?: unknown } | null;
  const decision = typeof body?.decision === "string" && Object.hasOwn(DECISIONS, body.decision) ? DECISIONS[body.decision] : null;
  if (!decision || typeof body?.userId !== "string" || !UUID.test(body.userId)) return reply({ error: "compte ou décision invalide" }, 400);
  const userId = body.userId;
  try {
    const rows = await withUser(admin.userId, (query) => query<{ id: string }>(`update public.users set ${decision} where id = $1 returning id::text as id`, [userId]));
    return rows.length ? reply({ ok: true }) : reply({ error: "compte introuvable" }, 404);
  } catch {
    return reply({ error: "décision impossible" }, 503);
  }
}
