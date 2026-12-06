/**
 * Serveur MCP de DevNet.
 *
 * Transport Streamable HTTP en JSON : un POST contient une requête JSON-RPC
 * 2.0, la réponse est un objet JSON (ou un tableau pour un lot). Aucun état
 * de session n'est conservé côté serveur — le jeton porte l'identité et les
 * portées, ce qui rend le serveur utilisable derrière plusieurs instances.
 *
 * Les outils ne sont pas un contournement de l'administration : ils relisent
 * le rôle du propriétaire à chaque appel et réutilisent les mêmes fonctions
 * que la tour (`lib/admin-actions`, `lib/api/v1-data`).
 */
import { NextResponse } from "next/server";
import { authenticateApiToken, hasScope, type ApiTokenIdentity } from "@/lib/api/token-auth";
import { isAdminAccount, API_NO_STORE } from "@/lib/api/authorize";
import { deleteAccount, setAdminRole } from "@/lib/admin-actions";
import { listAdmins, listReports, readOverview, readTelemetry, searchAccounts, systemStatus } from "@/lib/api/v1-data";
import { writeAudit } from "@/lib/admin-audit";
import { BOT_ROSTER, runBotFleet } from "@/lib/bots/fleet";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRpcId = string | number | null;

/** Versions que le serveur sait réellement parler, de la plus récente à la plus ancienne. */
export const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

/** Négocie la version : on ne renvoie jamais une version qu'on n'implémente pas. */
export function negotiateProtocol(requested: string | undefined): string {
  return SUPPORTED_PROTOCOLS.includes(requested as (typeof SUPPORTED_PROTOCOLS)[number])
    ? (requested as string)
    : SUPPORTED_PROTOCOLS[0];
}

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: JsonRpcId;
  method?: string;
  params?: Record<string, unknown>;
};

type ToolDefinition = {
  name: string;
  title: string;
  description: string;
  scope: string;
  inputSchema: Record<string, unknown>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TOOLS: readonly ToolDefinition[] = [
  {
    name: "devnet_overview",
    title: "Vue d'ensemble DevNet",
    description:
      "Comptes, publications, sessions actives, signalements ouverts, DAU/MAU, inscriptions récentes et fiabilité télémétrique.",
    scope: "analytics:read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "devnet_telemetry",
    title: "Télémétrie DevNet",
    description:
      "Sessions, erreurs, écrans, gestes et entonnoir d'activation sur 30 jours.",
    scope: "telemetry:read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "devnet_search_accounts",
    title: "Chercher des comptes",
    description: "Recherche par pseudo, prénom ou email. Réservé aux administrateurs.",
    scope: "accounts:read",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Texte recherché (vide = premiers comptes)." },
        limit: { type: "integer", minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "devnet_list_admins",
    title: "Lister les administrateurs",
    description: "Administrateurs actuels, avec sessions actives et nombre de publications.",
    scope: "accounts:read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "devnet_set_admin",
    title: "Nommer ou retirer un administrateur",
    description:
      "Accorde ou retire le rôle admin. Refuse l'auto-retrait et le retrait du dernier administrateur.",
    scope: "admins:write",
    inputSchema: {
      type: "object",
      properties: {
        userId: { type: "string", description: "UUID du compte." },
        grant: { type: "boolean", description: "true pour nommer, false pour retirer." },
      },
      required: ["userId", "grant"],
      additionalProperties: false,
    },
  },
  {
    name: "devnet_list_reports",
    title: "Lister les signalements",
    description: "File de modération avec aperçu de la cible.",
    scope: "moderation:read",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["open", "resolved", "dismissed", "all"], default: "open" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "devnet_resolve_report",
    title: "Classer un signalement",
    description: "Marque un signalement comme traité ou écarté, avec journal d'audit.",
    scope: "moderation:write",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID du signalement." },
        status: { type: "string", enum: ["resolved", "dismissed"] },
      },
      required: ["id", "status"],
      additionalProperties: false,
    },
  },
  {
    name: "devnet_system_status",
    title: "État du système",
    description: "Latence de la base, compteurs et dernière migration appliquée.",
    scope: "analytics:read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "devnet_delete_account",
    title: "Supprimer un compte",
    description:
      "Suppression définitive, irréversible. Exige le pseudo exact et la portée accounts:delete. Refuse son propre compte et le dernier administrateur.",
    scope: "accounts:delete",
    inputSchema: {
      type: "object",
      properties: {
        userId: { type: "string", description: "UUID du compte à supprimer." },
        confirmPseudo: { type: "string", description: "Pseudo exact du compte, pour confirmation." },
      },
      required: ["userId", "confirmPseudo"],
      additionalProperties: false,
    },
  },
  {
    name: "devnet_bots",
    title: "Flotte de bots",
    description:
      "Derniers tours et constats preuvés d'Atlas (infrastructure), Argus (modération) et Pulse (produit). Lecture seule.",
    scope: "analytics:read",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 50, default: 12 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "devnet_run_bots",
    title: "Lancer un tour de bots",
    description:
      "Exécute une passe des trois bots, écrit l'historique et ouvre un incident par constat critique. Ne sanctionne aucun compte.",
    scope: "admins:write",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
] as const;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.trunc(n), min), max);
}

function jsonResult(id: JsonRpcId, result: unknown): Record<string, unknown> {
  return { jsonrpc: "2.0", id, result };
}

function jsonError(id: JsonRpcId, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function toolResult(data: unknown, isError = false): Record<string, unknown> {
  const body = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  return {
    content: [{ type: "text", text: body }],
    structuredContent: typeof data === "object" && data !== null ? data : { result: data },
    isError,
  };
}

async function dispatchTool(
  identity: ApiTokenIdentity,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const tool = TOOLS.find((entry) => entry.name === name);
  if (!tool) return toolResult(`Outil inconnu : ${name}.`, true);
  if (!hasScope(identity, tool.scope)) {
    return toolResult(`Portée ${tool.scope} requise pour ${name}.`, true);
  }
  if (tool.scope !== "read" && !(await isAdminAccount(identity.userId))) {
    return toolResult("Le propriétaire du jeton n'est plus administrateur.", true);
  }

  switch (name) {
    case "devnet_overview":
      return toolResult(await readOverview(identity.userId));

    case "devnet_telemetry":
      return toolResult(await readTelemetry(identity.userId));

    case "devnet_search_accounts": {
      const accounts = await searchAccounts(
        identity.userId,
        text(args.query),
        integer(args.limit, 25, 1, 100),
      );
      return toolResult({ accounts, count: accounts.length });
    }

    case "devnet_list_admins":
      return toolResult({ admins: await listAdmins(identity.userId) });

    case "devnet_set_admin": {
      const userId = text(args.userId);
      if (!UUID.test(userId) || typeof args.grant !== "boolean") {
        return toolResult("userId (UUID) et grant (booléen) sont requis.", true);
      }
      const result = await setAdminRole(identity.userId, userId, args.grant, "mcp");
      if (!result.ok) return toolResult(result.error, true);
      return toolResult({ ok: true, account: result.value });
    }

    case "devnet_list_reports": {
      const status = args.status;
      const filter =
        status === "all" || status === "resolved" || status === "dismissed" ? status : "open";
      return toolResult({ reports: await listReports(identity.userId, filter) });
    }

    case "devnet_resolve_report": {
      const id = text(args.id);
      const status = args.status === "resolved" || args.status === "dismissed" ? args.status : null;
      if (!UUID.test(id) || !status) return toolResult("id (UUID) et status valides requis.", true);
      const result = await getPostgresPool().query(
        `update public.reports set status = $2 where id = $1 returning id::text as id, status`,
        [id, status],
      );
      if (result.rowCount !== 1) return toolResult("Signalement introuvable.", true);
      await writeAudit({
        actorId: identity.userId,
        action: status === "resolved" ? "report.resolve" : "report.dismiss",
        targetType: "report",
        targetId: id,
        details: { via: "mcp", tokenId: identity.tokenId },
      });
      return toolResult({ ok: true, report: result.rows[0] });
    }

    case "devnet_bots": {
      const pool = getPostgresPool();
      const limit = integer(args.limit, 12, 1, 50);
      const [runs, findings] = await Promise.all([
        pool.query(
          `select id::text as id, trigger_kind, status, findings, critical,
                  duration_ms, started_at::text as started_at,
                  finished_at::text as finished_at
             from public.bot_runs
            order by started_at desc
            limit $1`,
          [limit],
        ),
        pool.query(
          `with latest as (
             select id from public.bot_runs order by started_at desc limit 1
           ), dedup as (
             select distinct on (bot, title)
                    id::text as id, bot, severity, title, detail, evidence, action,
                    created_at::text as created_at,
                    (run_id = (select id from latest)) as active
               from public.bot_findings
              order by bot, title, created_at desc
           )
           select * from dedup order by created_at desc limit 40`,
        ),
      ]);
      return toolResult({
        roster: BOT_ROSTER,
        runs: runs.rows,
        findings: findings.rows,
      });
    }

    case "devnet_run_bots": {
      const run = await runBotFleet({ trigger: "manual", actorId: identity.userId });
      return toolResult({ run });
    }

    case "devnet_system_status":
      return toolResult(await systemStatus(identity.userId));

    case "devnet_delete_account": {
      const userId = text(args.userId);
      const confirmPseudo = text(args.confirmPseudo);
      if (!UUID.test(userId) || !confirmPseudo) {
        return toolResult("userId (UUID) et confirmPseudo sont requis.", true);
      }
      const result = await deleteAccount(identity.userId, userId, confirmPseudo, "mcp");
      if (!result.ok) return toolResult(result.error, true);
      return toolResult({ ok: true, ...result.value });
    }

    default:
      return toolResult("Outil non implémenté.", true);
  }
}

async function handleMessage(
  message: JsonRpcRequest,
  identity: ApiTokenIdentity,
): Promise<Record<string, unknown> | null> {
  const id = message.id ?? null;
  if (message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return jsonError(id, -32600, "Requête JSON-RPC invalide.");
  }

  // Une notification JSON-RPC (sans id) ne reçoit jamais de réponse, même en
  // erreur : le client ne l'attend pas et un corps inattendu casserait le flux.
  if (message.method.startsWith("notifications/") || message.id === undefined) return null;

  switch (message.method) {
    case "initialize": {
      return jsonResult(id, {
        protocolVersion: negotiateProtocol(text(message.params?.protocolVersion)),
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "devnet", title: "DevNet", version: "1.0.0" },
        instructions:
          "Outils internes de DevNet. Les portées du jeton décident de ce qui est visible. Les actions irréversibles restent soumises aux garde-fous serveur.",
      });
    }

    case "ping":
      return jsonResult(id, {});

    case "tools/list":
      return jsonResult(id, {
        tools: TOOLS.filter((tool) => hasScope(identity, tool.scope)).map((tool) => ({
          name: tool.name,
          title: tool.title,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: {
            readOnlyHint: !["admins:write", "moderation:write", "accounts:delete"].includes(
              tool.scope,
            ),
            destructiveHint: tool.scope === "accounts:delete",
          },
        })),
      });

    case "tools/call": {
      const name = text(message.params?.name);
      const args =
        message.params?.arguments && typeof message.params.arguments === "object"
          ? (message.params.arguments as Record<string, unknown>)
          : {};
      if (!name) return jsonError(id, -32602, "Nom d'outil manquant.");
      return jsonResult(id, await dispatchTool(identity, name, args));
    }

    default:
      return jsonError(id, -32601, `Méthode inconnue : ${message.method}`);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await authenticateApiToken(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: API_NO_STORE });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      jsonError(null, -32700, "JSON illisible."),
      { status: 400, headers: API_NO_STORE },
    );
  }

  const messages = Array.isArray(payload) ? payload : [payload];
  if (messages.length === 0 || messages.length > 20) {
    return NextResponse.json(
      jsonError(null, -32600, "Un lot doit contenir entre 1 et 20 messages."),
      { status: 400, headers: API_NO_STORE },
    );
  }

  const limited = rateLimit(`mcp:${auth.identity.tokenId}`, {
    limit: 120,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      jsonError(null, -32000, "Trop de requêtes MCP."),
      {
        status: 429,
        headers: { ...API_NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  const responses: Record<string, unknown>[] = [];
  for (const message of messages) {
    if (typeof message !== "object" || message === null) {
      responses.push(jsonError(null, -32600, "Message invalide."));
      continue;
    }
    try {
      const response = await handleMessage(message as JsonRpcRequest, auth.identity);
      if (response) responses.push(response);
    } catch (error) {
      console.error(
        "[mcp] outil en échec",
        (error as { message?: string }).message ?? String(error),
      );
      responses.push(jsonError((message as JsonRpcRequest).id ?? null, -32603, "Erreur interne."));
    }
  }

  if (responses.length === 0) {
    return new NextResponse(null, { status: 202, headers: API_NO_STORE });
  }
  return NextResponse.json(Array.isArray(payload) ? responses : responses[0], {
    headers: API_NO_STORE,
  });
}

/** Découverte publique : ce que le serveur expose, sans révéler de données. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      name: "devnet",
      title: "DevNet MCP",
      transport: "streamable-http",
      endpoint: "/api/mcp",
      protocolVersion: SUPPORTED_PROTOCOLS[0],
      protocolVersions: SUPPORTED_PROTOCOLS,
      authentication: "Authorization: Bearer devnet_pat_…",
      tools: TOOLS.map((tool) => ({ name: tool.name, title: tool.title, scope: tool.scope })),
    },
    { headers: API_NO_STORE },
  );
}

export const OPTIONS = (): NextResponse => new NextResponse(null, { status: 204, headers: API_NO_STORE });
