import { NextRequest, NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { openProtectedValue } from "@/lib/security/fields";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ReportRow = {
  id: string;
  target_type: string;
  reason: string;
  details: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  resolved_at: string | null;
  reporter_pseudo: string;
  target_preview: string;
  target_user_pseudo: string | null;
  target_user_id: string | null;
  /* L'identifiant de la cible, pour pouvoir la supprimer. Sans lui, la
     console affichait un contenu condamnable sans moyen d'agir dessus. */
  target_id: string | null;
};

/** Tous les signalements, avec un aperçu de la cible — réservé aux admins. */
export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const result = await getPostgresPool().query<ReportRow>(`
      select
        r.id, r.target_type, r.reason, r.details, r.status,
        r.created_at, r.resolved_at,
        reporter.pseudo as reporter_pseudo,
        coalesce(p.text, c.text, m.text, s.caption, dm.text, reported.pseudo, '') as target_preview,
        coalesce(reported.pseudo, author.pseudo) as target_user_pseudo,
        coalesce(reported.id, author.id)::text as target_user_id,
        coalesce(r.post_id, r.comment_id, r.message_id, r.story_id, r.direct_message_id)::text as target_id
      from public.reports r
      join public.users reporter on reporter.id = r.reporter_id
      left join public.posts p on p.id = r.post_id
      left join public.comments c on c.id = r.comment_id
      left join public.group_messages m on m.id = r.message_id
      left join public.stories s on s.id = r.story_id
      left join public.direct_messages dm on dm.id = r.direct_message_id
      left join public.users reported on reported.id = r.reported_user
      left join public.users author
        on author.id = coalesce(p.author_id, c.author_id, m.author_id, s.author_id, dm.author_id)
      order by r.status = 'open' desc, r.created_at desc
      limit 250
    `);
    const reports = await Promise.all(
      result.rows.map(async (row) => ({
        ...row,
        details: await openProtectedValue(row.details),
        target_preview: await openProtectedValue(row.target_preview),
      })),
    );
    return NextResponse.json({ reports }, { headers: ADMIN_NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "lecture des signalements impossible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}

/** Classe un signalement. Le trigger de la base pose `resolved_at`. */
export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  let body: { id?: unknown; status?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "corps illisible" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }

  const id = typeof body.id === "string" ? body.id : "";
  const status =
    body.status === "resolved" || body.status === "dismissed"
      ? body.status
      : null;
  if (!id || !status) {
    return NextResponse.json(
      { error: "identifiant ou statut invalide" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const result = await getPostgresPool().query(
      `update public.reports
          set status = $2
        where id = $1
        returning id, status, resolved_at`,
      [id, status],
    );
    if (result.rowCount !== 1) {
      return NextResponse.json(
        { error: "signalement introuvable" },
        { status: 404, headers: ADMIN_NO_STORE },
      );
    }
    return NextResponse.json(
      { report: result.rows[0] },
      { headers: ADMIN_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "classement impossible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
