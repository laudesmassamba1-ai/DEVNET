/**
 * Catalogue des fournisseurs de modération.
 *
 * Ce module ne fait aucun appel réseau et ne lit aucun secret : il décrit
 * ce que chaque fournisseur sait faire, ses limites gratuites connues et
 * s'il est configuré. La console d'administration s'en sert pour distinguer
 * « pas de clé » de « clé présente mais fournisseur désactivé ».
 *
 * Les quotas sont **documentés**, pas mesurés. Les appels réels ne sont pas
 * journalisés un par un : seuls les constats retenus le sont. L'écran doit
 * donc présenter les quotas comme des plafonds, jamais comme un solde.
 */
import {
  enabledProviders,
  ensembleSettings,
  type ModerationProvider,
} from "./ensemble";

export type ProviderId = "local" | ModerationProvider;

export type ProviderQuota = {
  limit: number;
  window: "minute" | "jour";
  unit: string;
  note?: string;
};

export type ProviderCatalogEntry = {
  id: ProviderId;
  label: string;
  model: string;
  capabilities: readonly ("texte" | "image")[];
  quotas: readonly ProviderQuota[];
  note: string;
};

export const MODERATION_PROVIDER_CATALOG = [
  {
    id: "local",
    label: "Moteur local",
    model: "règles, lexiques, liens et secrets",
    capabilities: ["texte", "image"],
    quotas: [],
    note: "Toujours actif, aucun appel réseau. Il bloque sans consommer de quota et reste le seul juge des messages privés par défaut.",
  },
  {
    id: "openai",
    label: "OpenAI Moderation",
    model: "omni-moderation-latest",
    capabilities: ["texte", "image"],
    quotas: [
      { limit: 250, window: "minute", unit: "requêtes" },
      { limit: 5_000, window: "jour", unit: "requêtes" },
    ],
    note: "Endpoint de modération gratuit. Les images sont envoyées en data URL base64 avant le stockage ; une panne OpenAI ne bloque pas l'envoi.",
  },
  {
    id: "groq",
    label: "Groq Safeguard",
    model: "gpt-oss-safeguard-20b",
    capabilities: ["texte"],
    quotas: [
      { limit: 3, window: "minute", unit: "requêtes", note: "10/min à partir du 14 décembre 2026" },
      { limit: 1_000, window: "jour", unit: "requêtes", note: "100/jour à partir du 14 décembre 2026" },
    ],
    note: "Politique personnalisée : spam, arnaque, harcèlement et contenu ambigu. Texte uniquement.",
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    model: "@cf/meta/llama-guard-3-8b",
    capabilities: ["texte"],
    quotas: [
      { limit: 10_000, window: "jour", unit: "Neurons", note: "Unité de calcul, pas un nombre de requêtes" },
    ],
    note: "Second avis indépendant, dans l'écosystème Cloudflare. Texte uniquement.",
  },
] as const satisfies readonly ProviderCatalogEntry[];

export type ModerationProviderState = ProviderCatalogEntry & {
  configured: boolean;
  enabled: boolean;
  alwaysOn: boolean;
};

function hasEnv(name: string): boolean {
  return (process.env[name] ?? "").trim().length > 0;
}

function isConfigured(id: ProviderId): boolean {
  switch (id) {
    case "local":
      return true;
    case "openai":
      return hasEnv("OPENAI_API_KEY");
    case "groq":
      return hasEnv("GROQ_API_KEY");
    case "cloudflare":
      return hasEnv("CLOUDFLARE_ACCOUNT_ID") && hasEnv("CLOUDFLARE_AI_API_TOKEN");
  }
}

/** État affichable des fournisseurs, sans jamais révéler une clé. */
export function moderationProviderStates(): ModerationProviderState[] {
  const enabled = new Set(enabledProviders());
  return MODERATION_PROVIDER_CATALOG.map((entry) => ({
    ...entry,
    configured: isConfigured(entry.id),
    enabled: entry.id === "local" || enabled.has(entry.id),
    alwaysOn: entry.id === "local",
  }));
}

export type ModerationEnsembleConfiguration = {
  mode: "off" | "auto";
  requested: string[];
  timeoutMs: number;
  imageTimeoutMs: number;
  privateMessages: boolean;
};

export function moderationEnsembleConfiguration(): ModerationEnsembleConfiguration {
  return ensembleSettings();
}
