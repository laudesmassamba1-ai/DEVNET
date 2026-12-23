/**
 * Lecture de l'écran « Fournisseurs IA ».
 *
 * Deux sources, jamais mélangées :
 *  - l'environnement, pour savoir ce qui est configuré et activé ;
 *  - `moderation_flags`, pour compter les constats réellement enregistrés.
 *
 * Les appels aux fournisseurs ne sont pas journalisés un par un. Les chiffres
 * ci-dessous sont donc des **constats**, pas des requêtes consommées. Une
 * absence de constat ne veut pas dire une absence d'appel : elle veut dire
 * que le fournisseur n'a rien retenu.
 */
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import {
  moderationEnsembleConfiguration,
  moderationProviderStates,
  type ModerationEnsembleConfiguration,
  type ModerationProviderState,
} from "@/lib/trust-safety/providers";

export type ProviderUsage = {
  findings24h: number;
  findings7d: number;
  critical24h: number;
  lastFindingAt: string | null;
};

export type ProviderFindingDetail = string | number | boolean | string[] | null;

export type ProviderFinding = {
  id: string;
  provider: string;
  category: string | null;
  score: number | null;
  targetType: string;
  targetId: string;
  severity: "info" | "warning" | "critical";
  reason: string;
  status: "open" | "confirmed" | "dismissed";
  createdAt: string;
  details: Record<string, ProviderFindingDetail>;
};

export type ModerationProvidersPayload = {
  checkedAt: string;
  databaseAvailable: boolean;
  config: ModerationEnsembleConfiguration;
  providers: ModerationProviderState[];
  usage: Record<string, ProviderUsage>;
  totals: {
    findings24h: number;
    findings7d: number;
    critical24h: number;
    consensus24h: number;
  };
  findings: ProviderFinding[];
};

type UsageRow = {
  provider: string;
  findings_24h: number;
  findings_7d: number;
  critical_24h: number;
  last_finding_at: Date | string | null;
};

type FindingRow = {
  id: string;
  target_type: string;
  target_id: string;
  severity: "info" | "warning" | "critical";
  reason: string;
  details: Record<string, unknown> | null;
  status: "open" | "confirmed" | "dismissed";
  created_at: Date | string;
};

function iso(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function usageOf(rows: UsageRow[]): Record<string, ProviderUsage> {
  const usage: Record<string, ProviderUsage> = {};
  for (const row of rows) {
    usage[row.provider] = {
      findings24h: Number(row.findings_24h ?? 0),
      findings7d: Number(row.findings_7d ?? 0),
      critical24h: Number(row.critical_24h ?? 0),
      lastFindingAt: iso(row.last_finding_at),
    };
  }
  return usage;
}

const DETAIL_KEYS = new Set([
  "engine",
  "provider",
  "category",
  "score",
  "model",
  "flagged",
  "verdict",
  "code",
  "providers",
  "field",
  "table",
  "heuristic",
  "poster",
]);

/**
 * Détail technique d'un constat, sans contenu utilisateur.
 *
 * `moderation_flags.details` peut contenir des termes, des empreintes ou
 * d'autres preuves. La console n'en expose qu'une liste blanche de codes de
 * moteur : le texte signalé n'a rien à faire dans un écran de supervision.
 */
function sanitizeDetails(details: Record<string, unknown>): Record<string, ProviderFindingDetail> {
  const clean: Record<string, ProviderFindingDetail> = {};
  for (const key of DETAIL_KEYS) {
    if (!(key in details)) continue;
    const value = details[key];
    if (typeof value === "string") {
      clean[key] = value.slice(0, 120);
    } else if (typeof value === "number" || typeof value === "boolean") {
      clean[key] = value;
    } else if (Array.isArray(value)) {
      clean[key] = value
        .filter((item): item is string => typeof item === "string")
        .slice(0, 10)
        .map((item) => item.slice(0, 80));
    }
  }
  return clean;
}

function findingOf(row: FindingRow): ProviderFinding {
  const details = row.details ?? {};
  return {
    id: row.id,
    provider:
      typeof details.provider === "string" && details.provider.length > 0
        ? details.provider
        : "inconnu",
    category: typeof details.category === "string" ? details.category : null,
    score: typeof details.score === "number" ? details.score : null,
    targetType: row.target_type,
    targetId: row.target_id,
    severity: row.severity,
    reason: row.reason,
    status: row.status,
    createdAt: iso(row.created_at) ?? new Date(0).toISOString(),
    details: sanitizeDetails(details),
  };
}

export async function readModerationProviders(): Promise<ModerationProvidersPayload> {
  const providers = moderationProviderStates();
  const config = moderationEnsembleConfiguration();

  let databaseAvailable = true;
  let usageRows: UsageRow[] = [];
  let findingRows: FindingRow[] = [];

  try {
    const pool = getPostgresPool();
    const [usage, findings] = await Promise.all([
      pool.query<UsageRow>(
        `select coalesce(details->>'provider', 'inconnu') as provider,
                count(*) filter (where created_at >= now() - interval '24 hours')::int as findings_24h,
                count(*)::int as findings_7d,
                count(*) filter (where severity = 'critical' and created_at >= now() - interval '24 hours')::int as critical_24h,
                max(created_at) as last_finding_at
           from public.moderation_flags
          where details->>'engine' = 'ensemble'
            and created_at >= now() - interval '7 days'
          group by 1`,
      ),
      pool.query<FindingRow>(
        `select id, target_type, target_id, severity, reason, details, status, created_at
           from public.moderation_flags
          where details->>'engine' = 'ensemble'
          order by created_at desc
          limit 50`,
      ),
    ]);
    usageRows = usage.rows;
    findingRows = findings.rows;
  } catch {
    // La configuration reste lisible même si la base est indisponible :
    // l'écran doit dire « pas de données », pas « pas de fournisseurs ».
    databaseAvailable = false;
  }

  const usage = usageOf(usageRows);
  const total = (key: keyof ProviderUsage) =>
    Object.values(usage).reduce(
      (sum, item) => sum + (typeof item[key] === "number" ? item[key] : 0),
      0,
    );

  return {
    checkedAt: new Date().toISOString(),
    databaseAvailable,
    config,
    providers,
    usage,
    totals: {
      findings24h: total("findings24h"),
      findings7d: total("findings7d"),
      critical24h: total("critical24h"),
      consensus24h: usage.ensemble?.findings24h ?? 0,
    },
    findings: findingRows.map(findingOf),
  };
}
