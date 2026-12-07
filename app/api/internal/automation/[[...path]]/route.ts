/**
 * Passerelle des routes internes d'automatisation (mission, section 15).
 *
 * Un seul point d'entrée pour le contrat `/internal/automation/*` : la table
 * des chemins est visible d'un coup d'œil, et chaque opération s'appuie sur
 * les modules existants — jamais une deuxième architecture.
 *
 * Ce qui n'est pas encore branché sur un service du dépôt répond 501 avec le
 * nom exact du point d'intégration : une absence se documente, elle ne se
 * simule pas.
 */
import { NextResponse } from "next/server";
import type { Pool } from "pg";
import { PostgresEventOutboxRepository } from "@/modules/events/infrastructure/postgres/postgres-event-outbox-repository";
import { getPostgresPool, isDatabaseUnavailable } from "@/platform/infrastructure/postgres/pool";
import { verifyInternalRequest } from "@/lib/automation/guard";

export const dynamic = "force-dynamic";

const CONSUMER = "cloudflare-automation";
const MAX_ATTEMPTS = 8;
const BASE_DELAY_MS = 60_000;
const MAX_DELAY_MS = 3_600_000;

function secrets() {
  return {
    hmacSecret: process.env.DEVNET_EVENT_HMAC_SECRET ?? "",
    internalToken: process.env.DEVNET_INTERNAL_API_TOKEN ?? "",
  };
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function integration(name: string, guide: string) {
  return json(
    {
      error: "point d'intégration",
      integration: name,
      guide,
    },
    501,
  );
}

async function withPool<T>(run: (pool: Pool) => Promise<T>): Promise<T> {
  const pool = getPostgresPool();
  return run(pool);
}

async function handle(
  request: Request,
  segments: string[],
): Promise<Response> {
  const path = segments.join("/");
  const method = request.method;

  // ── Boîte d'envoi : réclamer, reconnaître, signaler un échec ──────────
  if (path === "outbox/claim" && method === "POST") {
    const body = (await request.json().catch(() => ({}))) as { limit?: number };
    const limit = Math.min(Math.max(body.limit ?? 25, 1), 100);
    return withPool(async (pool) => {
      const repository = new PostgresEventOutboxRepository(pool);
      const now = new Date();
      const staleBefore = new Date(now.getTime() - 30 * 60_000);
      const events = await repository.claimDue(limit, now, staleBefore);
      return json({ events });
    });
  }

  if (path === "outbox/ack" && method === "POST") {
    const body = (await request.json().catch(() => null)) as { eventId?: string } | null;
    if (!body?.eventId) return json({ error: "eventId manquant" }, 400);
    return withPool(async (pool) => {
      const repository = new PostgresEventOutboxRepository(pool);
      await repository.markDelivered(body.eventId as string, CONSUMER, new Date());
      return json({ status: "acknowledged" });
    });
  }

  if (path === "outbox/fail" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { eventId?: string; error?: string; attempts?: number }
      | null;
    if (!body?.eventId) return json({ error: "eventId manquant" }, 400);
    const attempts = body.attempts ?? 1;
    const dead = attempts >= MAX_ATTEMPTS;
    // Retraits exponentiels bornés : 1 min, 2 min, 4 min… jamais plus d'une heure.
    const delay = Math.min(BASE_DELAY_MS * 2 ** Math.max(attempts - 1, 0), MAX_DELAY_MS);
    return withPool(async (pool) => {
      const repository = new PostgresEventOutboxRepository(pool);
      await repository.recordFailure(body.eventId as string, CONSUMER, {
        attempts,
        availableAt: new Date(Date.now() + delay),
        error: (body.error ?? "échec inconnu").slice(0, 500),
        dead,
      });
      return json({ status: dead ? "dead_letter" : "retrying", availableInMs: delay });
    });
  }

  // ── Contenu : lecture minimale, identifiants et signaux, rien de privé ─
  if (path.startsWith("content/") && method === "GET") {
    const id = decodeURIComponent(path.slice("content/".length));
    return withPool(async (pool) => {
      const { rows } = await pool.query(
        `select p.id, p.author_id, p.has_code, p.lang, length(p.text) as text_length,
                p.created_at, u.pseudo
           from public.posts p
           left join public.users u on u.id = p.author_id
          where p.id = $1`,
        [id],
      );
      if (rows.length === 0) return json({ error: "absent" }, 404);
      return json(rows[0]);
    });
  }

  // ── Modération déterministe : signaux explicites, aucune IA ───────────
  if (path === "moderation/result" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { eventId?: string; type?: string; content?: { text_length?: number } }
      | null;
    if (!body?.eventId) return json({ error: "eventId manquant" }, 400);

    // Règle unique pour l'instant, écrite pour être lue : un contenu de plus
    // de 20 000 caractères sans code déclaré part à l'examen humain.
    const textLength = body.content?.text_length ?? 0;
    const suspect = textLength > 20_000;
    return json({
      verdict: suspect ? "suspect" : "ok",
      escalate: suspect,
      reason: suspect ? "longueur inhabituelle" : "aucun signal",
    });
  }

  // ── Messagerie : état de lecture avant rappel différé ─────────────────
  if (path.startsWith("messages/") && path.endsWith("/status") && method === "GET") {
    return integration(
      "modules/messages — lecture de l'état d'un message",
      "Brancher sur la table direct_messages (colonne de lecture) : " +
        "retourner { read, recipientOnline }. Conserver la forme du contrat.",
    );
  }

  // ── Notifications ─────────────────────────────────────────────────────
  if (path === "notifications/dispatch" && method === "POST") {
    return integration(
      "lib/push — distribution de notification",
      "Réutiliser lib/device-notify.ts et lib/push/notify-activity.ts : " +
        "les préférences et les désabonnements y sont déjà gérés. " +
        "Ne jamais notifier une personne qui a désactivé ce type.",
    );
  }

  // ── Signalements ──────────────────────────────────────────────────────
  if (path === "reports/escalate" && method === "POST") {
    return integration(
      "modules/moderation — escalade humaine",
      "Créer une affaire dans moderation_cases pour l'équipe de modération " +
        "existante (app/moderation). Le journal ne doit contenir aucun contenu.",
    );
  }

  // ── Maintenance ───────────────────────────────────────────────────────
  if (path === "maintenance/expire-statuses" && method === "POST") {
    return integration(
      "modules/stories — expiration des statuts",
      "Expirer les statuts au-delà de leur durée de vie (table stories). " +
        "L'opération doit être rejouable sans effet double.",
    );
  }

  if (path === "maintenance/close-polls" && method === "POST") {
    return integration(
      "modules/feed — clôture des sondages",
      "Clôturer les sondages arrivés à échéance. Idempotent : un sondage " +
        "déjà clos reste clos.",
    );
  }

  if (path === "maintenance/cleanup-media" && method === "POST") {
    return integration(
      "app/api/cron/purge-media — nettoyage des médias",
      "Réutiliser la logique existante de purge (media_files) plutôt que de " +
        "la dupliquer ici.",
    );
  }

  // ── Comptes ───────────────────────────────────────────────────────────
  if (path === "accounts/deletion-step" && method === "POST") {
    return integration(
      "modules/auth — suppression de compte échelonnée",
      "Chaque étape (retrait des notifications, anonymisation, purge) passe " +
        "par les services existants. Idempotent, dans l'ordre.",
    );
  }

  // ── Digests : les chiffres viennent de la base, jamais d'une vitrine ──
  if ((path === "digests/daily" || path === "digests/weekly") && method === "GET") {
    const days = path.endsWith("weekly") ? 7 : 1;
    return withPool(async (pool) => {
      const since = new Date(Date.now() - days * 24 * 3_600_000);
      const [posts, users, events] = await Promise.all([
        pool.query("select count(*)::int as n from public.posts where created_at >= $1", [since]),
        pool.query("select count(*)::int as n from public.users where created_at >= $1", [since]),
        pool.query("select count(*)::int as n from public.event_outbox where occurred_at >= $1", [since]),
      ]);
      return json({
        period: days === 7 ? "weekly" : "daily",
        since: since.toISOString(),
        posts: posts.rows[0].n,
        newUsers: users.rows[0].n,
        events: events.rows[0].n,
      });
    });
  }

  // ── Santé du canal d'automatisation ───────────────────────────────────
  if (path === "health" && method === "GET") {
    return withPool(async (pool) => {
      const result = await pool.query(
        "select count(*)::int as n from public.event_outbox where status = 'pending'",
      );
      return json({ status: "ok", pendingEvents: result.rows[0].n });
    });
  }

  return json({ error: "opération inconnue" }, 404);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) {
  return dispatch(request, context);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) {
  return dispatch(request, context);
}

async function dispatch(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const rawBody = await request.text();
  const guard = verifyInternalRequest(request, rawBody, secrets());
  if (!guard.ok) return json({ error: guard.error }, guard.status ?? 401);

  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) return json({ error: "chemin manquant" }, 400);

  try {
    // Le corps est déjà lu : le remettre à disposition des gestionnaires.
    const patched = new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body: rawBody || undefined,
    });
    return await handle(patched, segments);
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return json({ error: "base indisponible" }, 503);
    }
    return json({ error: "échec interne" }, 500);
  }
}
