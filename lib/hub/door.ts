/**
 * Porte de KICHUB HQ : l'administration de DevNet, pilotée depuis le hub.
 *
 * Deux conditions, jamais une seule :
 *  - un jeton d'API qui a tous les accès, créé par un administrateur toujours en
 *    poste (Réglages, « API et intégrations ») : le révoquer ferme la porte ;
 *  - un membre du hub qui a, avec la même adresse, un compte administrateur ou
 *    modérateur sur DevNet. Le hub ne donne donc aucun droit nouveau.
 *
 * La porte ne réécrit aucune règle : elle rejoue les routes de `/api/admin`.
 * Une route absente de `ROUTES` est introuvable depuis le hub.
 */
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_NO_STORE } from "@/lib/admin-server";
import { API_SCOPES } from "@/lib/api/scopes";
import { authenticateApiToken, hasScope } from "@/lib/api/token-auth";
import { searchAccounts } from "@/lib/api/v1-data";
import { rateLimit } from "@/lib/security/rate-limit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { actAs } from "./actor";

type Handler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>;
type Methods = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", Handler>>;

const load = (module: () => Promise<unknown>) => async () => (await module()) as Methods;

export const ROUTES: Record<string, () => Promise<Methods>> = {
  "accounts": load(() => import("@/app/api/admin/accounts/route")),
  "accounts/:id": load(() => import("@/app/api/admin/accounts/[id]/route")),
  "analytics": load(() => import("@/app/api/admin/analytics/route")),
  "announcements": load(() => import("@/app/api/admin/announcements/route")),
  "appeals": load(() => import("@/app/api/admin/appeals/route")),
  "audit": load(() => import("@/app/api/admin/audit/route")),
  "automation": load(() => import("@/app/api/admin/automation/route")),
  "bots": load(() => import("@/app/api/admin/bots/route")),
  "cases": load(() => import("@/app/api/admin/cases/route")),
  "cases/:id": load(() => import("@/app/api/admin/cases/[id]/route")),
  "compliance": load(() => import("@/app/api/admin/compliance/route")),
  "content": load(() => import("@/app/api/admin/content/route")),
  "data": load(() => import("@/app/api/admin/data/route")),
  "dependencies": load(() => import("@/app/api/admin/dependencies/route")),
  "failover": load(() => import("@/app/api/admin/failover/route")),
  "incidents": load(() => import("@/app/api/admin/incidents/route")),
  "moderation": load(() => import("@/app/api/admin/moderation/route")),
  "moderation/providers": load(() => import("@/app/api/admin/moderation/providers/route")),
  "platform": load(() => import("@/app/api/admin/platform/route")),
  "policy": load(() => import("@/app/api/admin/policy/route")),
  "radar": load(() => import("@/app/api/admin/radar/route")),
  "reports": load(() => import("@/app/api/admin/reports/route")),
  "sanctions": load(() => import("@/app/api/admin/sanctions/route")),
  "security": load(() => import("@/app/api/admin/security/route")),
  "settings": load(() => import("@/app/api/admin/settings/route")),
  "system": load(() => import("@/app/api/admin/system/route")),
  "team": load(() => import("@/app/api/admin/team/route")),
  "telemetry": load(() => import("@/app/api/admin/telemetry/route")),
  "verification": load(() => import("@/app/api/admin/verification/route")),
};

const MAX_BODY = 64 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const refuse = (status: number, code: string, message: string, headers: Record<string, string> = {}): NextResponse =>
  NextResponse.json({ error: { code, message } }, { status, headers: { ...ADMIN_NO_STORE, ...headers } });

type Member = { id: string; pseudo: string; is_admin: boolean; role: string | null };

/** Le compte DevNet qui porte cette adresse, s'il administre ou modère. */
async function memberOf(email: string): Promise<Member | null> {
  const { rows } = await getPostgresPool().query<Member>(
    `select id::text as id, pseudo, is_admin, public.trust_safety_role(id)::text as role
       from public.users where lower(email) = lower($1) limit 2`,
    [email],
  );
  const [member] = rows;
  return rows.length === 1 && (member.is_admin || member.role) ? member : null;
}

export async function openDoor(request: Request, path: string[]): Promise<Response> {
  const auth = await authenticateApiToken(request);
  if (!auth.ok && auth.status === 503) return refuse(503, "unavailable", "La base de DevNet ne répond pas.");
  if (!auth.ok) {
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "inconnu";
    const tries = rateLimit(`hub-refus:${caller}`, { limit: 10, windowMs: 60_000, blockMs: 300_000 });
    return tries.allowed
      ? refuse(401, "hub_token_refused", "Jeton refusé.")
      : refuse(429, "too_many_requests", "Trop d'essais.", { "Retry-After": String(tries.retryAfterSeconds) });
  }

  const email = request.headers.get("x-kichub-membre")?.trim() ?? "";
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254) return refuse(400, "member_missing", "Le membre du hub n'est pas indiqué.");

  if (!API_SCOPES.every((scope) => hasScope(auth.identity, scope.id))) return refuse(403, "hub_token_partial", "Ce jeton n'a pas tous les accès.");

  let member: Member | null;
  try {
    const { rows: [owner] } = await getPostgresPool().query<{ is_admin: boolean }>("select is_admin from public.users where id = $1", [auth.identity.userId]);
    if (!owner?.is_admin) return refuse(401, "hub_token_refused", "Le compte qui a créé ce jeton n'administre plus DevNet.");
    member = await memberOf(email);
  } catch (error) {
    console.error("[hub] membre illisible", error instanceof Error ? error.message : String(error));
    return refuse(503, "unavailable", "La base de DevNet ne répond pas.");
  }
  if (!member) return refuse(403, "member_not_admin", "Cette adresse n'a pas de compte administrateur ou modérateur sur DevNet.");

  const pace = rateLimit(`hub:${member.id}`, { limit: 240, windowMs: 60_000, blockMs: 30_000 });
  if (!pace.allowed) return refuse(429, "too_many_requests", "Trop de demandes.", { "Retry-After": String(pace.retryAfterSeconds) });

  const { id, pseudo, is_admin, role } = member;
  const name = path.join("/");
  if (name === "moi" && request.method === "GET") return NextResponse.json({ pseudo, is_admin, role }, { headers: ADMIN_NO_STORE });

  const url = new URL(request.url);
  if (name === "accounts" && request.method === "GET") {
    if (!is_admin) return refuse(403, "forbidden", "Réservé à l'administration.");
    return NextResponse.json({ accounts: await searchAccounts(id, url.searchParams.get("q") ?? "", 100) }, { headers: ADMIN_NO_STORE });
  }

  const target = path.length === 2 && UUID.test(path[1]) ? path[1] : null;
  const route = target ? `${path[0]}/:id` : name;
  if (!Object.hasOwn(ROUTES, route)) return refuse(404, "unknown_route", "Cette page n'existe pas pour le hub.");
  const handler = (await ROUTES[route]())[request.method as keyof Methods];
  if (!handler) return refuse(405, "method_not_allowed", "Action impossible ici.");

  let body: string | undefined;
  if (request.method !== "GET") {
    body = await request.text();
    if (Buffer.byteLength(body) > MAX_BODY) return refuse(413, "too_large", "Demande trop grande.");
  }
  // Ni le jeton, ni l'adresse du membre, ni un cookie n'arrivent jusqu'à la route.
  const inner = new NextRequest(new URL(`/api/admin/${name}${url.search}`, url.origin), {
    method: request.method,
    headers: { "content-type": "application/json", "user-agent": "kichub-hq" },
    body: body || undefined,
  });
  return actAs(id, () => handler(inner, { params: Promise.resolve({ id: target ?? "" }) }));
}
