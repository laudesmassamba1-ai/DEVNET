/**
 * Appels Worker → backend DEVNET.
 *
 * Jamais de requête SQL directe sur la base de production : tout passe par
 * les routes internes de l'application, signées HMAC et portées par un jeton
 * distinct. Les réponses 429 et les indisponibilités se retentent en
 * exponentiel borné ; une 4xx définitive ne se retente pas.
 */
import { sign, SIGNATURE_HEADER, TIMESTAMP_HEADER } from "../security/signature";

export interface BackendClientOptions {
  baseUrl: string;
  hmacSecret: string;
  internalToken: string;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
}

/**
 * Ce dont le canal a besoin. Les secrets sont des secrets Worker : jamais
 * dans le dépôt, toujours via `wrangler secret put`.
 */
export interface AutomationEnv {
  DEVNET_API_BASE_URL: string;
  DEVNET_EVENT_HMAC_SECRET: string;
  DEVNET_INTERNAL_API_TOKEN: string;
}

/** Un appel signé, pratique pour les étapes de workflow. */
export function callBackend(
  env: AutomationEnv,
  method: "GET" | "POST",
  path: string,
  payload?: unknown,
): Promise<BackendResponse> {
  const client = new BackendClient({
    baseUrl: env.DEVNET_API_BASE_URL,
    hmacSecret: env.DEVNET_EVENT_HMAC_SECRET,
    internalToken: env.DEVNET_INTERNAL_API_TOKEN,
  });
  return client.request(method, path, payload);
}

export interface BackendResponse {
  status: number;
  ok: boolean;
  body: unknown;
}

export class BackendClient {
  private readonly baseUrl: string;
  private readonly hmacSecret: string;
  private readonly internalToken: string;
  private readonly fetchImpl: typeof fetch;
  private readonly maxAttempts: number;

  constructor(options: BackendClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.hmacSecret = options.hmacSecret;
    this.internalToken = options.internalToken;
    // Attention : ne jamais détacher `fetch` de son récepteur global. Sous
    // Workers, `const f = fetch; f(url)` lève « Illegal invocation ». Un
    // lambda rappelle le global avec le bon `this`.
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.maxAttempts = options.maxAttempts ?? 4;
  }

  async request(
    method: "GET" | "POST",
    path: string,
    payload?: unknown,
  ): Promise<BackendResponse> {
    const rawBody = payload === undefined ? "" : JSON.stringify(payload);
    let lastError = "échec inconnu";

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = await sign(this.hmacSecret, timestamp, rawBody);

      try {
        const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.internalToken}`,
            [TIMESTAMP_HEADER]: timestamp,
            [SIGNATURE_HEADER]: signature,
          },
          body: method === "POST" && rawBody ? rawBody : undefined,
        });

        const text = await response.text();
        let body: unknown = null;
        if (text) {
          try {
            body = JSON.parse(text);
          } catch {
            body = text;
          }
        }

        // 429 et 5xx se retentent ; le reste est définitif.
        if (response.status !== 429 && response.status < 500) {
          return { status: response.status, ok: response.ok, body };
        }
        lastError = `HTTP ${response.status}`;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }

      // Exponentiel borné : 250 ms, 500 ms, 1 s, 2 s… jamais plus de 4 s.
      const delay = Math.min(250 * 2 ** (attempt - 1), 4_000);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    return { status: 0, ok: false, body: { error: lastError } };
  }

  get(path: string): Promise<BackendResponse> {
    return this.request("GET", path);
  }

  post(path: string, payload: unknown): Promise<BackendResponse> {
    return this.request("POST", path, payload);
  }
}
