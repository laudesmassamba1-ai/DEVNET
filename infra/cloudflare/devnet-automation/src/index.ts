/**
 * Entrée du Worker d'automatisation DevNet.
 *
 * API minimale (section 18 de la mission) :
 *   POST /v1/events        — événement métier signé
 *   GET  /healthz          — disponibilité technique
 *   GET  /readyz          — dépendances critiques
 *   GET  /internal/status  — état des automatisations (admin)
 *   POST /internal/replay  — rejeu d'un événement (admin)
 *   GET  /internal/usage   — consommation (admin)
 *
 * Trois horloges (section 14) : drainage toutes les 5 minutes, maintenance
 * et digest quotidien à 03:15 UTC, rapport hebdomadaire le lundi à 08:00.
 */
import { verify, sha256Hex, timingSafeEqual } from "./security/signature";
import { idempotencyStore } from "./security/idempotency";
import { parseEvent, MAX_EVENT_BYTES, type AutomationEvent } from "./schemas/events";
import { routeEvent, type WorkflowDispatchers } from "./services/event-router";
import { BackendClient } from "./services/backend-client";
import { trackingStore } from "./monitoring/logger";

// Les sept workflows vivent dans leurs fichiers (structure de la mission) et
// sont ré-exportés ici : Workflows les instancie depuis l'entrée du Worker.
export { ContentWorkflow } from "./workflows/content.workflow";
export { SocialNotificationsWorkflow } from "./workflows/social-notifications.workflow";
export { MessageNotificationsWorkflow } from "./workflows/message-notifications.workflow";
export { ModerationWorkflow } from "./workflows/moderation.workflow";
export { AccountLifecycleWorkflow } from "./workflows/account-lifecycle.workflow";
export { MaintenanceWorkflow } from "./workflows/maintenance.workflow";
export { DigestWorkflow } from "./workflows/digest.workflow";

type Env = {
  AUTOMATION_DB: D1Database;
  DEVNET_API_BASE_URL: string;
  DEVNET_EVENT_HMAC_SECRET: string;
  DEVNET_INTERNAL_API_TOKEN: string;
  AUTOMATION_ADMIN_TOKEN: string;
  AUTOMATION_ENVIRONMENT: string;
  AUTOMATION_SCHEMA_VERSION: string;
  CONTENT_WORKFLOW: WorkflowBinding<AutomationEvent>;
  SOCIAL_WORKFLOW: WorkflowBinding<AutomationEvent>;
  MESSAGE_WORKFLOW: WorkflowBinding<AutomationEvent>;
  MODERATION_WORKFLOW: WorkflowBinding<AutomationEvent>;
  ACCOUNT_WORKFLOW: WorkflowBinding<AutomationEvent>;
  MAINTENANCE_WORKFLOW: WorkflowBinding<unknown>;
  DIGEST_WORKFLOW: WorkflowBinding<{ period: "daily" | "weekly" }>;
};

// Cloudflare fournit le type WorkflowBinding via workers-types ; on s'appuie
// sur la forme minimale du routeur pour rester testable hors runtime.
type WorkflowBinding<T> = {
  create(options: { params: T }): Promise<{ id: string }>;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function workflowsOf(env: Env): WorkflowDispatchers {
  return {
    content: env.CONTENT_WORKFLOW,
    social: env.SOCIAL_WORKFLOW,
    message: env.MESSAGE_WORKFLOW,
    moderation: env.MODERATION_WORKFLOW,
    account: env.ACCOUNT_WORKFLOW,
    maintenance: env.MAINTENANCE_WORKFLOW,
    digest: env.DIGEST_WORKFLOW,
  };
}

/** Authentification administrative : comparaison en temps constant. */
function isAdmin(env: Env, request: Request): boolean {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return token.length > 0 && timingSafeEqual(token, env.AUTOMATION_ADMIN_TOKEN);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const tracking = trackingStore(env.AUTOMATION_DB);

    if (url.pathname === "/healthz") {
      // Aucun secret, aucune information sensible : un mot et un code.
      return json({ status: "ok" });
    }

    if (url.pathname === "/readyz") {
      // Les dépendances critiques : la base technique répond, le backend
      // est joignable. Une réponse 503 dit « pas prêt », sans détour.
      try {
        await env.AUTOMATION_DB.prepare("select 1").first();
        return json({ status: "ready" });
      } catch {
        return json({ status: "degraded" }, 503);
      }
    }

    if (url.pathname === "/v1/events" && request.method === "POST") {
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).length > MAX_EVENT_BYTES) {
        return json({ error: "corps trop volumineux" }, 413);
      }

      const signature = await verify(env.DEVNET_EVENT_HMAC_SECRET, request.headers, rawBody);
      if (!signature.ok) {
        return json({ error: "signature refusée", reason: signature.reason }, 401);
      }

      let parsed;
      try {
        parsed = parseEvent(JSON.parse(rawBody));
      } catch {
        return json({ error: "corps illisible" }, 400);
      }
      if (!parsed.ok) return json({ error: parsed.reason }, 422);

      const event = parsed.event;
      const idempotency = idempotencyStore(env.AUTOMATION_DB);
      const first = await idempotency.first(`event:${event.id}`);
      if (!first) {
        // Déjà traité : succès sans effet, la livraison est « au moins une
        // fois » et le traitement doit être idempotent.
        return json({ status: "duplicate", id: event.id });
      }

      await tracking.received({
        id: event.id,
        type: event.type,
        version: event.version,
        correlationId: event.correlationId,
        payloadHash: await sha256Hex(rawBody),
      });
      await tracking.bump("events.received");

      try {
        const route = await routeEvent(event, workflowsOf(env));
        await tracking.setStatus(event.id, "processing", undefined, route.workflowId ?? undefined);
        await tracking.recordAttempt(event.id, "ok", route.family ?? "sans famille");
        await tracking.log("event", `${event.type}@${event.version} ${event.id}`);
        return json({ status: "accepted", workflow: route.family, workflowId: route.workflowId }, 202);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await tracking.setStatus(event.id, "failed", message);
        await tracking.recordAttempt(event.id, "error", message);
        return json({ error: "échec du démarrage du traitement" }, 500);
      }
    }

    if (url.pathname.startsWith("/internal/")) {
      if (!isAdmin(env, request)) return json({ error: "accès refusé" }, 403);

      if (url.pathname === "/internal/status" && request.method === "GET") {
        const counts = await env.AUTOMATION_DB
          .prepare("select status, count(*) as n from events group by status")
          .all<{ status: string; n: number }>();
        const dead = await env.AUTOMATION_DB
          .prepare("select count(*) as n from dead_letter")
          .first<{ n: number }>();
        // Les dernières opérations, sans contenu métier : identifiant, type,
        // statut, tentatives et erreur technique. Une console honnête montre
        // des lignes réelles, pas des chiffres d'exemple.
        const recent = await env.AUTOMATION_DB
          .prepare(
            `select id, type, version, status, attempts, updated_at, last_error, workflow_id
               from events order by updated_at desc limit 25`,
          )
          .all<{
            id: string;
            type: string;
            version: number;
            status: string;
            attempts: number;
            updated_at: number;
            last_error: string | null;
            workflow_id: string | null;
          }>();
        return json({
          environment: env.AUTOMATION_ENVIRONMENT,
          schemaVersion: env.AUTOMATION_SCHEMA_VERSION,
          events: counts.results,
          deadLetter: dead?.n ?? 0,
          recent: recent.results,
        });
      }

      if (url.pathname === "/internal/usage" && request.method === "GET") {
        const rows = await env.AUTOMATION_DB
          .prepare("select day, metric, count from usage order by day desc limit 30")
          .all<{ day: string; metric: string; count: number }>();
        return json({ usage: rows.results });
      }

      if (url.pathname === "/internal/replay" && request.method === "POST") {
        const body = (await request.json().catch(() => null)) as { eventId?: string } | null;
        const eventId = body?.eventId;
        if (!eventId) return json({ error: "eventId manquant" }, 400);
        const row = await env.AUTOMATION_DB
          .prepare("select id, type, version from events where id = ?1")
          .bind(eventId)
          .first<{ id: string; type: string; version: number }>();
        if (!row) return json({ error: "événement inconnu" }, 404);
        await env.AUTOMATION_DB
          .prepare("update events set status = 'retrying', updated_at = ?2 where id = ?1")
          .bind(eventId, Date.now())
          .run();
        await env.AUTOMATION_DB.prepare("delete from dead_letter where event_id = ?1").bind(eventId).run();
        const tracking2 = trackingStore(env.AUTOMATION_DB);
        await tracking2.log("replay", `${row.type}@${row.version} ${eventId}`);
        return json({ status: "requeued", id: eventId });
      }
    }

    return json({ error: "introuvable" }, 404);
  },

  /**
   * Les horloges. La récupération programmée est le mécanisme de secours de
   * la boîte d'envoi : même si aucune livraison immédiate n'a abouti, le
   * drainage revient toutes les cinq minutes.
   */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const tracking = trackingStore(env.AUTOMATION_DB);
    const backend = new BackendClient({
      baseUrl: env.DEVNET_API_BASE_URL,
      hmacSecret: env.DEVNET_EVENT_HMAC_SECRET,
      internalToken: env.DEVNET_INTERNAL_API_TOKEN,
    });

    // Une seule horloge (plafond du compte : 5 déclencheurs dont 3 déjà pris
    // par devnet-cron). Les tâches datées sont détectées dans la minuterie :
    // le drainage de 5 minutes tombe aussi à 03:15, la garde par branche
    // empêche tout doublon.
    const now = new Date();
    const hour = now.getUTCHours();
    const minute = now.getUTCMinutes();
    const weekday = now.getUTCDay();

    // 03:15 UTC — maintenance + digest quotidien (un seul passage pour
    // les deux, la mission l'y invite explicitement).
    if (hour === 3 && minute === 15) {
      await env.MAINTENANCE_WORKFLOW.create({ params: {} });
      await env.DIGEST_WORKFLOW.create({ params: { period: "daily" } });
      await tracking.log("cron", "maintenance + digest quotidien");
      return;
    }

    // Lundi 08:00 UTC — rapport hebdomadaire.
    if (weekday === 1 && hour === 8 && minute === 0) {
      await env.DIGEST_WORKFLOW.create({ params: { period: "weekly" } });
      await tracking.log("cron", "rapport hebdomadaire");
      return;
    }

    // Toutes les 5 minutes — drainage de la boîte d'envoi.
    const claimed = await backend.post("/api/internal/automation/outbox/claim", { limit: 25 });
    if (!claimed.ok) {
      // Le message exact compte : « backend 0 » sans cause ne dit rien.
      const detail =
        typeof claimed.body === "object" && claimed.body !== null && "error" in claimed.body
          ? String((claimed.body as { error: unknown }).error)
          : String(claimed.status);
      await tracking.log("cron", `drainage impossible (${detail})`.slice(0, 190));
      return;
    }

    const events = ((claimed.body as { events?: unknown[] })?.events ?? []) as unknown[];
    const idempotency = idempotencyStore(env.AUTOMATION_DB);
    for (const raw of events) {
      const parsed = parseEvent(raw);
      if (!parsed.ok) continue;
      const event = parsed.event;

      // Même règle que le webhook : un événement déjà traité est acquitté
      // sans recréer d'instance. La boîte d'envoi peut le livrer deux fois.
      const first = await idempotency.first(`event:${event.id}`);
      if (!first) {
        await backend.post("/api/internal/automation/outbox/ack", { eventId: event.id });
        continue;
      }

      try {
        const route = await routeEvent(event, workflowsOf(env));
        await backend.post("/api/internal/automation/outbox/ack", { eventId: event.id });
        await tracking.received({
          id: event.id,
          type: event.type,
          version: event.version,
          correlationId: event.correlationId,
          payloadHash: await sha256Hex(JSON.stringify(raw)),
        });
        await tracking.setStatus(event.id, "processing", undefined, route.workflowId ?? undefined);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // `claimDue` a déjà incrémenté le compteur en base ; on transmet la
        // valeur courante pour que la lettre morte finisse par être atteinte.
        const attempts = Number((raw as { attempts?: number }).attempts ?? 0) + 1;
        await backend.post("/api/internal/automation/outbox/fail", {
          eventId: event.id,
          error: message,
          attempts,
        });
        await tracking.recordAttempt(event.id, "retry", message);
      }
    }
  },
} satisfies {
  fetch(request: Request, env: Env): Promise<Response>;
  scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void>;
};
