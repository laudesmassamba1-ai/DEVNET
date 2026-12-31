/**
 * Bande-son d'un statut : musique de fond d'une photo, ou note vocale.
 *
 * Même règle que le média : vivante pour tout le monde, ou visible par
 * son auteur. Cache privé court et ETag, comme `/media`.
 */
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { StoriesRepositoryError } from "@/modules/stories";
import { currentUserId } from "@/lib/api/server";
import { getServerStoriesRepository } from "@/platform/server-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "audio introuvable" }, { status: 404 });
  }

  try {
    const audio = await getServerStoriesRepository().fetchStoryAudio(await currentUserId(), id);
    if (!audio) {
      return NextResponse.json({ error: "audio introuvable" }, { status: 404 });
    }
    const mime = /^audio\/[a-z0-9.+-]+$/i.test(audio.mime) ? audio.mime : "application/octet-stream";
    const etag = `"${createHash("sha1").update(audio.bytes).digest("hex")}"`;
    const cacheHeaders = {
      "Cache-Control": "private, max-age=600, stale-while-revalidate=300",
      ETag: etag,
    };
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: cacheHeaders });
    }
    return new Response(new Uint8Array(audio.bytes), {
      headers: {
        ...cacheHeaders,
        "Content-Type": mime,
        "Content-Length": String(audio.bytes.length),
      },
    });
  } catch (error) {
    if (error instanceof StoriesRepositoryError) {
      console.error("[stories] audio illisible", error.code);
    }
    return NextResponse.json({ error: "audio indisponible" }, { status: 503 });
  }
}
