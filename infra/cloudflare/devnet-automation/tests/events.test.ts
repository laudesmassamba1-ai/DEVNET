/**
 * Tests de validation des événements et du routage.
 */
import { describe, expect, it } from "vitest";
import {
  parseEvent,
  workflowFamilyFor,
  EVENT_VERSIONS,
  type AutomationEvent,
} from "../src/schemas/events";

function validEvent(overrides: Partial<AutomationEvent> = {}): Record<string, unknown> {
  return {
    id: "8f1d9c2e-1111-4222-8333-abcdefabcdef",
    type: "post.created",
    version: 1,
    occurredAt: new Date().toISOString(),
    actor: "42",
    subject: { post: "123" },
    data: {},
    correlationId: "8f1d9c2e-2222-4222-8333-abcdefabcdef",
    ...overrides,
  };
}

describe("parseEvent", () => {
  it("accepte un événement valide", () => {
    const result = parseEvent(validEvent());
    expect(result.ok).toBe(true);
  });

  it("refuse un identifiant qui n'est pas un UUID", () => {
    const result = parseEvent(validEvent({ id: "pas-un-uuid" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("identifiant invalide");
  });

  it("refuse un type inconnu", () => {
    const result = parseEvent(validEvent({ type: "devnet.un.type.inconnu" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("type inconnu");
  });

  it("refuse une version non publiée", () => {
    const result = parseEvent(validEvent({ type: "post.created", version: 2 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("version inconnue");
  });

  it("accepte les événements du cycle de vie commentaire, média et sondage", () => {
    for (const type of ["comment.created", "media.uploaded", "media.ready", "poll.created", "poll.closed"]) {
      const result = parseEvent(validEvent({ type }));
      expect(result.ok).toBe(true);
    }
  });

  it("refuse un sujet dont les valeurs ne sont pas des chaînes", () => {
    const result = parseEvent(validEvent({ subject: { post: 123 as unknown as string } }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("sujet.post invalide");
  });
});

describe("routage", () => {
  const base: AutomationEvent = {
    id: "8f1d9c2e-1111-4222-8333-abcdefabcdef",
    type: "post.created",
    version: 1,
    occurredAt: new Date().toISOString(),
    actor: "42",
    subject: { post: "123" },
    data: {},
    correlationId: null,
  };

  it("route chaque famille vers le bon workflow", () => {
    expect(workflowFamilyFor({ ...base, type: "post.created" })).toBe("content");
    expect(workflowFamilyFor({ ...base, type: "follow.created" })).toBe("social");
    expect(workflowFamilyFor({ ...base, type: "message.offline_notification_requested" })).toBe("message");
    expect(workflowFamilyFor({ ...base, type: "report.created" })).toBe("moderation");
    expect(workflowFamilyFor({ ...base, type: "user.registered" })).toBe("account");
    expect(workflowFamilyFor({ ...base, type: "digest.requested" })).toBe("maintenance");
  });

  it("chaque type publié est routé", () => {
    for (const type of Object.keys(EVENT_VERSIONS)) {
      expect(workflowFamilyFor({ ...base, type, version: 1 })).not.toBeNull();
    }
  });
});
