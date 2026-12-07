/**
 * Workflow 6 — maintenance et nettoyage.
 *
 * Statuts expirés, sondages à échéance, médias orphelins, données
 * temporaires, tâches bloquées. Déclenché à 03:15 UTC. Aucune opération
 * destructive sur la base métier depuis ici : le backend exécute, le
 * workflow ordonne et consigne.
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { callBackend, type AutomationEnv } from "../services/backend-client";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

export class MaintenanceWorkflow extends WorkflowEntrypoint<Env, unknown> {
  async run(_event: WorkflowEvent<unknown>, step: WorkflowStep) {
    const expireStatuses = await step.do("statuts expirés", async () => {
      const response = await callBackend(
        this.env,
        "POST",
        "/api/internal/automation/maintenance/expire-statuses",
      );
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    const closePolls = await step.do("sondages à échéance", async () => {
      const response = await callBackend(
        this.env,
        "POST",
        "/api/internal/automation/maintenance/close-polls",
      );
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    const cleanupMedia = await step.do("médias orphelins", async () => {
      const response = await callBackend(
        this.env,
        "POST",
        "/api/internal/automation/maintenance/cleanup-media",
      );
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    // Tâches bloquées : un événement « processing » depuis trop longtemps
    // redevient « retrying » ; une reprise en cascade le traite ou le
    // quarantaine. C'est la seule chose que la maintenance touche dans la
    // base technique.
    const unblocked = await step.do("déblocage des traitements", async () => {
      const db = this.env.AUTOMATION_DB;
      const stale = Date.now() - 30 * 60 * 1000;
      await db
        .prepare("update events set status = 'retrying', updated_at = ?2 where status = 'processing' and updated_at < ?1")
        .bind(stale, Date.now())
        .run();
      const result = await db
        .prepare("select count(*) as n from events where status = 'retrying'")
        .first<{ n: number }>();
      return { requeued: result?.n ?? 0 };
    });

    return { expireStatuses, closePolls, cleanupMedia, unblocked };
  }
}