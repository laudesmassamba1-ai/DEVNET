/**
 * Workflow 3 — notifications de messages, différées.
 *
 * Le rappel n'a lieu que si le destinataire n'a pas lu le message après le
 * délai. Le workflow consulte l'état de lecture AVANT d'agir : un message lu
 * depuis longtemps ne mérite aucun rappel (scénario de test n°10).
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { AutomationEvent } from "../schemas/events";
import { callBackend, type AutomationEnv } from "../services/backend-client";
import { markCompleted } from "../monitoring/logger";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

const REMINDER_DELAY_SECONDS = 300;

export class MessageNotificationsWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  /** Clôture unique : le runtime ne notifie pas la fin d'une instance. */
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const result = await this.execute(event, step);
    await step.do("clôture", async () => {
      await markCompleted(this.env.AUTOMATION_DB, event.payload.id);
      return { closed: true };
    });
    return result;
  }

  private async execute(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const payload = event.payload;
    const messageId = payload.subject.message ?? String(payload.data.messageId ?? "");

    // Le délai différé : le rappel n'existe que pour les messages restés
    // sans lecture — pas une alarme immédiate.
    await step.sleep("délai de rappel", REMINDER_DELAY_SECONDS);

    const status = await step.do("état de lecture", async () => {
      const response = await callBackend(
        this.env,
        "GET",
        `/api/internal/automation/messages/${encodeURIComponent(messageId)}/status`,
      );
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    if (status.read === true || status.recipientOnline === true) {
      return { outcome: "ignore", reason: "déjà lu ou présent" };
    }

    await step.do("rappel", async () => {
      const response = await callBackend(
        this.env,
        "POST",
        "/api/internal/automation/notifications/dispatch",
        { eventId: payload.id, type: payload.type, data: payload.data },
      );
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
    });

    return { outcome: "completed" };
  }
}