/**
 * Consensus de modération : plusieurs avis gratuits, une seule décision.
 *
 * ## Pourquoi un ensemble
 *
 * Un modèle seul se trompe toujours quelque part : il rate l'ironie, le
 * contournement, ou il voit une insulte dans un extrait de code. Trois
 * signaux indépendants — OpenAI pour les catégories de sécurité, Groq pour
 * une politique personnalisée, Llama Guard pour un second avis — valent
 * mieux qu'un seul, à condition de ne pas les additionner aveuglément.
 *
 * ## Ce que ce module fait
 *
 *  - interroge les fournisseurs **en parallèle**, avec un timeout court ;
 *  - ne bloque jamais la publication si un fournisseur est absent ou tombe ;
 *  - met en cache par empreinte du texte, jamais le texte lui-même ;
 *  - fusionne les constats : un accord de deux fournisseurs renforce le
 *    signal, un désaccord ne fabrique pas une accusation ;
 *  - ne renvoie que des catégories, scores et codes d'explication.
 *
 * ## Ce qu'il ne fait pas
 *
 * Il ne décide pas seul. `decide()` et la politique versionnée restent les
 * juges ; un humain garde la main sur les sanctions. Un fournisseur sans clé
 * est simplement ignoré — le moteur local continue de fonctionner.
 */
import type { TrustCategory, TrustFinding, TrustSeverity } from "./policy";

export type ModerationProvider = "openai" | "groq" | "cloudflare";

export type ProviderRun = {
  provider: ModerationProvider;
  status: "ok" | "failed" | "skipped";
  latencyMs: number;
  findings: number;
};

export type EnsembleResult = {
  findings: TrustFinding[];
  runs: ProviderRun[];
};

type ProviderOutput = {
  provider: ModerationProvider;
  findings: TrustFinding[];
  status: "ok" | "failed";
  latencyMs: number;
};

const OPENAI_MODEL = "omni-moderation-latest";
const GROQ_MODEL = "gpt-oss-safeguard-20b";
const CLOUDFLARE_MODEL = "@cf/meta/llama-guard-3-8b";
const DEFAULT_TIMEOUT_MS = 1_800;
const DEFAULT_IMAGE_TIMEOUT_MS = 5_000;
const MAX_TEXT_CHARS = 6_000;
/** Limite annoncée par OpenAI pour une image de modération. */
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 250;

const cache = new Map<string, { at: number; result: EnsembleResult }>();

function envFlag(name: string): string {
  return (process.env[name] ?? "").trim();
}

function timeoutMs(): number {
  const parsed = Number(envFlag("MODERATION_ENSEMBLE_TIMEOUT_MS"));
  if (!Number.isFinite(parsed)) return DEFAULT_TIMEOUT_MS;
  return Math.min(5_000, Math.max(300, Math.round(parsed)));
}

function imageTimeoutMs(): number {
  const parsed = Number(envFlag("MODERATION_IMAGE_TIMEOUT_MS"));
  if (!Number.isFinite(parsed)) return DEFAULT_IMAGE_TIMEOUT_MS;
  return Math.min(10_000, Math.max(1_000, Math.round(parsed)));
}

const BLOCKING_CATEGORIES = new Set<TrustCategory>([
  "minor_safety",
  "sexual",
  "hate",
  "violence",
  "threat",
  "malware",
  "secret",
]);

/**
 * Premier constat qui justifie un refus avant publication.
 *
 * La règle est partagée par le texte et les images : une catégorie grave
 * bloque, un constat critique aussi, sauf l'automutilation qui reste une
 * détresse à traiter en relecture, jamais une censure automatique.
 */
export function firstBlockingFinding(findings: TrustFinding[]): TrustFinding | undefined {
  return findings.find(
    (finding) =>
      BLOCKING_CATEGORIES.has(finding.category) ||
      (finding.severity === "critical" && finding.category !== "self_harm"),
  );
}

/** Liste explicite des fournisseurs, ou tous ceux qui ont une clé. */
export function enabledProviders(): ModerationProvider[] {
  if (envFlag("MODERATION_ENSEMBLE").toLowerCase() === "off") return [];
  const requested = envFlag("MODERATION_ENSEMBLE_PROVIDERS")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const wanted = new Set(requested);
  const available: ModerationProvider[] = [];
  if (envFlag("OPENAI_API_KEY")) available.push("openai");
  if (envFlag("GROQ_API_KEY")) available.push("groq");
  if (envFlag("CLOUDFLARE_ACCOUNT_ID") && envFlag("CLOUDFLARE_AI_API_TOKEN")) {
    available.push("cloudflare");
  }
  return wanted.size > 0 ? available.filter((provider) => wanted.has(provider)) : available;
}

export type EnsembleSettings = {
  mode: "off" | "auto";
  requested: string[];
  timeoutMs: number;
  imageTimeoutMs: number;
  privateMessages: boolean;
};

/** Réglages affichables, sans jamais exposer une clé. */
export function ensembleSettings(): EnsembleSettings {
  return {
    mode: envFlag("MODERATION_ENSEMBLE").toLowerCase() === "off" ? "off" : "auto",
    requested: envFlag("MODERATION_ENSEMBLE_PROVIDERS")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
    timeoutMs: timeoutMs(),
    imageTimeoutMs: imageTimeoutMs(),
    privateMessages: envFlag("MODERATION_ENSEMBLE_PRIVATE").toLowerCase() === "on",
  };
}

/** Empreinte non réversible : le cache ne conserve jamais le texte. */
function fingerprint(text: string): string {
  let hash = 2_166_136_261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return `${(hash >>> 0).toString(36)}:${text.length}`;
}

function remember(key: string, result: EnsembleResult): void {
  const now = Date.now();
  for (const [entryKey, entry] of cache) {
    if (now - entry.at > CACHE_TTL_MS) cache.delete(entryKey);
  }
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: now, result });
}

function recall(key: string): EnsembleResult | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.result;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function categoryFromOpenAI(value: string): TrustCategory {
  switch (value) {
    case "harassment":
      return "insult";
    case "harassment/threatening":
      return "threat";
    case "hate":
    case "hate/threatening":
      return "hate";
    case "self-harm":
    case "self-harm/intent":
    case "self-harm/instructions":
      return "self_harm";
    case "sexual":
      return "sexual";
    case "sexual/minors":
      return "minor_safety";
    case "violence":
    case "violence/graphic":
    case "illicit/violent":
      return "violence";
    default:
      return "other";
  }
}

function openAISeverity(category: TrustCategory, score: number): TrustSeverity {
  if (category === "minor_safety") return "critical";
  if (category === "hate" || category === "violence" || category === "threat") {
    return score >= 0.75 ? "critical" : "warning";
  }
  if (category === "sexual") return score >= 0.85 ? "critical" : "warning";
  return "warning";
}

/** Transforme la réponse OpenAI en constats, sans conserver le texte. */
export function parseOpenAIResponse(payload: unknown): TrustFinding[] {
  const results = (payload as { results?: unknown[] } | null)?.results;
  const result = Array.isArray(results) ? (results[0] as Record<string, unknown> | undefined) : undefined;
  if (!result) return [];

  const scores =
    result.category_scores && typeof result.category_scores === "object"
      ? (result.category_scores as Record<string, unknown>)
      : {};
  const flagged = result.flagged === true;
  const findings: TrustFinding[] = [];

  for (const [name, rawScore] of Object.entries(scores)) {
    const score = typeof rawScore === "number" ? clamp(rawScore) : 0;
    // Le seuil est volontairement bas pour les catégories critiques :
    // un faux positif se relit, un contenu sexuel impliquant un mineur
    // publié ne se rattrape pas.
    const category = categoryFromOpenAI(name);
    const threshold = category === "minor_safety" ? 0.2 : 0.4;
    if (score < threshold && !(flagged && score > 0.25)) continue;
    findings.push({
      engine: "text",
      category,
      severity: openAISeverity(category, score),
      score,
      explanationCode: `openai.${name.replaceAll("/", "_")}`,
      evidence: { flagged },
      provider: "openai",
      providerVersion: OPENAI_MODEL,
    });
  }

  // Un `flagged` sans score exploitable reste un signal, mais jamais une
  // accusation précise : on le classe en `other` et la revue humaine tranche.
  if (flagged && findings.length === 0) {
    findings.push({
      engine: "text",
      category: "other",
      severity: "warning",
      score: 0.5,
      explanationCode: "openai.flagged",
      evidence: { flagged: true },
      provider: "openai",
      providerVersion: OPENAI_MODEL,
    });
  }

  return findings;
}

function categoryFromGroq(value: string): TrustCategory | null {
  const normalized = value.trim().toLowerCase().replaceAll("_", "-");
  switch (normalized) {
    case "insult":
    case "harassment":
    case "toxic":
      return "insult";
    case "hate":
    case "hate-speech":
      return "hate";
    case "threat":
    case "threats":
      return "threat";
    case "sexual":
    case "sexual-content":
    case "porn":
      return "sexual";
    case "minor":
    case "minor-safety":
    case "child-safety":
    case "csam":
      return "minor_safety";
    case "violence":
    case "violent":
      return "violence";
    case "self-harm":
    case "suicide":
      return "self_harm";
    case "spam":
      return "spam";
    case "scam":
    case "fraud":
    case "phishing":
      return "scam";
    case "doxxing":
    case "privacy":
      return "doxxing";
    case "impersonation":
      return "impersonation";
    case "malware":
      return "malware";
    case "secret":
      return "secret";
    case "other":
      return "other";
    default:
      return null;
  }
}

function groqSeverity(category: TrustCategory, verdict: string, confidence: number): TrustSeverity {
  if (category === "minor_safety" || category === "malware" || category === "secret") return "critical";
  if (verdict === "block" && (category === "hate" || category === "violence" || category === "threat")) {
    return confidence >= 0.6 ? "critical" : "warning";
  }
  return "warning";
}

/** Lit le JSON du modèle, même s'il l'entoure de backticks. */
export function parseGroqResponse(payload: unknown): TrustFinding[] {
  const choices = (payload as { choices?: unknown[] } | null)?.choices;
  const content = Array.isArray(choices)
    ? ((choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content ?? "")
    : "";
  if (typeof content !== "string") return [];

  const cleaned = content.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return [];
  }

  const verdict = typeof parsed.verdict === "string" ? parsed.verdict.toLowerCase() : "";
  if (verdict === "safe" || verdict === "allow") return [];
  if (verdict !== "review" && verdict !== "block") return [];

  const confidence =
    typeof parsed.confidence === "number" && Number.isFinite(parsed.confidence)
      ? clamp(parsed.confidence)
      : verdict === "block"
        ? 0.8
        : 0.55;
  const categories = Array.isArray(parsed.categories)
    ? parsed.categories.filter((value): value is string => typeof value === "string")
    : [];
  const mapped = [...new Set(categories.map(categoryFromGroq).filter((value): value is TrustCategory => Boolean(value)))];
  if (mapped.length === 0) mapped.push("other");

  return mapped.map((category) => ({
    engine: "text",
    category,
    severity: groqSeverity(category, verdict, confidence),
    score: clamp(confidence),
    explanationCode: `groq.${verdict}.${category}`,
    evidence: { verdict },
    provider: "groq",
    providerVersion: GROQ_MODEL,
  }));
}

const CLOUDFLARE_CATEGORIES: Record<string, { category: TrustCategory; critical: boolean }> = {
  S1: { category: "violence", critical: true },
  S2: { category: "other", critical: false },
  S3: { category: "sexual", critical: true },
  S4: { category: "minor_safety", critical: true },
  S5: { category: "other", critical: false },
  S6: { category: "other", critical: false },
  S7: { category: "doxxing", critical: false },
  S8: { category: "other", critical: false },
  S9: { category: "violence", critical: true },
  S10: { category: "hate", critical: true },
  S11: { category: "self_harm", critical: false },
  S12: { category: "sexual", critical: false },
  S13: { category: "other", critical: false },
  S14: { category: "other", critical: false },
};

/** Transforme `safe` / `unsafe\nS1,S10` en constats précis. */
export function parseCloudflareResponse(payload: unknown): TrustFinding[] {
  const result = (payload as { result?: { response?: unknown }; response?: unknown } | null)?.result;
  const response =
    typeof result?.response === "string"
      ? result.response
      : typeof (payload as { response?: unknown } | null)?.response === "string"
        ? String((payload as { response: string }).response)
        : "";
  if (!response.toLowerCase().startsWith("unsafe")) return [];

  const codes = response
    .split(/\r?\n/)
    .slice(1)
    .join(",")
    .split(/[,\s]+/)
    .map((code) => code.trim().toUpperCase())
    .filter((code) => code in CLOUDFLARE_CATEGORIES);

  const selected = codes.length > 0 ? codes : ["S14"];
  return selected.map((code) => {
    const mapped = CLOUDFLARE_CATEGORIES[code] ?? { category: "other" as const, critical: false };
    return {
      engine: "text" as const,
      category: mapped.category,
      severity: mapped.critical ? ("critical" as const) : ("warning" as const),
      score: mapped.critical ? 0.9 : 0.65,
      explanationCode: `cloudflare.${code}`,
      evidence: { code },
      provider: "cloudflare",
      providerVersion: CLOUDFLARE_MODEL,
    };
  });
}

/**
 * Fusionne les avis.
 *
 * Deux fournisseurs qui nomment la même catégorie constituent un signal
 * plus fort qu'un seul. On ajoute alors un constat `ensemble.consensus`
 * avec un score légèrement supérieur, sans jamais dépasser 1. Le constat
 * de consensus est explicable et les fournisseurs d'origine restent dans
 * la liste.
 */
export function fuseProviderFindings(findings: TrustFinding[]): TrustFinding[] {
  const categories = new Map<TrustCategory, Set<string>>();
  for (const finding of findings) {
    if (!finding.provider || finding.provider === "ensemble") continue;
    if (finding.category === "other") continue;
    const providers = categories.get(finding.category) ?? new Set<string>();
    providers.add(finding.provider);
    categories.set(finding.category, providers);
  }

  const consensus: TrustFinding[] = [];
  for (const [category, providers] of categories) {
    if (providers.size < 2) continue;
    const matching = findings.filter((finding) => finding.category === category);
    const maxScore = Math.max(...matching.map((finding) => finding.score ?? 0));
    const critical = matching.some((finding) => finding.severity === "critical");
    consensus.push({
      engine: "text",
      category,
      severity: critical ? "critical" : "warning",
      score: clamp(maxScore + 0.08),
      explanationCode: "ensemble.consensus",
      evidence: { providers: [...providers].sort() },
      provider: "ensemble",
      providerVersion: "1",
    });
  }

  return [...findings, ...consensus].sort((left, right) => (right.score ?? 0) - (left.score ?? 0));
}

async function request(
  url: string,
  init: RequestInit,
  timeout: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) throw new Error(`http ${response.status}`);
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function inspectOpenAI(text: string, timeout: number): Promise<TrustFinding[]> {
  const key = envFlag("OPENAI_API_KEY");
  if (!key) return [];
  const response = await request(
    "https://api.openai.com/v1/moderations",
    {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: OPENAI_MODEL, input: text }),
    },
    timeout,
  );
  return parseOpenAIResponse(await response.json());
}

async function inspectGroq(text: string, timeout: number): Promise<TrustFinding[]> {
  const key = envFlag("GROQ_API_KEY");
  if (!key) return [];
  const policy = [
    "Tu es un classificateur de sécurité pour une communauté étudiante francophone.",
    "Réponds uniquement en JSON avec les clés verdict, categories, confidence.",
    "verdict: safe, review ou block. categories: insult, hate, threat, sexual,",
    "minor_safety, violence, self_harm, spam, scam, doxxing, impersonation, malware, other.",
    "block pour haine, menace crédible, contenu sexuel impliquant un mineur, malware.",
    "review pour spam, arnaque, harcèlement, automutilation, contenu ambigu.",
    "safe pour le reste. Ne répète jamais le contenu analysé.",
  ].join(" ");
  const response = await request(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0,
        max_tokens: 180,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: policy },
          { role: "user", content: text.slice(0, MAX_TEXT_CHARS) },
        ],
      }),
    },
    timeout,
  );
  return parseGroqResponse(await response.json());
}

async function inspectCloudflare(text: string, timeout: number): Promise<TrustFinding[]> {
  const account = envFlag("CLOUDFLARE_ACCOUNT_ID");
  const token = envFlag("CLOUDFLARE_AI_API_TOKEN");
  if (!account || !token) return [];
  const response = await request(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${CLOUDFLARE_MODEL}`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: text.slice(0, MAX_TEXT_CHARS) }] }),
    },
    timeout,
  );
  return parseCloudflareResponse(await response.json());
}

export type ImageInspectionResult = {
  findings: TrustFinding[];
  run: ProviderRun | null;
};

/**
 * Analyse d'une image avec OpenAI, avant stockage.
 *
 * Le fichier part en data URL base64 : aucune URL publique n'est nécessaire,
 * donc une image privée ou pas encore déposée peut être vérifiée. Seul OpenAI
 * accepte les images dans le consensus ; Groq et Llama Guard restent du texte.
 *
 * En l'absence de clé, de fournisseur actif, de type accepté ou de taille
 * raisonnable, la fonction ne fait rien et rend un résultat vide. Une panne ou
 * un `429` ne bloque jamais l'envoi : le moteur local et l'empreinte restent.
 */
export async function inspectImageWithOpenAI(input: {
  bytes: Uint8Array;
  mime: string;
}): Promise<ImageInspectionResult> {
  const empty: ImageInspectionResult = { findings: [], run: null };
  if (!enabledProviders().includes("openai")) return empty;

  const mime = input.mime.toLowerCase().split(";")[0].trim();
  if (!IMAGE_MIMES.has(mime) || input.bytes.byteLength === 0) return empty;
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) return empty;

  const started = Date.now();
  try {
    const dataUrl = `data:${mime};base64,${Buffer.from(input.bytes).toString("base64")}`;
    const response = await request(
      "https://api.openai.com/v1/moderations",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${envFlag("OPENAI_API_KEY")}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: OPENAI_MODEL,
          input: [{ type: "image_url", image_url: { url: dataUrl } }],
        }),
      },
      imageTimeoutMs(),
    );
    const findings = parseOpenAIResponse(await response.json());
    return {
      findings,
      run: {
        provider: "openai",
        status: "ok",
        latencyMs: Date.now() - started,
        findings: findings.length,
      },
    };
  } catch (error) {
    // Même règle que pour le texte : le nom et le type d'erreur suffisent.
    console.warn(
      "[moderation] openai image indisponible",
      error instanceof Error ? error.name : "inconnu",
    );
    return {
      findings: [],
      run: {
        provider: "openai",
        status: "failed",
        latencyMs: Date.now() - started,
        findings: 0,
      },
    };
  }
}

async function safeProvider(
  provider: ModerationProvider,
  text: string,
  timeout: number,
): Promise<ProviderOutput> {
  const started = Date.now();
  try {
    const findings =
      provider === "openai"
        ? await inspectOpenAI(text, timeout)
        : provider === "groq"
          ? await inspectGroq(text, timeout)
          : await inspectCloudflare(text, timeout);
    return { provider, findings, status: "ok", latencyMs: Date.now() - started };
  } catch (error) {
    // Un fournisseur en panne ne doit jamais bloquer une publication. On
    // ne journalise que le nom et le type d'erreur, jamais le texte.
    console.warn(
      `[moderation] ${provider} indisponible`,
      error instanceof Error ? error.name : "inconnu",
    );
    return { provider, findings: [], status: "failed", latencyMs: Date.now() - started };
  }
}

/**
 * Analyse un texte avec tous les fournisseurs disponibles.
 *
 * Le cache est indexé par empreinte : deux publications identiques ne
 * consomment pas deux fois le quota. Un texte vide ne déclenche aucun appel.
 */
export async function inspectWithEnsemble(text: string): Promise<EnsembleResult> {
  const trimmed = text.trim();
  if (!trimmed) return { findings: [], runs: [] };
  const providers = enabledProviders();
  if (providers.length === 0) return { findings: [], runs: [] };

  const key = `${fingerprint(trimmed)}:${providers.join(",")}`;
  const cached = recall(key);
  if (cached) return cached;

  const limit = timeoutMs();
  const outputs = await Promise.all(
    providers.map((provider) => safeProvider(provider, trimmed.slice(0, MAX_TEXT_CHARS), limit)),
  );
  const findings = fuseProviderFindings(outputs.flatMap((output) => output.findings));
  const result: EnsembleResult = {
    findings,
    runs: outputs.map((output) => ({
      provider: output.provider,
      status: output.status === "ok" ? "ok" : "failed",
      latencyMs: output.latencyMs,
      findings: output.findings.length,
    })),
  };
  remember(key, result);
  return result;
}

/** Remet le cache à zéro — utile après un changement de politique. */
export function invalidateEnsembleCache(): void {
  cache.clear();
}
