/**
 * Suppression définitive d'un compte depuis la tour de contrôle.
 *
 * `public.users.id` référence `auth.users(id) on delete cascade` : supprimer
 * l'identité d'authentification efface le profil, les sessions, les
 * identifiants, les publications et les fichiers qui en dépendent. C'est une
 * action irréversible, donc elle exige :
 *
 *  - une session administrateur ;
 *  - de ne pas être son propre compte ;
 *  - de ne pas supprimer le dernier administrateur ;
 *  - la saisie exacte du pseudo, pour qu'un clic ne suffise pas ;
 *  - une entrée dans le journal d'audit et un événement de sécurité.
 *
 * Aucune donnée n'est renvoyée au-delà de ce qui permet de confirmer.
 */
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { deleteAccount } from "@/lib/admin-actions";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json(
      { error: "compte invalide" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }
  if (id === admin.userId) {
    return NextResponse.json(
      { error: "tu ne peux pas supprimer ton propre compte depuis la tour" },
      { status: 409, headers: ADMIN_NO_STORE },
    );
  }

  const limit = rateLimit(`connect:delete:${admin.userId}`, {
    limit: 5,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "trop de suppressions en peu de temps" },
      {
        status: 429,
        headers: { ...ADMIN_NO_STORE, "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "confirmation illisible" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }
  const confirm = typeof body.confirmPseudo === "string" ? body.confirmPseudo.trim() : "";

  const result = await deleteAccount(admin.userId, id, confirm);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: ADMIN_NO_STORE },
    );
  }
  return NextResponse.json(
    { ok: true, deleted: result.value.deleted, audit: result.value.audit },
    { headers: ADMIN_NO_STORE },
  );
}
