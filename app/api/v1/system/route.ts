import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { systemStatus } from "@/lib/api/v1-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "analytics:read");
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json(
      { data: await systemStatus(auth.identity.userId) },
      { headers: API_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      {
        data: { checkedAt: new Date().toISOString(), database: { ok: false, latencyMs: null } },
      },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export const OPTIONS = apiOptions;
