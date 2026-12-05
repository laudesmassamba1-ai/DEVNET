/**
 * Contrats de lecture de la tour de contrôle `devnet-connect`.
 *
 * Toutes les routes interrogées sont réservées à `is_admin` et renvoient
 * `Cache-Control: no-store`. Ce module ne décide rien : il décrit ce que le
 * serveur rend et met en forme des nombres. Les actions passent par les
 * routes, jamais par une écriture directe depuis le navigateur.
 */
import type { FleetAnalytics } from "@/lib/fleet-analytics";

export type ConnectSection =
  | "overview"
  | "accounts"
  | "team"
  | "telemetry"
  | "moderation"
  | "system"
  | "audit"
  | "bridge"
  | "bots";

export type SystemPayload = {
  checkedAt: string;
  region: string | null;
  environment: string | null;
  database: {
    configured: boolean;
    ok: boolean;
    latencyMs: number | null;
    reason: string | null;
  };
  counts: Record<string, number>;
  sizeBytes: number | null;
  migration: string | null;
  services: Record<string, boolean>;
};

export type SecurityPayload = {
  counts: {
    total: number;
    active: number;
    last_24h: number;
    credentials: number;
    admins: number;
  };
  sessions: {
    id: string;
    user_id: string;
    pseudo: string;
    prenom: string;
    user_agent: string | null;
    created_at: string;
    expires_at: string;
    active: boolean;
  }[];
  alerts: {
    id: string;
    kind: string;
    severity: "info" | "warning" | "critical";
    subject: string;
    details: Record<string, unknown>;
    created_at: string;
  }[];
  signals: { bruteForce24h: number; failedLogins24h: number };
  auditChain:
    | { ok: true; checked: number }
    | { ok: false; checked: number; brokenAt: string | null; detail: string | null }
    | null;
  moderation: { open: number; critical: number };
};

export type AuditPayload = {
  entries: {
    id: string;
    action: string;
    target_type: string;
    target_id: string;
    details: Record<string, unknown>;
    created_at: string;
    actor_pseudo: string | null;
  }[];
  chain:
    | { ok: true; checked: number }
    | { ok: false; checked: number; brokenAt: string | null; detail: string | null }
    | null;
};

export type TeamMember = {
  id: string;
  prenom: string;
  pseudo: string;
  verified: boolean;
  created_at: string;
  active_sessions: number;
  posts: number;
};

export type TeamPayload = { admins: TeamMember[] };

export type TelemetryNamed = {
  name: string;
  events: number;
  sessions: number;
  last_at?: string;
};

export type TelemetryEvent = {
  name: string;
  kind: string;
  screen: string;
  session_id: string;
  client_at: string;
  props: Record<string, unknown>;
};

export type TelemetryPayload = {
  windowDays: number;
  generatedAt: string;
  totals: {
    events: number;
    sessions: number;
    crash_free_sessions: number;
    errors: number;
    users: number;
    screens: number;
  };
  daily: { day: string; events: number; sessions: number }[];
  errors: TelemetryNamed[];
  screens: TelemetryNamed[];
  gestures: TelemetryNamed[];
  funnel: { started: number; screen: number; action: number; post: number };
  recent: TelemetryEvent[];
};

export type ReportRow = {
  id: string;
  target_type: string;
  reason: string;
  details: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  resolved_at: string | null;
  reporter_pseudo: string;
  target_preview: string;
  target_user_pseudo: string | null;
  target_id: string | null;
};

export type ReportsPayload = { reports: ReportRow[] };

export type AnalyticsPayload = FleetAnalytics & {
  telemetry?: {
    sessions: number;
    crash_free_sessions: number;
    events: number;
    errors: number;
    users: number;
    crash_free_rate: number | null;
    funnel: { start: number; screen: number; action: number; post: number };
    gestures: { name: string; sessions: number; events: number }[];
  };
};

export async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    cache: "no-store",
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Échec de la lecture (${response.status}).`);
  }
  return payload as T;
}

const numberFormat = new Intl.NumberFormat("fr-FR");

export function count(value: number | null | undefined): string {
  return numberFormat.format(value ?? 0);
}

export function percent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${Math.round(value * 100)} %`;
}

export function dateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function dayLabel(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" }).format(date);
}

export function since(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value).getTime();
  if (Number.isNaN(date)) return "—";
  const minutes = Math.max(0, Math.round((Date.now() - date) / 60_000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return `il y a ${Math.round(hours / 24)} j`;
}

export function bytes(value: number | null | undefined): string {
  if (!value) return "—";
  const units = ["o", "Ko", "Mo", "Go", "To"];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${units[unit]}`;
}
