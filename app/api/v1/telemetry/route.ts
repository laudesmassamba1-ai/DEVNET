import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { readTelemetry } from "@/lib/api/v1-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "telemetry:read");
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json(
      { data: await readTelemetry(auth.identity.userId) },
      { headers: API_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Télémétrie indisponible (migration 098 appliquée ?)." },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export const OPTIONS = apiOptions;
