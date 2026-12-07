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
import { callBackend, type AutomationEnv } from "../services/backend-client";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

export class ModerationWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const payload = event.payload;

    const result = await step.do("traitement du signalement", async () => {
      const response = await callBackend(this.env, "POST", "/api/internal/automation/moderation/result", {
        eventId: payload.id,
        type: payload.type,
        data: payload.data,
      });
      if (!response.ok) throw new Error(`backend ${response.status}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    if (result.escalate === true) {
      await step.do("escalade humaine", async () => {
        const response = await callBackend(this.env, "POST", "/api/internal/automation/reports/escalate", {
          eventId: payload.id,
          reason: String(result.reason ?? "signal"),
        });
        if (!response.ok) throw new Error(`backend ${response.status}`);
      });
    }

    return { outcome: "completed", escalate: result.escalate === true };
  }
}