/**
 * Workflow 1 — cycle de vie du contenu.
 *
 * Publication valide, suspecte, supprimée avant traitement : le workflow
 * interroge le backend, enregistre le résultat de modération déterministe,
 * puis distribue. Aucune décision créative : les règles sont explicites et
 * l'humain garde la main (règle de qualité n°1 et n°7).
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { AutomationEvent } from "../schemas/events";

type Env = {
  AUTOMATION_DB: D1Database;
  BACKEND: Fetcher;
};

export class ContentWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
  async run(event: WorkflowEvent<AutomationEvent>, step: WorkflowStep) {
    const payload = event.payload;

    // Étape bornée : l'état du contenu au moment du traitement. Une
    // publication supprimée entre-temps disparaît du traitement, sans erreur.
    const content = await step.do("lecture du contenu", async () => {
      const response = await this.env.BACKEND.fetch(
        new Request(`https://backend/internal/automation/content/${encodeURIComponent(payload.id)}`),
      );
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`backend ${response.status}`);
      return (await response.json()) as Record<string, string | number | boolean | null>;
    });

    if (!content) {
      await step.do("consignation : supprimé avant traitement", async () => ({
        outcome: "ignore",
        reason: "contenu absent",
      }));
      return { outcome: "ignore" };
    }

    // Modération déterministe : signaux explicites, jamais d'IA.
    const verdict = await step.do("règles de modération", async () => {
      const response = await this.env.BACKEND.fetch(
        new Request("https://backend/internal/automation/moderation/result", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventId: payload.id, content }),
        }),
      );
      if (!response.ok) throw new Error(`backend ${response.status}`);
      return (await response.json()) as Record<string, string | number | boolean | null>;
    });

    await step.do("consignation du verdict", async () => ({
      verdict,
      processedAt: new Date().toISOString(),
    }));

    return { outcome: "completed", verdict };
  }
}
