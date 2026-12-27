import { NextRequest, NextResponse } from "next/server";
import { repoOAuthApp } from "@/lib/github/app";
import { hasVaultKey } from "@/lib/github/crypto";
import { publicOrigin, TOKEN_COOKIE } from "@/lib/github/oauth";

export const dynamic = "force-dynamic";

/** Peut-on relier un compte GitHub sur ce déploiement ? */
export function GET() {
  return NextResponse.json(
    { available: repoOAuthApp() !== null && hasVaultKey() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(TOKEN_COOKIE, "", {
    httpOnly: true,
    secure: publicOrigin(request).startsWith("https:"),
    sameSite: "lax",
    path: "/api/github",
    maxAge: 0,
  });
  return response;
}
