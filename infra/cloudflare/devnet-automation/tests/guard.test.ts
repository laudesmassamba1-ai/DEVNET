/**
 * La garde des routes internes du backend : jeton + signature + fenêtre.
 */
import { describe, expect, it } from "vitest";
import { sign, verifyInternalRequest } from "../../../../lib/automation/guard";

const secrets = { hmacSecret: "secret-hmac", internalToken: "jeton-interne" };
const body = '{"eventId":"abc"}';

function request(headers: Record<string, string>): Request {
  return new Request("https://backend.test/api/internal/automation/health", {
    method: "POST",
    headers,
  });
}

describe("verifyInternalRequest", () => {
  it("accepte un jeton et une signature valides", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = verifyInternalRequest(
      request({
        authorization: "Bearer jeton-interne",
        "x-devnet-timestamp": timestamp,
        "x-devnet-signature": sign("secret-hmac", timestamp, body),
      }),
      body,
      secrets,
    );
    expect(result).toEqual({ ok: true });
  });

  it("refuse un jeton absent", () => {
    const result = verifyInternalRequest(request({}), body, secrets);
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it("refuse une signature absente", () => {
    const result = verifyInternalRequest(
      request({ authorization: "Bearer jeton-interne" }),
      body,
      secrets,
    );
    expect(result).toMatchObject({ ok: false, error: "signature absente" });
  });

  it("refuse une signature hors fenêtre", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000) - 600);
    const result = verifyInternalRequest(
      request({
        authorization: "Bearer jeton-interne",
        "x-devnet-timestamp": timestamp,
        "x-devnet-signature": sign("secret-hmac", timestamp, body),
      }),
      body,
      secrets,
    );
    expect(result).toMatchObject({ ok: false, error: "signature expirée" });
  });

  it("refuse un corps modifié", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = verifyInternalRequest(
      request({
        authorization: "Bearer jeton-interne",
        "x-devnet-timestamp": timestamp,
        "x-devnet-signature": sign("secret-hmac", timestamp, body),
      }),
      `${body} `,
      secrets,
    );
    expect(result).toMatchObject({ ok: false, error: "signature invalide" });
  });
});
