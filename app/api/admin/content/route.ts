import { NextRequest, NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin, requireModerator } from "@/lib/admin-server";
import { LISTED, listContent, readContent, readMedia, SOURCES } from "@/lib/moderation/browse";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Un sticker de membre s'appelle « custom-<uuid> », un média porte un chemin. */
const STICKER = /^custom-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MEDIA = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const idOf = (type: string) => (type === "media" ? MEDIA : type === "sticker" ? STICKER : UUID);
const refuse = (status: number, error: string) => NextResponse.json({ error }, { status, headers: ADMIN_NO_STORE });

/** Les contenus visibles d'un type (`?type=post&q=…&before=…`), ou un seul en entier (`&id=…`). */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const admin = await requireModerator("view");
  if (!admin.ok) return refuse(admin.status, admin.error);
  const { searchParams } = request.nextUrl;
  const type = searchParams.get("type") ?? "post";
  const id = searchParams.get("id");
  const before = searchParams.get("before");
  // Les dossiers et les contrôles disent « message » sans dire s'il est privé ou de salon.
  const kinds = type === "message" ? ["direct_message", "group_message"] : [type];
  if (id ? type !== "media" && !kinds.every((kind) => Object.hasOwn(SOURCES, kind)) : !LISTED.includes(type)) return refuse(400, "type de contenu inconnu");
  if ((id && !idOf(type).test(id)) || (before && Number.isNaN(Date.parse(before)))) return refuse(400, "demande invalide");
  try {
    if (!id) {
      const items = await listContent(type, (searchParams.get("q") ?? "").trim().slice(0, 80), before);
      return NextResponse.json({ items }, { headers: ADMIN_NO_STORE });
    }
    let content: Awaited<ReturnType<typeof readContent>> = null;
    for (const kind of kinds) content ??= type === "media" ? await readMedia(id) : await readContent(kind, id);
    if (content === "private") return refuse(403, "ce contenu est privé et personne ne l'a signalé");
    return content ? NextResponse.json({ content }, { headers: ADMIN_NO_STORE }) : refuse(404, "ce contenu n'existe plus");
  } catch (error) {
    console.error("[admin] contenu illisible", error instanceof Error ? error.message : String(error));
    return refuse(503, "lecture des contenus impossible");
  }
}

/**
 * Suppression définitive (`DELETE`) ou retrait (`PATCH` : direct
 * arrêté, projet dépublié, sticker retiré, profil vidé). La base vérifie le
 * rôle, tient la liste fermée des types et signe le journal (migration 137).
 */
async function remove(request: NextRequest, action: "admin_delete_content" | "admin_withdraw_content"): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  let body: { targetType?: unknown; targetId?: unknown; reason?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "corps JSON invalide" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }

  const targetType = typeof body.targetType === "string" ? body.targetType : "";
  const targetId = typeof body.targetId === "string" ? body.targetId : "";
  const reason = typeof body.reason === "string" ? body.reason.slice(0, 280) : null;

  if (!(targetType === "sticker" ? STICKER : UUID).test(targetId)) {
    return NextResponse.json(
      { error: "identifiant invalide" },
      { status: 400, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const rows = await withUser(admin.userId, (query) =>
      query<{ result: unknown }>(
        `select public.${action}($1, $2, $3) as result`,
        [targetType, targetId, reason],
      ),
    );
    return NextResponse.json({ result: rows[0]?.result ?? null }, { headers: ADMIN_NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/inconnu|introuvable|réservé/.test(message)) {
      return NextResponse.json(
        { error: message },
        { status: message.includes("introuvable") ? 404 : 400, headers: ADMIN_NO_STORE },
      );
    }
    return NextResponse.json(
      { error: "suppression impossible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}

export const DELETE = (request: NextRequest) => remove(request, "admin_delete_content");
export const PATCH = (request: NextRequest) => remove(request, "admin_withdraw_content");
