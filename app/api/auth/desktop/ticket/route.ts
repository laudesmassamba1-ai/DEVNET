import { NextResponse } from "next/server";

import { publicOrigin } from "@/lib/github/oauth";
import { isOAuthProvider, safeNextPath } from "@/modules/auth";
import {
  openHandoff,
  pruneHandoffs,
} from "@/modules/auth/infrastructure/postgres/handoff-store";
import { serverOAuthClient } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ouvre un billet pour une connexion lancée depuis la coquille de bureau.
 *
 * L'application ne peut pas faire d'OAuth dans sa WebView : Google refuse
 * les WebView embarquées, et GitHub y perdrait ses cookies. Elle ouvre donc
 * le navigateur du système, qui ne partagera jamais sa session. Le billet
 * est le pont : il revient dans le callback, la session est déposée
 * derrière lui, et la page le retire une fois le cookie posé.
 *
 * Rien de sensible ne sort d'ici : `id` est public par construction (il
 * voyage dans l'URL), `verifier` reste dans la page et ne sera réclamé
 * qu'au retrait.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const noStore = { "Cache-Control": "no-store" } as const;

  let body: { provider?: unknown; next?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Requête illisible." }, { status: 400, headers: noStore });
  }

  const provider = typeof body.provider === "string" ? body.provider : "";
  if (!isOAuthProvider(provider)) {
    return NextResponse.json({ error: "Fournisseur inconnu." }, { status: 404, headers: noStore });
  }
  if (!serverOAuthClient.config(provider)) {
    return NextResponse.json(
      { error: "Connexion indisponible : configuration serveur incomplète." },
      { status: 503, headers: noStore },
    );
  }

  await pruneHandoffs();
  const ticket = await openHandoff();

  const start = new URL(`/api/auth/oauth/${provider}/start`, publicOrigin(request));
  start.searchParams.set("next", safeNextPath(typeof body.next === "string" ? body.next : null));
  start.searchParams.set("ticket", ticket.id);

  return NextResponse.json(
    { id: ticket.id, verifier: ticket.verifier, url: start.toString() },
    { headers: noStore },
  );
}
