/**
 * Tests de la signature HMAC — le même protocole des deux côtés du canal.
 */
import { describe, expect, it } from "vitest";
import { sign, verify, SIGNATURE_HEADER, TIMESTAMP_HEADER } from "../src/security/signature";

const SECRET = "secret-de-test";

function headersFor(rawBody: string, timestamp: string, signature: string): Headers {
  return new Headers({
    [TIMESTAMP_HEADER]: timestamp,
    [SIGNATURE_HEADER]: signature,
  });
}

describe("signature HMAC", () => {
  it("accepte une requête signée correctement", async () => {
    const rawBody = JSON.stringify({ hello: "world" });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(SECRET, timestamp, rawBody);
    const result = await verify(SECRET, headersFor(rawBody, timestamp, signature), rawBody);
    expect(result.ok).toBe(true);
  });

  it("refuse un corps modifié", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(SECRET, timestamp, "corps A");
    const result = await verify(SECRET, headersFor("corps A", timestamp, signature), "corps B");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalide");
  });

  it("refuse un horodatage hors fenêtre", async () => {
    const rawBody = "{}";
    const stale = String(Math.floor(Date.now() / 1000) - 3600);
    const signature = await sign(SECRET, stale, rawBody);
    const result = await verify(SECRET, headersFor(rawBody, stale, signature), rawBody);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("expire");
  });

  it("refuse une signature absente ou non hexadécimale", async () => {
    const rawBody = "{}";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const sansSignature = await verify(SECRET, new Headers({ [TIMESTAMP_HEADER]: timestamp }), rawBody);
    expect(sansSignature.ok).toBe(false);
    const fausse = await verify(
      SECRET,
      headersFor(rawBody, timestamp, "zz".repeat(32)),
      rawBody,
    );
    expect(fausse.ok).toBe(false);
  });
});
