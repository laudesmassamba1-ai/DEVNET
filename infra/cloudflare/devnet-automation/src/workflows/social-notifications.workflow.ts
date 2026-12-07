/**
 * Workflow 2 — notifications sociales.
 *
 * Abonnement, mention, réaction groupée : une notification par fait, jamais
 * par événement technique. La règle de qualité n°2 s'applique intégralement :
 * une panne ici ne retarde ni un post ni un message. Tout est confié au
 * backend qui connaît les préférences de la personne.
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { AutomationEvent } from "../schemas/events";

type Env = {
  AUTOMATION_DB: D1Database;
  BACKEND: Fetcher;
};

export class SocialNotificationsWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const payload = event.payload;

    const dispatch = await step.do("distribution", async () => {
      const response = await this.env.BACKEND.fetch(
        new Request("https://backend/internal/automation/notifications/dispatch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventId: payload.id, type: payload.type, data: payload.data }),
        }),
      );
      if (!response.ok) throw new Error(`backend ${response.status}`);
      return (await response.json()) as Record<string, string | number | boolean | null>;
    });

    // Une notification désactivée par la personne est un succès, pas un échec.
    return { outcome: "completed", dispatch };
  }
}
