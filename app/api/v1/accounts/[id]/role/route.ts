import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { setAdminRole } from "@/lib/admin-actions";
import { listAdmins } from "@/lib/api/v1-data";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await authorizeApi(request, "admins:write");
  if (!auth.ok) return auth.response;

  const limited = rateLimit(`api-v1-role:${auth.identity.tokenId}`, {
    limit: 30,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop de changements de rôle." },
      {
        status: 429,
        headers: { ...API_NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  let body: { grant?: unknown; action?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Corps JSON illisible." },
      { status: 400, headers: API_NO_STORE },
    );
  }
  const grant =
    body.grant === true || body.action === "grant"
      ? true
      : body.grant === false || body.action === "revoke"
        ? false
        : null;
  if (grant === null) {
    return NextResponse.json(
      { error: "Indique grant: true/false (ou action: grant/revoke)." },
      { status: 400, headers: API_NO_STORE },
    );
  }

  const { id } = await context.params;
  const result = await setAdminRole(auth.identity.userId, id, grant, "api");
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: API_NO_STORE },
    );
  }

  const admins = await listAdmins(auth.identity.userId).catch(() => null);
  return NextResponse.json(
    { data: result.value, admins },
    { headers: API_NO_STORE },
  );
}

export const OPTIONS = apiOptions;
