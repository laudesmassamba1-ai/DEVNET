/**
 * Workflow 3 — notifications de messages, différées.
 *
 * Le rappel n'a lieu que si le destinataire n'a pas lu le message après le
 * délai. Le workflow consulte l'état de lecture AVANT d'agir : un message lu
 * depuis longtemps ne mérite aucun rappel (scénario de test n°10).
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { AutomationEvent } from "../schemas/events";

type Env = {
  AUTOMATION_DB: D1Database;
  BACKEND: Fetcher;
};

const REMINDER_DELAY_SECONDS = 300;

export class MessageNotificationsWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const payload = event.payload;
    const messageId = payload.subject.message ?? String(payload.data.messageId ?? "");

    // Le délai différé : le rappel n'existe que pour les messages restés
    // sans lecture — pas une alarme immédiate.
    await step.sleep("délai de rappel", REMINDER_DELAY_SECONDS);

    const status = await step.do("état de lecture", async () => {
      const response = await this.env.BACKEND.fetch(
        new Request(`https://backend/internal/automation/messages/${encodeURIComponent(messageId)}/status`),
      );
      if (!response.ok) throw new Error(`backend ${response.status}`);
      return response.json() as Promise<{ read: boolean; recipientOnline: boolean }>;
    });

    if (status.read || status.recipientOnline) {
      return { outcome: "ignore", reason: "déjà lu ou présent" };
    }

    await step.do("rappel", async () => {
      const response = await this.env.BACKEND.fetch(
        new Request("https://backend/internal/automation/notifications/dispatch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            eventId: payload.id,
            type: "message.offline_notification_requested",
            data: payload.data,
          }),
        }),
      );
      if (!response.ok) throw new Error(`backend ${response.status}`);
    });

    return { outcome: "completed" };
  }
}
