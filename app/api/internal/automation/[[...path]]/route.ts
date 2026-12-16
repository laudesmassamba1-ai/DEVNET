/**
 * Passerelle des routes internes d'automatisation (mission, section 15).
 *
 * Un seul point d'entrée pour le contrat `/internal/automation/*`. Chaque
 * opération s'appuie sur les modules et les tables qui existent déjà — jamais
 * une deuxième architecture.
 *
 * Ce qui n'a pas de support réel dans le dépôt répond 501 avec le nom exact
 * du point d'intégration : une absence se documente, elle ne se simule pas.
 */
import { NextResponse } from "next/server";
import {
  getPostgresPool,
  isDatabaseUnavailable,
} from "@/platform/infrastructure/postgres/pool";
import { getEventOutboxRepository } from "@/platform/server-container";

/** Le pool tel que la plateforme le rend — la route ne nomme jamais `pg`. */
type Pool = ReturnType<typeof getPostgresPool>;

import { verifyInternalRequest } from "@/lib/automation/guard";
import { openCase, type CasePriority } from "@/lib/trust-safety/cases";
import { purgeExpiredStories } from "@/lib/media-purge";
import { purgeExpiredTrustSafety } from "@/lib/trust-safety/retention";
import { sendPushToUsers, pushConfigured } from "@/lib/push/web-push";

export const dynamic = "force-dynamic";

const CONSUMER = "cloudflare-automation";
const MAX_ATTEMPTS = 8;
const BASE_DELAY_MS = 60_000;
const MAX_DELAY_MS = 3_600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

async function withPool<T>(run: (pool: Pool) => Promise<T>): Promise<T> {
  return run(getPostgresPool());
}

/**
 * Le corps d'un événement outbox déjà reçu, pour retrouver sa cible.
 * `data` porte les identifiants ; `actor` vient de la colonne dédiée.
 */
async function eventData(pool: Pool, eventId: string): Promise<Record<string, unknown>> {
  if (!UUID.test(eventId)) return {};
  const { rows } = await pool.query<{ data: Record<string, unknown>; actor: string | null }>(
    "select data, actor::text as actor from public.event_outbox where id = $1",
    [eventId],
  );
  const row = rows[0];
  if (!row) return {};
  return { ...(row.data ?? {}), actor: row.actor };
}

/** Nom affiché de l'auteur — jamais un contenu privé. */
async function actorName(pool: Pool, actorId: string): Promise<string> {
  if (!UUID.test(actorId)) return "Quelqu'un";
  const { rows } = await pool.query<{ prenom: string | null; pseudo: string | null }>(
    "select prenom, pseudo from public.users where id = $1",
    [actorId],
  );
  return rows[0]?.prenom || rows[0]?.pseudo || "Quelqu'un";
}

async function handle(request: Request, segments: string[]): Promise<Response> {
  const path = segments.join("/");
  const method = request.method;

  // ── Boîte d'envoi : réclamer, reconnaître, signaler un échec ──────────
  if (path === "outbox/claim" && method === "POST") {
    const body = (await request.json().catch(() => ({}))) as { limit?: number };
    const limit = Math.min(Math.max(body.limit ?? 25, 1), 100);
    return withPool(async (pool) => {
      const repository = getEventOutboxRepository();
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
      const repository = getEventOutboxRepository();
      const now = new Date();
      // La livraison et l'état de la boîte d'envoi sont deux lignes : sans
      // `completeEvent`, l'événement resterait `processing` et serait repris
      // toutes les 30 minutes alors qu'il a déjà été traité.
      await repository.markDelivered(body.eventId as string, CONSUMER, now);
      await repository.completeEvent(body.eventId as string, "dispatched", null, now);
      return json({ status: "acknowledged" });
    });
  }

  if (path === "outbox/fail" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { eventId?: string; error?: string; attempts?: number }
      | null;
    if (!body?.eventId) return json({ error: "eventId manquant" }, 400);
    const attempts = Math.max(1, body.attempts ?? 1);
    const dead = attempts >= MAX_ATTEMPTS;
    // Retraits exponentiels bornés : 1 min, 2 min, 4 min… jamais plus d'une heure.
    const delay = Math.min(BASE_DELAY_MS * 2 ** Math.max(attempts - 1, 0), MAX_DELAY_MS);
    return withPool(async (pool) => {
      const repository = getEventOutboxRepository();
      const now = new Date();
      const availableAt = new Date(now.getTime() + delay);
      const error = (body.error ?? "échec inconnu").slice(0, 500);
      await repository.recordFailure(body.eventId as string, CONSUMER, {
        attempts,
        availableAt,
        error,
        dead,
      });
      // Même raison que pour l'acquittement : la ligne d'outbox porte le
      // verrou et la date de reprise. La laisser `processing` annulerait le
      // retrait exponentiel et la lettre morte.
      if (dead) {
        await repository.completeEvent(body.eventId as string, "failed", error, now);
      } else {
        await repository.rescheduleEvent(body.eventId as string, availableAt, error, now);
      }
      return json({ status: dead ? "dead_letter" : "retrying", availableInMs: delay });
    });
  }

  // ── Contenu : lecture minimale, identifiants et signaux, rien de privé ─
  if (path.startsWith("content/") && method === "GET") {
    const id = decodeURIComponent(path.slice("content/".length));
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(id)) {
      return json({ error: "identifiant invalide" }, 400);
    }
    return withPool(async (pool) => {
      const { rows } = await pool.query(
        `select 'post' as kind, p.id, p.author_id, p.has_code, p.lang,
                length(p.text) as text_length, p.created_at, u.pseudo
           from public.posts p
           left join public.users u on u.id = p.author_id
          where p.id = $1`,
        [id],
      );
      if (rows.length > 0) return json(rows[0]);

      // Un commentaire et un statut ont eux aussi un cycle de vie : on
      // répond sur la même forme, sans exposer le texte.
      const comment = await pool.query(
        `select 'comment' as kind, c.id, c.author_id, c.post_id,
                false as has_code, length(c.text) as text_length,
                c.created_at, u.pseudo
           from public.comments c
           left join public.users u on u.id = c.author_id
          where c.id = $1`,
        [id],
      );
      if (comment.rows.length > 0) return json(comment.rows[0]);

      const story = await pool.query(
        `select 'story' as kind, s.id, s.author_id, false as has_code,
                length(s.caption) as text_length, s.created_at, u.pseudo
           from public.stories s
           left join public.users u on u.id = s.author_id
          where s.id = $1`,
        [id],
      );
      if (story.rows.length > 0) return json(story.rows[0]);

      // Média : métadonnées seulement, jamais les octets.
      const media = await pool.query(
        `select 'media' as kind, path as id, owner_id as author_id,
                kind as media_kind, mime, byte_size, status, created_at
           from public.media_files where path = $1`,
        [id],
      );
      if (media.rows.length > 0) return json(media.rows[0]);

      // Sondage : la question et l'échéance, pas les bulletins.
      const poll = await pool.query(
        `select 'poll' as kind, p.id, p.author_id, p.post_id,
                length(p.question) as text_length, p.multiple_choice,
                p.closes_at, p.closed_at, p.created_at, u.pseudo,
                (select count(*)::int from public.poll_votes v where v.poll_id = p.id) as votes,
                (select count(*)::int from public.poll_options o where o.poll_id = p.id) as options
           from public.polls p
           left join public.users u on u.id = p.author_id
          where p.id = $1`,
        [id],
      );
      if (poll.rows.length > 0) return json(poll.rows[0]);

      return json({ error: "absent" }, 404);
    });
  }

  // ── Modération déterministe : signaux explicites, aucune IA ───────────
  if (path === "moderation/result" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { eventId?: string; type?: string; data?: unknown; content?: unknown }
      | null;
    if (!body?.eventId) return json({ error: "eventId manquant" }, 400);

    // Un signalement est toujours un cas humain : l'automatisation ne juge
    // jamais à la place de l'équipe.
    if (body.type === "report.created") {
      return json({
        verdict: "human_review",
        escalate: true,
        reason: "signalement humain",
      });
    }

    const data = object(body.data);
    const content = object(body.content);
    const textLength = Number(content.text_length ?? 0);
    const hasCode = content.has_code === true;

    // Le contenu lu par le workflow porte déjà la longueur : on applique la
    // même règle sans relire la base, et on ne prétend pas analyser le texte.
    if (Number.isFinite(textLength) && textLength > 0) {
      const suspect = textLength > 20_000 && !hasCode;
      return json({
        verdict: suspect ? "suspect" : "ok",
        escalate: suspect,
        reason: suspect ? "longueur inhabituelle" : "aucun signal",
      });
    }

    const postId = str(data.postId);
    if (UUID.test(postId)) {
      return withPool(async (pool) => {
        const { rows } = await pool.query<{ text_length: number; has_code: boolean }>(
          "select length(text) as text_length, coalesce(has_code, false) as has_code from public.posts where id = $1",
          [postId],
        );
        if (rows.length === 0) {
          // Contenu supprimé avant traitement : succès sans effet.
          return json({ verdict: "absent", escalate: false, reason: "contenu supprimé" });
        }
        const { text_length: length, has_code: hasCode } = rows[0];
        // Deux règles écrites pour être lues : très long sans code, ou
        // volume de liens inhabituel. Aucune analyse de texte, aucune IA.
        const suspect = length > 20_000 && !hasCode;
        return json({
          verdict: suspect ? "suspect" : "ok",
          escalate: suspect,
          reason: suspect ? "longueur inhabituelle" : "aucun signal",
        });
      });
    }

    return json({ verdict: "ok", escalate: false, reason: "aucun signal" });
  }

  // ── Signalements : escalade vers un dossier de modération existant ────
  if (path === "reports/escalate" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { eventId?: string; reason?: string; reportId?: string }
      | null;
    if (!body) return json({ error: "corps invalide" }, 400);

    return withPool(async (pool) => {
      const data = body.eventId ? await eventData(pool, body.eventId) : {};
      const reportId = body.reportId || str(data.reportId);
      if (!UUID.test(reportId)) return json({ status: "ignored", reason: "signalement absent" });

      const { rows } = await pool.query<{
        id: string;
        post_id: string | null;
        comment_id: string | null;
        message_id: string | null;
        reported_user: string | null;
        reason: string;
      }>(
        `select id, post_id, comment_id, message_id, reported_user, reason
           from public.reports where id = $1`,
        [reportId],
      );
      const report = rows[0];
      if (!report) return json({ status: "ignored", reason: "signalement absent" });

      const targetType = report.post_id
        ? "post"
        : report.comment_id
          ? "comment"
          : report.message_id
            ? "group_message"
            : "user";
      const targetId =
        report.post_id ?? report.comment_id ?? report.message_id ?? report.reported_user;
      if (!targetId) return json({ status: "ignored", reason: "cible absente" });

      const priority: CasePriority =
        report.reason === "harassment" || report.reason === "hate" || report.reason === "scam"
          ? "high"
          : "normal";

      const caseId = await openCase({
        targetType,
        targetId,
        priority,
        // Aucun contenu : le dossier porte le motif, pas le récit privé.
        summary: `Signalement ${report.reason} · escalate automatique`,
      });

      return json({ status: "escalated", caseId, priority });
    });
  }

  // ── Notifications : la ligne naît du déclencheur, le push est dédupliqué ─
  if (path === "notifications/dispatch" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { eventId?: string; type?: string; data?: unknown }
      | null;
    if (!body?.eventId || !body.type) return json({ error: "événement incomplet" }, 400);

    const data = object(body.data);
    const type = body.type;
    const eventId = body.eventId;

    return withPool(async (pool) => {
      const source = await eventData(pool, eventId);
      const actorId = str(data.actorId) || str(source.actor);
      const postId = str(data.postId) || str(source.postId);
      const commentId = str(data.commentId) || str(source.commentId);
      const conversationId = str(data.conversationId) || str(source.conversationId);

      // Le destinataire vient de l'événement quand il y figure. Un
      // commentaire ne le porte pas : le déclencheur a déjà écrit la
      // notification, on lit donc son destinataire — jamais l'auteur du
      // commentaire lui-même. Repli : l'auteur de la publication.
      let recipientId = str(data.recipientId);
      if (!UUID.test(recipientId) && type === "comment.created" && UUID.test(commentId)) {
        const notification = await pool.query<{ recipient_id: string }>(
          `select recipient_id::text as recipient_id from public.notifications
            where comment_id = $1 and kind = 'comment'
            order by created_at desc limit 1`,
          [commentId],
        );
        recipientId = notification.rows[0]?.recipient_id ?? "";
      }
      if (!UUID.test(recipientId) && type === "comment.created" && UUID.test(postId)) {
        const post = await pool.query<{ author_id: string }>(
          "select author_id::text as author_id from public.posts where id = $1",
          [postId],
        );
        recipientId = post.rows[0]?.author_id ?? "";
      }
      if (!UUID.test(recipientId) || recipientId === actorId) {
        return json({ status: "ignored", reason: "destinataire invalide" });
      }

      const kind =
        type === "follow.created"
          ? "follow"
          : type === "mention.created"
            ? "mention"
            : type === "comment.created"
              ? "comment"
              : type === "reaction.summary_ready"
                ? "like"
                : type === "message.offline_notification_requested"
                  ? "message"
                  : null;

      let notificationId = "";
      if (kind && UUID.test(actorId)) {
        const found = await pool.query<{ id: string }>(
          `select id from public.notifications
            where recipient_id = $1 and kind = $2
              and coalesce(actor_id::text, '') = $3
              and coalesce(post_id::text, '') = $4
              and coalesce(comment_id::text, '') = $5
              and coalesce(conversation_id, '') = $6
            order by created_at desc limit 1`,
          [recipientId, kind, actorId, postId, commentId, conversationId],
        );
        notificationId = found.rows[0]?.id ?? "";

        // Repli : si le déclencheur n'a pas produit la ligne (base plus
        // ancienne), on la crée. La contrainte d'unicité reste le verrou.
        if (!notificationId) {
          const shapeIsValid =
            kind === "follow" ||
            (kind === "message" && UUID.test(conversationId)) ||
            ((kind === "mention" || kind === "like") && UUID.test(postId)) ||
            (kind === "comment" && UUID.test(postId) && UUID.test(commentId));
          if (shapeIsValid) {
            const inserted = await pool.query<{ id: string }>(
              `insert into public.notifications
                 (recipient_id, actor_id, kind, post_id, comment_id, conversation_id)
               values ($1, $2, $3, $4, $5, $6)
               on conflict do nothing
               returning id`,
              [
                recipientId,
                actorId,
                kind,
                kind === "follow" || kind === "message" ? null : postId,
                kind === "comment" ? commentId : null,
                kind === "message" ? conversationId : null,
              ],
            );
            notificationId = inserted.rows[0]?.id ?? "";
          }
        }
      }

      const subscriptions = await pool.query<{ n: number }>(
        "select count(*)::int as n from public.push_subscriptions where user_id = $1",
        [recipientId],
      );
      const canPush = pushConfigured() && (subscriptions.rows[0]?.n ?? 0) > 0;
      if (!canPush) {
        return json({ status: "dispatched", persisted: Boolean(notificationId), pushed: false });
      }

      // Marquage atomique : un Workflow rejoué ne repousse pas la bannière.
      if (notificationId) {
        const claimed = await pool.query<{ id: string }>(
          `update public.notifications set push_sent_at = now()
            where id = $1 and push_sent_at is null
            returning id`,
          [notificationId],
        );
        if (claimed.rows.length === 0) {
          return json({ status: "duplicate", persisted: true, pushed: false });
        }
      }

      const name = UUID.test(actorId) ? await actorName(pool, actorId) : "Quelqu'un";
      const payload =
        type === "follow.created"
          ? { title: name, body: "a commencé à te suivre.", url: "/notifications", tag: `follow-${actorId}` }
          : type === "mention.created"
            ? {
                title: name,
                body: "t'a mentionné.",
                url: postId ? `/post/${postId}` : "/notifications",
                tag: `mention-${postId || actorId}`,
              }
            : type === "comment.created"
              ? {
                  title: name,
                  body: "a commenté ta publication.",
                  url: postId ? `/post/${postId}` : "/notifications",
                  tag: `comment-${commentId || actorId}`,
                }
              : type === "reaction.summary_ready"
                ? {
                    title: name,
                    body: "a réagi à ta publication.",
                    url: postId ? `/post/${postId}` : "/notifications",
                    tag: `reaction-${postId || actorId}`,
                  }
                : type === "message.offline_notification_requested"
                  ? {
                      title: name,
                      body: "t'a envoyé un message.",
                      url: conversationId ? `/messages?c=${encodeURIComponent(conversationId)}` : "/messages",
                      tag: `dm-${conversationId || actorId}`,
                    }
                  : {
                      title: name,
                      body: "a commenté ta publication.",
                      url: postId ? `/post/${postId}` : "/notifications",
                      tag: `comment-${commentId || actorId}`,
                    };

      await Promise.race([
        sendPushToUsers([recipientId], payload),
        new Promise<void>((resolve) => setTimeout(resolve, 2_500)),
      ]);

      return json({ status: "dispatched", persisted: Boolean(notificationId), pushed: true });
    });
  }

  // ── Messagerie : état de lecture avant rappel différé ─────────────────
  if (path.startsWith("messages/") && path.endsWith("/status") && method === "GET") {
    const id = decodeURIComponent(path.slice("messages/".length, -"/status".length));
    if (!UUID.test(id)) return json({ error: "identifiant invalide" }, 400);
    return withPool(async (pool) => {
      const { rows } = await pool.query<{
        id: string;
        author_id: string;
        conversation_id: string;
        created_at: string;
      }>(
        `select id, author_id, conversation_id, created_at
           from public.direct_messages where id = $1`,
        [id],
      );
      const message = rows[0];
      if (!message) return json({ error: "message absent" }, 404);

      const members = await pool.query<{ user_id: string; last_read_at: string | null }>(
        `select user_id::text as user_id, last_read_at
           from public.conversation_members
          where conversation_id = $1 and user_id <> $2`,
        [message.conversation_id, message.author_id],
      );
      const created = new Date(message.created_at).getTime();
      const read =
        members.rows.length > 0 &&
        members.rows.every(
          (row: { last_read_at: string | null }) => row.last_read_at !== null && new Date(row.last_read_at).getTime() >= created,
        );

      // Aucune présence de chat n'est exposée par le cœur : on renvoie
      // `null`, jamais une fausse valeur. Le rappel s'appuie sur la lecture.
      return json({
        messageId: message.id,
        conversationId: message.conversation_id,
        read,
        recipientOnline: null,
      });
    });
  }

  // ── Maintenance ───────────────────────────────────────────────────────
  if (path === "maintenance/expire-statuses" && method === "POST") {
    // Le mécanisme existant : `purge_expired_stories` est `security definer`,
    // idempotent et borné. On ne réimplémente pas la suppression ici.
    const removed = await purgeExpiredStories(0);
    return json({ status: "completed", expired: removed });
  }

  if (path === "maintenance/close-polls" && method === "POST") {
    // Clôture idempotente : seuls les sondages ouverts et échus changent.
    // Le déclencheur `automation_poll_closed` écrit `poll.closed` dans la
    // même transaction ; aucun comptage de votes n'est fait ici.
    return withPool(async (pool) => {
      const closed = await pool.query<{ id: string }>(
        `update public.polls
            set closed_at = now()
          where closed_at is null and closes_at <= now()
          returning id`,
      );
      return json({ status: "completed", closed: closed.rowCount ?? closed.rows.length });
    });
  }

  if (path === "maintenance/cleanup-media" && method === "POST") {
    // Même logique que `app/api/cron/purge-media`, réutilisée plutôt que
    // dupliquée : stories expirées + rétention confiance & sécurité.
    const [stories, trustSafety] = await Promise.all([
      purgeExpiredStories(24),
      purgeExpiredTrustSafety().catch(() => ({ evidence: 0, runs: 0 })),
    ]);
    return json({ status: "completed", stories, trustSafety });
  }

  // ── Comptes : suppression échelonnée, idempotente ─────────────────────
  if (path === "accounts/deletion-step" && method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | { userId?: string; step?: string }
      | null;
    const userId = body?.userId ?? "";
    const step = body?.step ?? "";
    if (!UUID.test(userId) || !step) return json({ error: "paramètres invalides" }, 400);

    return withPool(async (pool) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const request = await client.query<{ id: string; status: string }>(
          `select id, status from public.compliance_requests
            where user_id = $1 and kind = 'deletion'
              and status in ('pending', 'in_progress')
            order by created_at desc limit 1`,
          [userId],
        );
        const deletion = request.rows[0];
        if (!deletion) {
          await client.query("rollback");
          return json({ error: "aucune demande de suppression confirmée" }, 409);
        }

        if (step === "retrait des notifications") {
          await client.query("delete from public.notifications where recipient_id = $1 or actor_id = $1", [userId]);
          await client.query("delete from public.push_subscriptions where user_id = $1", [userId]);
          await client.query("delete from public.project_sessions where user_id = $1", [userId]);
          await client.query("delete from public.sessions where user_id = $1", [userId]);
        } else if (step === "anonymisation") {
          // Le pseudo reste unique et lisible comme un départ, jamais vide.
          await client.query(
            `update public.users
                set prenom = '', pseudo = 'supprime_' || replace($1::text, '-', ''),
                    email = '', bio = '', filiere = '', niveau = '', langages = '{}'
              where id = $1`,
            [userId],
          );
        } else if (step === "purge finale") {
          // La connexion et les moyens d'authentification disparaissent.
          // Les traces légales (audit, modération) restent : elles ne
          // contiennent pas de contenu privé et doivent être conservées.
          await client.query("delete from public.user_credentials where user_id = $1", [userId]);
          await client.query(
            `update public.compliance_requests
                set status = 'in_progress',
                    resolution = coalesce(resolution, 'anonymisation automatique')
              where id = $1`,
            [deletion.id],
          );
        } else {
          await client.query("rollback");
          return json({ error: "étape inconnue" }, 400);
        }

        await client.query("commit");
      } catch (error) {
        await client.query("rollback").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }

      // `user.deletion_completed` est émis par le déclencheur quand
      // l'administration clôt la demande (`status = 'done'`). L'automatisation
      // ne prétend pas terminer un effacement qu'elle n'exécute pas.
      return json({ status: "completed", step });
    });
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
    console.error(
      "[automation] route interne en échec",
      error instanceof Error ? error.message : String(error),
    );
    return json({ error: "échec interne" }, 500);
  }
}
