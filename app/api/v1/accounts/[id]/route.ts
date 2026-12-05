import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { deleteAccount } from "@/lib/admin-actions";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await authorizeApi(request, "accounts:delete");
  if (!auth.ok) return auth.response;

  const limited = rateLimit(`api-v1-delete:${auth.identity.tokenId}`, {
    limit: 5,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop de suppressions en peu de temps." },
      {
        status: 429,
        headers: { ...API_NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  let body: { confirmPseudo?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Confirmation illisible." },
      { status: 400, headers: API_NO_STORE },
    );
  }
  const confirmPseudo =
    typeof body.confirmPseudo === "string" ? body.confirmPseudo.trim() : "";

  const { id } = await context.params;
  const result = await deleteAccount(auth.identity.userId, id, confirmPseudo, "api");
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: API_NO_STORE },
    );
  }
  return NextResponse.json({ data: result.value }, { headers: API_NO_STORE });
}

export const OPTIONS = apiOptions;
