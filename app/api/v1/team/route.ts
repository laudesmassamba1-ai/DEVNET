import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { listAdmins } from "@/lib/api/v1-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "accounts:read");
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json(
      { data: await listAdmins(auth.identity.userId) },
      { headers: API_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Équipe indisponible." },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export const OPTIONS = apiOptions;
