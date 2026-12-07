/**
 * Workflow 7 — digests et rapports.
 *
 * Quotidien (joint à la maintenance de 03:15) et hebdomadaire (lundi
 * 08:00). Les chiffres viennent du backend et de la base technique — jamais
 * de valeur statique. Règle de qualité : un digest en retard n'empêche rien
 * d'autre de fonctionner.
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { callBackend, type AutomationEnv } from "../services/backend-client";

type Env = AutomationEnv & { AUTOMATION_DB: D1Database };

export class DigestWorkflow extends WorkflowEntrypoint<Env, { period: "daily" | "weekly" }> {
  async run(event: WorkflowEvent<{ period: "daily" | "weekly" }>, step: WorkflowStep) {
    const period = event.payload.period === "weekly" ? "weekly" : "daily";

    const report = await step.do(`rapport ${period}`, async () => {
      const response = await callBackend(this.env, "GET", `/api/internal/automation/digests/${period}`);
      if (!response.ok) throw new Error(`backend ${response.status} ${JSON.stringify(response.body)}`);
      return response.body as Record<string, string | number | boolean | null>;
    });

    await step.do("consignation", async () => ({
      period,
      generatedAt: new Date().toISOString(),
    }));

    return { outcome: "completed", period, report };
  }
}