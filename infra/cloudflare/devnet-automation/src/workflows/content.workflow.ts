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
import { callBackend, type AutomationEnv } from "../services/backend-client";
import { markCompleted } from "../monitoring/logger";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

export class ContentWorkflow extends WorkflowEntrypoint<Env, AutomationEvent> {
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
    // L'identifiant de l'événement n'est pas celui du contenu : le sujet
    // porte la cible (post, commentaire, story…). Les données servent de
    // repli pour les producteurs plus récents.
    const contentId =
      payload.subject.post ??
      payload.subject.comment ??
      payload.subject.story ??
      payload.subject.media ??
      payload.subject.poll ??
      String(payload.data.postId ?? payload.data.commentId ?? payload.data.storyId ?? "");

    // Étape bornée : l'état du contenu au moment du traitement. Une
    // publication supprimée entre-temps disparaît du traitement, sans erreur.
    const content = await step.do("lecture du contenu", async () => {
      const response = await callBackend(
        this.env,
        "GET",
        `/api/internal/automation/content/${encodeURIComponent(contentId)}`,
      );
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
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
      const response = await callBackend(this.env, "POST", "/api/internal/automation/moderation/result", {
        eventId: payload.id,
        type: payload.type,
        data: payload.data,
        content,
      });
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    await step.do("consignation du verdict", async () => ({
      verdict,
      processedAt: new Date().toISOString(),
    }));

    // Le commentaire est un fait de contenu (modération) **et** un fait
    // social (notification). Il est routé vers cette famille pour la
    // modération ; la bannière part donc d'ici, après le verdict. La ligne
    // de notification existe déjà, écrite par le déclencheur : ce step ne
    // fait que pousser, et reste rejouable sans doubler la bannière.
    if (payload.type === "comment.created") {
      await step.do("notification du commentaire", async () => {
        const response = await callBackend(
          this.env,
          "POST",
          "/api/internal/automation/notifications/dispatch",
          { eventId: payload.id, type: payload.type, data: payload.data },
        );
        if (!response.ok) {
          throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
        }
        return response.body as Record<string, string | number | boolean | null>;
      });
    }

    return { outcome: "completed", verdict };
  }
}