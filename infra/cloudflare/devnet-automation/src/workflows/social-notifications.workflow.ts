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
import { callBackend, type AutomationEnv } from "../services/backend-client";
import { markCompleted } from "../monitoring/logger";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

export class SocialNotificationsWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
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

    const dispatch = await step.do("distribution", async () => {
      const response = await callBackend(
        this.env,
        "POST",
        "/api/internal/automation/notifications/dispatch",
        { eventId: payload.id, type: payload.type, data: payload.data },
      );
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    // Une notification désactivée par la personne est un succès, pas un échec.
    return { outcome: "completed", dispatch };
  }
}