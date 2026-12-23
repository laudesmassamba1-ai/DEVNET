import { NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireModerator } from "@/lib/admin-server";
import { readModerationProviders } from "@/lib/admin-moderation-providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fournisseurs de modération — lecture seule.
 *
 * Aucune clé n'est renvoyée, même partiellement : la console sait seulement
 * si un fournisseur est configuré. Les constats sont ceux de la file, sans
 * le texte analysé. Aucun appel externe n'est déclenché par cet écran : il
 * ne doit pas consommer de quota pour s'afficher.
 */
export async function GET(): Promise<NextResponse> {
  const admin = await requireModerator("view");
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  try {
    return NextResponse.json(await readModerationProviders(), {
      headers: ADMIN_NO_STORE,
    });
  } catch {
    return NextResponse.json(
      { error: "état des fournisseurs indisponible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
