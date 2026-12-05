import { NextResponse } from "next/server";
import { API_NO_STORE, apiOptions } from "@/lib/api/authorize";
import { API_SCOPES, type ApiScopeId } from "@/lib/api/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENDPOINTS: { method: string; path: string; scope: ApiScopeId; description: string }[] = [
  { method: "GET", path: "/api/v1/me", scope: "read", description: "Profil du propriétaire du jeton." },
  { method: "GET", path: "/api/v1/posts", scope: "read", description: "Fil public, hors communautés restreintes." },
  { method: "GET", path: "/api/v1/connect", scope: "analytics:read", description: "Vue agrégée pour devnet-connect." },
  { method: "GET", path: "/api/v1/telemetry", scope: "telemetry:read", description: "Télémétrie sur 30 jours." },
  { method: "GET", path: "/api/v1/accounts?q=", scope: "accounts:read", description: "Recherche de comptes." },
  { method: "POST", path: "/api/v1/accounts/:id/role", scope: "admins:write", description: "Nommer ou retirer un admin." },
  { method: "DELETE", path: "/api/v1/accounts/:id", scope: "accounts:delete", description: "Supprimer un compte (pseudo exact requis)." },
  { method: "GET", path: "/api/v1/team", scope: "accounts:read", description: "Lister les administrateurs." },
  { method: "GET", path: "/api/v1/reports", scope: "moderation:read", description: "Lister les signalements." },
  { method: "PATCH", path: "/api/v1/reports", scope: "moderation:write", description: "Traiter ou écarter un signalement." },
  { method: "GET", path: "/api/v1/system", scope: "analytics:read", description: "État de la base et compteurs." },
];

/** Découverte : aucune donnée métier, seulement le contrat. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      name: "DevNet API",
      version: "1.0.0",
      authentication: "Authorization: Bearer devnet_pat_…",
      documentation: "/settings (section API et intégrations)",
      mcp: "/api/mcp",
      scopes: API_SCOPES.map(({ id, label, description, adminOnly }) => ({
        id,
        label,
        description,
        adminOnly,
      })),
      endpoints: ENDPOINTS,
    },
    { headers: API_NO_STORE },
  );
}

export const OPTIONS = apiOptions;
