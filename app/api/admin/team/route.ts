/**
 * L'équipe d'administration : lecture et changement de rôle.
 *
 * Deux garde-fous que le déclencheur de base ne couvre pas :
 *
 *  - on ne se retire pas soi-même le rôle (erreur de clic fréquente, et
 *    l'administration peut se retrouver sans personne) ;
 *  - on ne retire pas le dernier administrateur, même à quelqu'un d'autre.
 *
 * L'écriture passe par `withUser` : la base applique `guard_account_roles`
 * et le journal d'audit enregistre l'acteur réel, pas un nom fourni par
 * l'appelant.
 */
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { setAdminRole } from "@/lib/admin-actions";
import { setModerationRole, type ModerationRole } from "@/lib/trust-safety/core";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AdminRow = {
  id: string;
  prenom: string;
  pseudo: string;
  verified: boolean;
  created_at: string;
  active_sessions: number;
  posts: number;
};

const MODERATION_ROLES: readonly ModerationRole[] = ["lead_moderator", "moderator", "analyst"];

/** Ceux qui modèrent sans administrer. */
async function listModerators(): Promise<{ id: string; pseudo: string; role: string }[]> {
  const { rows } = await getPostgresPool().query<{ id: string; pseudo: string; role: string }>(
    `select u.id::text as id, u.pseudo, r.role from public.moderation_roles r
       join public.users u on u.id = r.user_id where not u.is_admin order by u.pseudo`,
  );
  return rows;
}

/** Lue avec les droits du serveur : la base cache les connexions à tout membre. */
async function listAdmins(): Promise<AdminRow[]> {
  const { rows } = await getPostgresPool().query<AdminRow>(`
      select u.id::text as id, u.prenom, u.pseudo, u.verified,
             u.created_at::text as created_at,
             (select count(*)::int from public.sessions s
               where s.user_id = u.id and s.expires_at > now()) as active_sessions,
             (select count(*)::int from public.posts p
               where p.author_id = u.id) as posts
        from public.users u
       where u.is_admin
       order by u.created_at asc
    `);
  return rows;
}

export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }
  try {
    return NextResponse.json(
      { admins: await listAdmins(), moderators: await listModerators() },
      { headers: ADMIN_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "équipe d'administration indisponible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "corps illisible" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }

  // Le rôle de modération, distinct de l'administration : `role: null` le retire.
  if (body.action === "moderation") {
    const role = body.role === null ? null : MODERATION_ROLES.find((one) => one === body.role);
    if (role === undefined || typeof body.userId !== "string" || !UUID.test(body.userId)) {
      return NextResponse.json({ error: "rôle ou compte invalide" }, { status: 400, headers: ADMIN_NO_STORE });
    }
    try {
      await setModerationRole(admin.userId, body.userId, role);
      return NextResponse.json({ ok: true, moderators: await listModerators() }, { headers: ADMIN_NO_STORE });
    } catch {
      return NextResponse.json({ error: "changement de rôle impossible" }, { status: 503, headers: ADMIN_NO_STORE });
    }
  }

  const action = body.action === "revoke" ? "revoke" : body.action === "grant" ? "grant" : null;
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!action || !UUID.test(userId)) {
    return NextResponse.json(
      { error: "action ou compte invalide" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }
  if (action === "revoke" && userId === admin.userId) {
    return NextResponse.json(
      { error: "retire le rôle à quelqu'un d'autre — pas à toi-même" },
      { status: 409, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const result = await setAdminRole(admin.userId, userId, action === "grant");
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: ADMIN_NO_STORE },
      );
    }

    return NextResponse.json(
      { ok: true, admins: await listAdmins() },
      { headers: ADMIN_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "changement de rôle impossible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
