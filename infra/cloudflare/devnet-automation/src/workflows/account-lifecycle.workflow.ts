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

type Env = {
  AUTOMATION_DB: D1Database;
  BACKEND: Fetcher;
};

export class AccountLifecycleWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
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
        const response = await this.env.BACKEND.fetch(
          new Request("https://backend/internal/automation/accounts/deletion-step", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ userId: payload.actor, step: label }),
          }),
        );
        if (!response.ok) throw new Error(`backend ${response.status}`);
      });
    }

    return { outcome: "completed", steps: steps.length };
  }
}
