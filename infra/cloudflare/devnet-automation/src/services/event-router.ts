/**
 * Routage : une famille d'événements vers un workflow.
 *
 * Le routage est une table, pas une chaîne de conditions : ajouter un
 * événement se fait au même endroit que sa version (schemas/events.ts).
 */
import type { AutomationEvent } from "../schemas/events";
import { workflowFamilyFor, type WorkflowFamily } from "../schemas/events";

export interface WorkflowDispatchers {
  content: WorkflowBinding<AutomationEvent>;
  social: WorkflowBinding<AutomationEvent>;
  message: WorkflowBinding<AutomationEvent>;
  moderation: WorkflowBinding<AutomationEvent>;
  account: WorkflowBinding<AutomationEvent>;
  maintenance: WorkflowBinding<unknown>;
  digest: WorkflowBinding<{ period: "daily" | "weekly" }>;
}

export type WorkflowBinding<T> = {
  // Le runtime attend le champ `params` — `payload` est lu de l'autre côté
  // dans `WorkflowEvent`, ne pas confondre les deux.
  create(options: { params: T }): Promise<{ id: string }>;
};

export interface RouteResult {
  family: WorkflowFamily | null;
  workflowId: string | null;
}

export async function routeEvent(
  event: AutomationEvent,
  workflows: WorkflowDispatchers,
): Promise<RouteResult> {
  const family = workflowFamilyFor(event);
  if (!family) return { family: null, workflowId: null };

  if (family === "maintenance") {
    const instance = await workflows.maintenance.create({ params: {} });
    return { family, workflowId: instance.id };
  }

  const dispatcher = workflows[family] as WorkflowBinding<AutomationEvent>;
  const instance = await dispatcher.create({ params: event });
  return { family, workflowId: instance.id };
}
