/**
 * Le premier message d'un inconnu.
 *
 * Il attend chez le destinataire jusqu'à sa réponse. L'expéditeur sait
 * seulement qu'il est parti : ni un refus, ni un blocage ne lui sont dits.
 */
import { convKey } from "@/lib/conversations";
import { evaluateText } from "@/lib/moderation/service";
import { openProtectedValue, sealProtectedValue } from "@/lib/security/fields";
import { checkMessageRequest, mayWrite } from "@/lib/trust-safety/incoming";
import type { UserLite } from "@/lib/types";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { REQUEST_MAX } from "@/lib/message-requests";

/** Au-delà, ce n'est plus prendre contact, c'est démarcher. */
export const REQUESTS_A_DAY = 10;

export type RequestRefusal = { status: number; error: string };
export type WaitingRequest = { id: string; text: string; created_at: string; person: UserLite };

const PERSON = `jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url, 'account_type', u.account_type, 'verified', u.verified)`;

export async function waitingRequests(me: string): Promise<WaitingRequest[]> {
  const { rows } = await getPostgresPool().query<WaitingRequest>(
    `select r.id, r.text, r.created_at, ${PERSON} as person
       from public.message_requests r join public.users u on u.id = r.sender_id
      where r.recipient_id = $1 and r.state = 'attente'
        and not exists (select 1 from public.user_blocks b where (b.blocker_id = $1 and b.blocked_id = r.sender_id) or (b.blocker_id = r.sender_id and b.blocked_id = $1))
      order by r.created_at desc limit 50`,
    [me],
  );
  return Promise.all(rows.map(async (row) => ({ ...row, text: await openProtectedValue(row.text) })));
}

/** Où en est-on avec cette personne ? `ouvert` : on peut s'écrire tout de suite. */
export async function standingWith(me: string, other: string): Promise<"ouvert" | "envoyee" | "recue" | "aucune"> {
  if (await mayWrite(me, other)) return "ouvert";
  const { rows } = await getPostgresPool().query<{ sender_id: string; state: string }>(
    `select sender_id, state from public.message_requests where (sender_id = $1 and recipient_id = $2) or (sender_id = $2 and recipient_id = $1)`,
    [me, other],
  );
  if (rows.some((row) => row.sender_id === other && row.state === "attente")) return "recue";
  return rows.some((row) => row.sender_id === me) ? "envoyee" : "aucune";
}

export async function sendRequest(me: string, other: string, raw: string): Promise<RequestRefusal | null> {
  const text = raw.trim();
  if (!text) return { status: 400, error: "Écris un mot d’abord." };
  if (text.length > REQUEST_MAX) return { status: 400, error: `${REQUEST_MAX} caractères au plus.` };
  const pool = getPostgresPool();
  const [person, standing] = await Promise.all([
    pool.query("select 1 from public.users where id = $1", [other]),
    standingWith(me, other),
  ]);
  if (me === other || person.rows.length === 0) return { status: 404, error: "Compte introuvable." };
  if (standing === "ouvert") return { status: 409, error: "Vous pouvez déjà vous écrire." };
  if (standing === "recue") return { status: 409, error: "Cette personne t’a déjà écrit : réponds à sa demande." };
  if (standing === "envoyee") return { status: 409, error: "Ta demande est déjà partie." };

  const [banned, today, verdict, decision] = await Promise.all([
    pool.query(
      `select 1 from public.user_sanctions where user_id = $1 and status = 'active'
          and (kind in ('suspend', 'ban') or (kind = 'restrict' and 'message' = any (capabilities))) and (ends_at is null or ends_at > now()) limit 1`,
      [me],
    ),
    pool.query<{ n: number }>("select count(*)::int as n from public.message_requests where sender_id = $1 and created_at > now() - interval '1 day'", [me]),
    evaluateText(text),
    checkMessageRequest({ senderId: me, recipientId: other, text }),
  ]);
  if (banned.rows.length > 0) return { status: 403, error: "Ton compte ne peut pas envoyer de message pour le moment." };
  if ((today.rows[0]?.n ?? 0) >= REQUESTS_A_DAY) return { status: 429, error: `${REQUESTS_A_DAY} demandes par jour au plus. Réessaie demain.` };
  if (verdict.verdict === "block") return { status: 422, error: "Ce message ne respecte pas les règles de DevNet." };
  if (!decision.allowed) return { status: 403, error: "Ce compte ne reçoit pas ce type de message." };

  const { rowCount } = await pool.query(
    "insert into public.message_requests (sender_id, recipient_id, text) values ($1, $2, $3) on conflict do nothing",
    [me, other, await sealProtectedValue(text)],
  );
  if (!rowCount) return { status: 409, error: "Ta demande est déjà partie." };
  await pool.query("select public.notify_member($1, $2, 'demande', 'veut t’écrire', '/messages?demandes=1')", [other, me]);
  return null;
}

/** Accepter ouvre la conversation avec le message reçu ; rend son identifiant. */
export async function answerRequest(me: string, id: string, accept: boolean): Promise<{ conversation: string | null } | RequestRefusal> {
  const client = await getPostgresPool().connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ sender_id: string; text: string; created_at: Date }>(
      `update public.message_requests set state = $3, answered_at = now()
        where id = $1 and recipient_id = $2 and state = 'attente' returning sender_id, text, created_at`,
      [id, me, accept ? "acceptee" : "refusee"],
    );
    const request = rows[0];
    if (!request) {
      await client.query("rollback");
      return { status: 404, error: "Cette demande n’attend plus de réponse." };
    }
    let conversation: string | null = null;
    if (accept) {
      conversation = convKey(me, request.sender_id);
      await client.query(
        `insert into public.conversations (id, participants, last_message, last_message_at) values ($1, $2::uuid[], $3, $4)
           on conflict (id) do update set last_message = excluded.last_message, last_message_at = excluded.last_message_at
            where public.conversations.last_message_at is null or public.conversations.last_message_at < excluded.last_message_at`,
        [conversation, [me, request.sender_id].sort(), request.text, request.created_at],
      );
      await client.query("insert into public.direct_messages (conversation_id, author_id, text, created_at) values ($1, $2, $3, $4)", [conversation, request.sender_id, request.text, request.created_at]);
      await client.query(
        "select public.notify_member($1, $2, 'reponse', 'a accepté ton message', '/messages?to=' || (select pseudo from public.users where id = $2))",
        [request.sender_id, me],
      );
    }
    await client.query("update public.notifications set read_at = now() where recipient_id = $1 and actor_id = $2 and kind = 'demande' and link_path = '/messages?demandes=1' and read_at is null", [me, request.sender_id]);
    await client.query("commit");
    return { conversation };
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    if ((error as { code?: string }).code === "42501") return { status: 403, error: "Ce compte ne peut plus écrire pour le moment." };
    throw error;
  } finally {
    client.release();
  }
}
