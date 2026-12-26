/**
 * Déconnexion Enflesh : révoque la connexion côté passerelle, marque
 * la liaison `revoked` dans DevNet, vide le cookie de jetons et le
 * cache. L'utilisateur garde le contrôle à tout moment.
 */

import { NextResponse } from "next/server";
import { invalidateCachedSummary } from "@/lib/enflesh/cache";
import { needsConsent, revokeConnection } from "@/lib/enflesh/client";
import {
  clearTokenCookie,
  persistRefreshed,
  requireConfig,
  sessionUserId,
  validAccessToken,
} from "@/app/api/enflesh/_shared";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

export async function DELETE(request: Request) {
  const gate = await requireConfig();
  if ("response" in gate) return gate.response;

  const userId = await sessionUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Session DevNet requise." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  const access = await validAccessToken(request, gate.config, userId);
  // Jeton mort : on ne peut plus prévenir Enflesh, mais la personne doit
  // pouvoir se déconnecter de DevNet. L'écran dit ce qui reste à faire.
  let remote = false;
  if (!("response" in access)) {
    const revoked = await revokeConnection(gate.config, access.tokens.accessToken, gate.config.clientId);
    if (!revoked.ok && revoked.status !== 404 && !needsConsent(revoked)) {
      return persistRefreshed(
        NextResponse.json(
          { error: revoked.problem.title ?? "Déconnexion refusée." },
          { status: revoked.status >= 500 ? 502 : revoked.status },
        ),
        request,
        gate.config,
        access,
      );
    }
    remote = true;
  }

  try {
    await withUser(userId, (query) =>
      query(
        `update public.enflesh_links
           set status = 'revoked', updated_at = now()
         where user_id = $1 and status = 'active'`,
        [userId],
      ),
    );
  } catch {
    // La déconnexion côté passerelle prime : on vide quand même le cookie.
  }

  invalidateCachedSummary(userId);
  const response = NextResponse.json({ unlinked: true, remote });
  clearTokenCookie(response, request);
  return response;
}
