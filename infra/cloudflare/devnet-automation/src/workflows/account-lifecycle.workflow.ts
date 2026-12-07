/**
 * Workflow 5 — cycle de vie du compte.
 *
 * Inscription, complétion de profil, suppression. La suppression est
 * **échelonnée** : chaque étape passe par le backend, qui reste seul maître
 * des données. Une étape échouée se reprend ; elle ne supprime jamais deux
 * fois la même chose (idempotence).
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { AutomationEvent } from "../schemas/events";
import { callBackend, type AutomationEnv } from "../services/backend-client";
import { markCompleted } from "../monitoring/logger";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

export class AccountLifecycleWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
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

    if (payload.type !== "user.deletion_requested") {
      // Inscription, complétion, mise à jour : consignation et accueil.
      await step.do("consignation", async () => ({
        type: payload.type,
        user: payload.actor,
        at: new Date().toISOString(),
      }));
      return { outcome: "completed" };
    }

    // Suppression : étapes nommées, dans l'ordre, chacune reprise sur échec.
    const steps = ["retrait des notifications", "anonymisation", "purge finale"];
    for (const label of steps) {
      await step.do(label, async () => {
        const response = await callBackend(this.env, "POST", "/api/internal/automation/accounts/deletion-step", {
          userId: payload.actor,
          step: label,
        });
        if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      });
    }

    return { outcome: "completed", steps: steps.length };
  }
}