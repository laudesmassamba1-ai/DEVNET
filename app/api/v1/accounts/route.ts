import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { searchAccounts } from "@/lib/api/v1-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "accounts:read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const term = url.searchParams.get("q")?.trim() ?? "";
  const requested = Number(url.searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), 100)
    : 50;

  try {
    return NextResponse.json(
      { data: await searchAccounts(auth.identity.userId, term, limit), query: term },
      { headers: API_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Annuaire indisponible." },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export const OPTIONS = apiOptions;
