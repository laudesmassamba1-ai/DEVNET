/**
 * Retour de GitHub quand les dépôts sont reliés avec l'application de
 * connexion (`lib/github/app.ts`). Même traitement que `/api/github/callback` :
 * seule l'adresse change, parce que GitHub exige qu'elle soit sous celle
 * déclarée pour la connexion.
 */
import { NextResponse } from "next/server";
import { GET as finishRepoLink } from "@/app/api/github/callback/route";

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
): Promise<NextResponse> {
  const { provider } = await context.params;
  if (provider !== "github") {
    return NextResponse.json(
      { error: "Fournisseur de connexion inconnu." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return finishRepoLink(request);
}
