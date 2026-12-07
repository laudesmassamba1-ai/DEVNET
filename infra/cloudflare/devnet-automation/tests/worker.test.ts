/**
 * Tests d'intégration du Worker dans le vrai runtime (Miniflare) :
 * disponibilité, refus d'accès, signature, validation et idempotence.
 *
 * Les Workflows sont remplacés par un binding factice : ce qui se teste ici
 * est le contrat HTTP et la consignation D1, pas le moteur Cloudflare.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { env as testEnv } from "cloudflare:test";
import worker from "../src/index";
import { sign, SIGNATURE_HEADER, TIMESTAMP_HEADER } from "../src/security/signature";

type Harness = {
  fetch: (request: Request) => Promise<Response>;
  created: { binding: string; params: unknown }[];
  db: D1Database;
  secret: string;
};

function harness(): Harness {
  const created: { binding: string; params: unknown }[] = [];
  const binding = (name: string) => ({
    create: async (options: { params: unknown }) => {
      created.push({ binding: name, params: options.params });
      return { id: `wf-${created.length}` };
    },
  });

  const base = testEnv as unknown as Record<string, unknown>;
  const env = {
    ...base,
    CONTENT_WORKFLOW: binding("content"),
    SOCIAL_WORKFLOW: binding("social"),
    MESSAGE_WORKFLOW: binding("message"),
    MODERATION_WORKFLOW: binding("moderation"),
    ACCOUNT_WORKFLOW: binding("account"),
    MAINTENANCE_WORKFLOW: binding("maintenance"),
    DIGEST_WORKFLOW: binding("digest"),
  };

  const runtime = worker as unknown as {
    fetch: (request: Request, environment: unknown) => Promise<Response>;
  };

  return {
    fetch: (request) => runtime.fetch(request, env),
    created,
    db: base.AUTOMATION_DB as D1Database,
    secret: String(base.DEVNET_EVENT_HMAC_SECRET ?? ""),
  };
}

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    type: "post.created",
    version: 1,
    occurredAt: new Date().toISOString(),
    actor: "8f1d9c2e-4444-4222-8333-abcdefabcdef",
    subject: { post: "8f1d9c2e-1111-4222-8333-abcdefabcdef" },
    data: { postId: "8f1d9c2e-1111-4222-8333-abcdefabcdef" },
    correlationId: null,
    ...overrides,
  };
}

async function signedRequest(secret: string, payload: unknown, tamper = false): Promise<Request> {
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await sign(secret, timestamp, body);
  return new Request("https://automation.test/v1/events", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [TIMESTAMP_HEADER]: timestamp,
      [SIGNATURE_HEADER]: tamper ? `${signature.slice(0, -1)}0` : signature,
    },
    body,
  });
}

describe("Worker — surface HTTP", () => {
  beforeEach(async () => {
    const test = harness();
    await test.db.prepare("delete from idempotency").run();
    await test.db.prepare("delete from attempts").run();
    await test.db.prepare("delete from events").run();
  });

  it("répond à /healthz sans révéler de secret", async () => {
    const test = harness();
    const response = await test.fetch(new Request("https://automation.test/healthz"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("répond à /readyz quand D1 répond", async () => {
    const test = harness();
    const response = await test.fetch(new Request("https://automation.test/readyz"));
    expect(response.status).toBe(200);
  });

  it("refuse l'administration sans jeton", async () => {
    const test = harness();
    const response = await test.fetch(new Request("https://automation.test/internal/status"));
    expect(response.status).toBe(403);
  });

  it("refuse un webhook sans signature", async () => {
    const test = harness();
    const response = await test.fetch(
      new Request("https://automation.test/v1/events", {
        method: "POST",
        body: JSON.stringify(event()),
      }),
    );
    expect(response.status).toBe(401);
    expect(test.created).toHaveLength(0);
  });

  it("refuse une signature altérée", async () => {
    const test = harness();
    const response = await test.fetch(await signedRequest(test.secret, event(), true));
    expect(response.status).toBe(401);
    expect(test.created).toHaveLength(0);
  });

  it("refuse un type inconnu avant tout traitement", async () => {
    const test = harness();
    const response = await test.fetch(
      await signedRequest(test.secret, event({ type: "devnet.inconnu" })),
    );
    expect(response.status).toBe(422);
    expect(test.created).toHaveLength(0);
  });

  it("refuse un corps au-delà de 64 Ko", async () => {
    const test = harness();
    const payload = event({ data: { postId: "x".repeat(70_000) } });
    const response = await test.fetch(await signedRequest(test.secret, payload));
    expect(response.status).toBe(413);
  });

  it("accepte un événement valide une seule fois", async () => {
    const test = harness();
    const payload = event();

    const first = await test.fetch(await signedRequest(test.secret, payload));
    expect(first.status).toBe(202);
    expect(test.created).toHaveLength(1);
    expect(test.created[0]).toMatchObject({ binding: "content" });

    const replay = await test.fetch(await signedRequest(test.secret, payload));
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ status: "duplicate" });
    expect(test.created).toHaveLength(1);
  });

  it("route chaque famille d'événement vers le bon workflow", async () => {
    const test = harness();
    const cases: [string, string][] = [
      ["follow.created", "social"],
      ["report.created", "moderation"],
      ["user.registered", "account"],
      ["maintenance.requested", "maintenance"],
    ];

    for (const [type, binding] of cases) {
      const response = await test.fetch(await signedRequest(test.secret, event({ type })));
      expect(response.status).toBe(202);
      expect(test.created.at(-1)?.binding).toBe(binding);
    }
  });
});
