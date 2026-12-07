/**
 * Workflow 4 — modération et signalements.
 *
 * Règles explicites uniquement : doublons de signalement, seuils de
 * signaux, escalade humaine. La classification est déterministe ; la
 * décision finale appartient toujours à l'équipe de modération via
 * l'interface existante. Règle de sécurité : un signalement ne doit jamais
 * révéler son contenu dans un journal.
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { AutomationEvent } from "../schemas/events";

type Env = {
  AUTOMATION_DB: D1Database;
  BACKEND: Fetcher;
};

export class ModerationWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const payload = event.payload;

    const result = await step.do("traitement du signalement", async () => {
      const response = await this.env.BACKEND.fetch(
        new Request("https://backend/internal/automation/moderation/result", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventId: payload.id, type: payload.type, data: payload.data }),
        }),
      );
      if (!response.ok) throw new Error(`backend ${response.status}`);
      return response.json() as Promise<{ escalate: boolean; reason: string }>;
    });

    if (result.escalate) {
      await step.do("escalade humaine", async () => {
        const response = await this.env.BACKEND.fetch(
          new Request("https://backend/internal/automation/reports/escalate", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ eventId: payload.id, reason: result.reason }),
          }),
        );
        if (!response.ok) throw new Error(`backend ${response.status}`);
      });
    }

    return { outcome: "completed", escalate: result.escalate };
  }
}
