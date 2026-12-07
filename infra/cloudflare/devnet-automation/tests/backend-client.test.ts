/**
 * Le canal Worker → backend : signatures correctes, reprises bornées,
 * erreurs définitives non rejouées.
 */
import { describe, expect, it, vi } from "vitest";
import { BackendClient } from "../src/services/backend-client";
import { sign, SIGNATURE_HEADER, TIMESTAMP_HEADER } from "../src/security/signature";

const options = {
  baseUrl: "https://backend.example",
  hmacSecret: "secret-de-test",
  internalToken: "jeton-de-test",
  maxAttempts: 2,
};

function response(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("BackendClient", () => {
  it("signe le corps et présente le jeton interne", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const timestamp = headers.get(TIMESTAMP_HEADER) ?? "";
      const signature = headers.get(SIGNATURE_HEADER) ?? "";
      expect(headers.get("authorization")).toBe("Bearer jeton-de-test");
      expect(signature).toBe(await sign("secret-de-test", timestamp, '{"ok":true}'));
      return response(200, { accepted: true });
    });

    const client = new BackendClient({ ...options, fetchImpl: fetchImpl as typeof fetch });
    const result = await client.post("/api/internal/automation/health", { ok: true });

    expect(result).toMatchObject({ status: 200, ok: true, body: { accepted: true } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("retente une 500 puis réussit", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(response(500, { error: "temporaire" }))
      .mockResolvedValueOnce(response(200, { status: "ok" }));

    const client = new BackendClient({ ...options, fetchImpl: fetchImpl as typeof fetch });
    const result = await client.get("/api/internal/automation/health");

    expect(result.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("retente une 429 puis abandonne proprement", async () => {
    const fetchImpl = vi.fn(async () => response(429, { error: "trop de requêtes" }));
    const client = new BackendClient({ ...options, fetchImpl: fetchImpl as typeof fetch });

    const result = await client.post("/api/internal/automation/outbox/claim", {});

    expect(result.ok).toBe(false);
    expect(result.status).toBe(0);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("ne retente jamais une 4xx définitive", async () => {
    const fetchImpl = vi.fn(async () => response(403, { error: "refusé" }));
    const client = new BackendClient({ ...options, fetchImpl: fetchImpl as typeof fetch });

    const result = await client.get("/api/internal/automation/health");

    expect(result.status).toBe(403);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("traite une panne réseau comme un échec reprenable", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("réseau coupé");
    });
    const client = new BackendClient({ ...options, fetchImpl: fetchImpl as typeof fetch });

    const result = await client.get("/api/internal/automation/health");

    expect(result.ok).toBe(false);
    expect(result.body).toEqual({ error: "réseau coupé" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
