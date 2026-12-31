/**
 * Octets du média d'un statut.
 *
 * Même règle que la story : vivante pour tout le monde, ou visible par son
 * auteur.
 *
 * ## Cache court, pas cache interdit
 *
 * `no-store` obligeait chaque ouverture de story à retélécharger l'image :
 * c'est la latence qu'on ressentait, et le même média était demandé deux
 * fois (fond d'ambiance + image principale). Un cache **privé** de dix
 * minutes suffit à rendre la deuxième lecture instantanée sans garder une
 * copie après l'expiration : la story vit 24 h, la fenêtre est bornée, et
 * l'ETag permet une revalidation gratuite (304) au-delà.
 */
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { StoriesRepositoryError } from "@/modules/stories";
import { currentUserId } from "@/lib/api/server";
import { getServerStoriesRepository } from "@/platform/server-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Un identifiant qui n'est pas un UUID n'est pas une panne : c'est une
   demande pour une story qui n'existe pas. Sans ce garde, PostgreSQL refuse
   le transtypage (`22P02`) et la route répondait 503 — un 5xx pour une faute
   de l'appelant. Même motif que la route `viewers`. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "média introuvable" }, { status: 404 });
  }

  try {
    const media = await getServerStoriesRepository().fetchStoryMedia(await currentUserId(), id);
    if (!media) {
      return NextResponse.json({ error: "média introuvable" }, { status: 404 });
    }
    const mime = /^(image|video|audio)\/[a-z0-9.+-]+$/i.test(media.mime)
      ? media.mime
      : "application/octet-stream";
    // Le média d'une story ne change pas : son contenu identifie sa version.
    const etag = `"${createHash("sha1").update(media.bytes).digest("hex")}"`;
    const cacheHeaders = {
      "Cache-Control": "private, max-age=600, stale-while-revalidate=300",
      ETag: etag,
    };
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: cacheHeaders });
    }
    return new Response(new Uint8Array(media.bytes), {
      headers: {
        ...cacheHeaders,
        "Content-Type": mime,
        "Content-Length": String(media.bytes.length),
      },
    });
  } catch (error) {
    if (error instanceof StoriesRepositoryError) {
      console.error("[stories] média illisible", error.code);
    }
    return NextResponse.json({ error: "média indisponible" }, { status: 503 });
  }
}
