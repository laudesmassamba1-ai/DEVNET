import { NextResponse } from "next/server";

import {
  handoffAwaits,
  redeemSession,
} from "@/modules/auth/infrastructure/postgres/handoff-store";
import { setSessionCookie } from "@/modules/auth/http/session-cookie";
import { serverOAuthClient } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Retire la session déposée par le callback — dans la WebView, pas dans
 * le navigateur.
 *
 * La page interroge cette route depuis l'application : le `Set-Cookie`
 * arrive donc dans le pot de cookies de la WebView, et c'est ce qui
 * manquait. Le retrait consomme le billet : il n'y a pas de seconde
 * chance, ni pour un rejeu, ni pour un onglet qui aurait gardé l'URL.
 *
 * Trois réponses, trois gestes : `granted` (la page recharge), `pending`
 * (la connexion n'est pas finie, on réessaie), `lost` (billet inconnu,
 * refusé ou ouvert deux fois — on arrête d'attendre).
 */
export async function POST(request: Request): Promise<NextResponse> {
  const noStore = { "Cache-Control": "no-store" } as const;

  let body: { id?: unknown; verifier?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ status: "lost" }, { status: 400, headers: noStore });
  }

  const id = typeof body.id === "string" ? body.id : "";
  const verifier = typeof body.verifier === "string" ? body.verifier : "";
  const secret = serverOAuthClient.stateSecret();
  if (!secret) {
    return NextResponse.json({ status: "lost" }, { status: 503, headers: noStore });
  }

  const granted = await redeemSession(id, verifier, secret).catch(() => null);
  if (granted) {
    await setSessionCookie(granted.token, granted.expiresAt);
    return NextResponse.json({ status: "granted" }, { headers: noStore });
  }

  // Le retrait a échoué : soit le dossier est en cours, soit il est mort.
  const waiting = await handoffAwaits(id, verifier);
  return NextResponse.json(
    { status: waiting ? "pending" : "lost" },
    { headers: noStore },
  );
}
