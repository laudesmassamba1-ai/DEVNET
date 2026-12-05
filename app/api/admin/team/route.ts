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
import { withUser } from "@/platform/infrastructure/postgres/with-user";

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

async function listAdmins(userId: string): Promise<AdminRow[]> {
  return withUser(userId, (query) =>
    query<AdminRow>(`
      select u.id::text as id, u.prenom, u.pseudo, u.verified,
             u.created_at::text as created_at,
             (select count(*)::int from public.sessions s
               where s.user_id = u.id and s.expires_at > now()) as active_sessions,
             (select count(*)::int from public.posts p
               where p.author_id = u.id) as posts
        from public.users u
       where u.is_admin
       order by u.created_at asc
    `),
  );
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
      { admins: await listAdmins(admin.userId) },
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
      { ok: true, admins: await listAdmins(admin.userId) },
      { headers: ADMIN_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "changement de rôle impossible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
