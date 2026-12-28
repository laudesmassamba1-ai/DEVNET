/**
 * Callback OAuth 2.1 Enflesh.
 *
 * Vérifications, dans cet ordre :
 *
 *   1. **l'état.** Absent, illisible, expiré ou différent du cookie →
 *      on ne sait plus qui a demandé la connexion.
 *   2. **le code.** Enflesh le donne une seule fois ; l'échange avec
 *      le `code_verifier` PKCE échoue → refus.
 *   3. **le jeton.** Signature vérifiée via JWKS (`iss`, `aud`, `exp`,
 *      `nonce`). Le jeton qui ne passe pas n'ouvre rien.
 *   4. **l'identité.** `GET /v1/me` : l'identifiant Enflesh vient de la
 *      passerelle, pas du navigateur.
 *
 * La liaison `enflesh_links` est écrite sous `withUser` (RLS) — la
 * seule écriture applicative du flux. Les jetons restent chiffrés
 * dans le cookie `httpOnly`.
 *
 * Un échec ne dit jamais lequel des quatre a échoué dans l'URL :
 * `?shift180=state|denied|failed|unconfigured` suffisent.
 */

import { NextResponse } from "next/server";
import {
  isRelativePath,
  openState,
  publicOrigin,
  readCookie,
  STATE_COOKIE,
  stateExpired,
} from "@/lib/enflesh/oauth";
import { verifyAccessToken } from "@/lib/enflesh/jwt";
import { requireConfig, sessionUserId, setTokenCookie } from "@/app/api/enflesh/_shared";
import { exchangeCode, getMe, getShift180Summary, linkShift180 } from "@/lib/enflesh/client";
import { fromSummary } from "@/lib/enflesh/progress";
import { keepRemote } from "@/lib/shift180/sync";
import { withUser } from "@/platform/infrastructure/postgres/with-user";
import type { EnfleshTokens } from "@/lib/enflesh/session";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const errorParam = url.searchParams.get("error") ?? "";
  const stateParam = url.searchParams.get("state") ?? "";

  const root = publicOrigin(request);
  const fail = (kind: "state" | "denied" | "failed" | "unconfigured", next = "/shift180") => {
    const destination = new URL(next, root);
    destination.searchParams.set("shift180", kind);
    return NextResponse.redirect(destination);
  };

  const gate = await requireConfig();
  if ("response" in gate) {
    const destination = new URL("/shift180", root);
    destination.searchParams.set("shift180", "unconfigured");
    return NextResponse.redirect(destination);
  }

  const sealed = readCookie(request.headers.get("cookie"), STATE_COOKIE);
  const state = await openState(gate.config.cryptSecret, sealed);
  if (!state || stateExpired(state) || !sealed || stateParam !== sealed) {
    return fail("state");
  }
  if (!isRelativePath(state.next)) return fail("state");
  // Le compte a pu changer entre le départ et le retour : la liaison ne
  // s'écrit que pour le membre encore connecté.
  if ((await sessionUserId()) !== state.u) return fail("state");
  if (errorParam) return fail("denied", state.next);
  if (!code) return fail("failed", state.next);

  const exchanged = await exchangeCode(gate.config, {
    code,
    verifier: state.verifier,
    redirectUri: `${root}/api/enflesh/callback`,
  });
  if (!exchanged?.accessToken) return fail("failed", state.next);

  const verified = await verifyAccessToken(exchanged.accessToken, gate.config, {
    nonce: state.nonce,
  });
  if (!verified) return fail("failed", state.next);

  const identity = await getMe(gate.config, exchanged.accessToken);
  if (!identity.ok || typeof identity.data?.id !== "string") {
    return fail("failed", state.next);
  }

  const tokens: EnfleshTokens = {
    u: state.u,
    accessToken: exchanged.accessToken,
    refreshToken: exchanged.refreshToken,
    expiresAt: exchanged.expiresIn ? Date.now() + exchanged.expiresIn * 1000 : undefined,
  };

  try {
    await withUser(state.u, (query) =>
      query(
        `insert into public.enflesh_links
           (user_id, enflesh_user_id, scopes, status, updated_at)
         values ($1, $2, $3, 'active', now())
         on conflict (user_id) do update set
           enflesh_user_id = excluded.enflesh_user_id,
           scopes = excluded.scopes,
           status = 'active',
           updated_at = now()`,
        [
          state.u,
          identity.data.id,
          (exchanged.scope ?? verified.scope ?? "").split(/\s+/).filter(Boolean),
        ],
      ),
    );
  } catch {
    return fail("failed", state.next);
  }

  /* Le code `lnk_…` rapproche ce compte Enflesh de son compte Shift180 ; puis
     on range tout de suite l'avancement. Un échec ici n'annule pas la liaison. */
  let outcome = "ok";
  if (state.ticket) {
    const joined = await linkShift180(gate.config, exchanged.accessToken, state.ticket, `link-${crypto.randomUUID()}`).catch(() => null);
    if (!joined?.ok) outcome = "failed";
  }
  if (outcome === "ok") {
    const summary = await getShift180Summary(gate.config, exchanged.accessToken).catch(() => null);
    if (summary?.ok) await keepRemote(state.u, fromSummary(summary.data), "enflesh").catch(() => undefined);
  }

  const destination = new URL(state.next, root);
  destination.searchParams.set("shift180", outcome);
  const response = NextResponse.redirect(destination);
  response.headers.set("cache-control", "no-store");
  await setTokenCookie(response, request, gate.config, tokens);
  response.cookies.set(STATE_COOKIE, "", {
    httpOnly: true,
    secure: root.startsWith("https:"),
    path: "/api/enflesh/callback",
    maxAge: 0,
  });
  return response;
}
