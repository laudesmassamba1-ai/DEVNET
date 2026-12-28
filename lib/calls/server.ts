import { mayWrite } from "@/lib/trust-safety/incoming";
import type { SqlPool } from "@/platform/infrastructure/postgres/pool";
import type {
  CallKind,
  CallParticipant,
  CallScope,
  CallSession,
  CallSignal,
  SignalKind,
} from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

type Row = {
  id: string;
  scope: CallScope;
  context_id: string;
  kind: CallKind;
  status: CallSession["status"];
  created_by: string;
  created_at: string;
  ended_at: string | null;
  group_title: string | null;
  user_id: string;
  state: CallParticipant["state"];
  joined_at: string | null;
  prenom: string;
  pseudo: string;
  avatar_color: string;
  avatar_url: string | null;
};

/** Charge des appels complets et ne rend que les participants publics. */
export async function loadCalls(
  pool: SqlPool,
  ids: string[],
  viewerId: string,
): Promise<CallSession[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query<Row>(
    `
    select c.id::text as id, c.scope, c.context_id, c.kind, c.status,
           c.created_by::text as created_by, c.created_at::text as created_at,
           c.ended_at::text as ended_at, coalesce(g.name, p.title, v.name) as group_title,
           cp.user_id::text as user_id, cp.state,
           cp.joined_at::text as joined_at,
           u.prenom, u.pseudo, u.avatar_color, u.avatar_url
      from public.calls c
      left join public.groups g on c.scope = 'group' and g.id::text = c.context_id
      left join public.conversations p on c.scope = 'prive' and p.id = c.context_id
      left join public.channels v on c.scope = 'vocal' and v.id::text = c.context_id
      join public.call_participants cp on cp.call_id = c.id
      join public.users u on u.id = cp.user_id
     where c.id = any($1::uuid[])
     order by c.created_at desc, u.prenom asc
    `,
    [ids],
  );

  const grouped = new Map<string, CallSession>();
  for (const row of rows) {
    let call = grouped.get(row.id);
    if (!call) {
      const others = rows.filter((item) => item.id === row.id && item.user_id !== viewerId);
      const title =
        row.scope !== "direct"
          ? row.group_title ?? "Appel de groupe"
          : others[0]?.prenom || others[0]?.pseudo || "Appel";
      call = {
        id: row.id,
        scope: row.scope,
        contextId: row.context_id,
        kind: row.kind,
        status: row.status,
        title,
        createdBy: row.created_by,
        createdAt: row.created_at,
        endedAt: row.ended_at,
        participants: [],
      };
      grouped.set(row.id, call);
    }
    call.participants.push({
      userId: row.user_id,
      name: row.prenom,
      pseudo: row.pseudo,
      avatarColor: row.avatar_color,
      avatarUrl: row.avatar_url,
      state: row.state,
      joinedAt: row.joined_at,
    });
  }
  return [...grouped.values()];
}

export async function participantOf(
  pool: SqlPool,
  callId: string,
  userId: string,
): Promise<boolean> {
  const result = await pool.query(
    `select 1 from public.call_participants where call_id = $1 and user_id = $2`,
    [callId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

let lastMaintenance = 0;

/**
 * Entretien opportuniste, au plus une fois par minute et par instance.
 *
 * La sonnerie est bornée à 90 s, les enveloppes SDP/ICE n'ont aucune valeur
 * passé quelques minutes, et les appels clos n'ont plus à être relus. Le
 * faire à chaque interrogation transformerait un simple état en quatre
 * écritures toutes les 1,5 s par participant.
 */
async function maintainCalls(pool: SqlPool): Promise<void> {
  if (Date.now() - lastMaintenance < 60_000) return;
  lastMaintenance = Date.now();
  await pool
    .query(
      `update public.calls
          set status = 'ended', ended_at = now()
        where status = 'ringing' and created_at < now() - interval '90 seconds'`,
    )
    .catch(() => undefined);
  await pool
    .query(`delete from public.call_signals where created_at < now() - interval '15 minutes'`)
    .catch(() => undefined);
  await pool
    .query(
      `delete from public.calls
        where status = 'ended' and ended_at < now() - interval '2 days'`,
    )
    .catch(() => undefined);
}

/** Termine les sonneries trop anciennes et renvoie les appels visibles. */
export async function callsForUser(pool: SqlPool, userId: string): Promise<CallSession[]> {
  await maintainCalls(pool);

  const { rows } = await pool.query<{ id: string }>(
    `
    select c.id::text as id
      from public.calls c
      join public.call_participants cp on cp.call_id = c.id
     where cp.user_id = $1
       and c.status in ('ringing', 'active')
       and c.created_at > now() - interval '3 minutes'
     order by c.created_at desc
     limit 8
    `,
    [userId],
  );
  return loadCalls(pool, rows.map((row) => row.id), userId);
}

export async function loadOne(
  pool: SqlPool,
  callId: string,
  userId: string,
): Promise<CallSession | null> {
  if (!(await participantOf(pool, callId, userId))) return null;
  const calls = await loadCalls(pool, [callId], userId);
  return calls[0] ?? null;
}

export type StartResult = { ok: true; call: CallSession } | { ok: false; error: string; status: number };

/** Crée un appel direct ou de groupe, avec des participants bornés. */
export async function startCall(
  pool: SqlPool,
  input: { userId: string; scope: CallScope; kind: CallKind; contextId: string },
): Promise<StartResult> {
  const { userId, scope, kind, contextId } = input;
  if (!isUuid(contextId)) {
    return { ok: false, error: "Destinataire invalide.", status: 400 };
  }

  if (scope === "vocal") return enterVoice(pool, { userId, kind, channelId: contextId });
  const participantIds: string[] = [];
  if (scope === "direct") {
    if (contextId === userId) {
      return { ok: false, error: "On ne s'appelle pas soi-même.", status: 400 };
    }
    const other = await pool.query(`select 1 from public.users where id = $1`, [contextId]);
    if ((other.rowCount ?? 0) === 0) {
      return { ok: false, error: "Compte introuvable.", status: 404 };
    }
    // Mêmes portes que pour écrire : un inconnu ou une personne bloquée ne fait pas sonner un téléphone.
    const { rows: [door] } = await pool.query<{ blocked: boolean; closed: boolean }>(
      `select exists (select 1 from public.user_blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)) as blocked,
              exists (select 1 from public.user_safety_settings where user_id = $2 and who_can_call = 'nobody') as closed`,
      [userId, contextId],
    );
    if (door?.blocked || !(await mayWrite(userId, contextId))) {
      return { ok: false, error: "Vous devez vous suivre tous les deux pour vous appeler.", status: 403 };
    }
    if (door?.closed) return { ok: false, error: "Cette personne ne prend pas d'appels sur DevNet.", status: 403 };
    participantIds.push(userId, contextId);
  } else if (scope === "prive") {
    const { rows: people } = await pool.query<{ user_id: string }>(
      `select m.user_id::text as user_id
         from public.conversation_members m join public.conversations c on c.id = m.conversation_id
         left join public.user_safety_settings s on s.user_id = m.user_id
        where m.conversation_id = $1 and c.kind = 'groupe' and (m.user_id = $2 or coalesce(s.who_can_call, 'contacts') <> 'nobody')
        order by (m.user_id = $2) desc, m.joined_at asc limit ${MAX_CALL_PARTICIPANTS}`,
      [contextId, userId],
    );
    if (people[0]?.user_id !== userId) return { ok: false, error: "Tu n'es pas dans ce groupe.", status: 403 };
    if (people.length < 2) return { ok: false, error: "Il n'y a personne à appeler dans ce groupe.", status: 409 };
    participantIds.push(...people.map((one) => one.user_id));
  } else {
    const membership = await pool.query(
      `select 1 from public.group_members where group_id = $1 and user_id = $2`,
      [contextId, userId],
    );
    if ((membership.rowCount ?? 0) === 0) {
      return { ok: false, error: "Tu n'es pas membre de ce groupe.", status: 403 };
    }
    const members = await pool.query<{ user_id: string }>(
      `select user_id::text as user_id from public.group_members
        where group_id = $1 order by joined_at asc limit 16`,
      [contextId],
    );
    for (const member of members.rows) participantIds.push(member.user_id);
    if (!participantIds.includes(userId)) participantIds.push(userId);
  }

  const client = await pool.connect();
  try {
    await client.query("begin");
    // Une seule sonnerie à la fois par contexte : l'ancienne est close.
    await client.query(
      `update public.calls set status = 'ended', ended_at = now()
        where status = 'ringing' and scope = $1 and context_id = $2`,
      [scope, contextId],
    );
    const created = await client.query<{ id: string }>(
      `insert into public.calls (scope, context_id, kind, created_by)
       values ($1, $2, $3, $4) returning id::text as id`,
      [scope, contextId, kind, userId],
    );
    const callId = created.rows[0].id;
    for (const participant of participantIds) {
      await client.query(
        `insert into public.call_participants (call_id, user_id, state)
         values ($1, $2, $3) on conflict do nothing`,
        [callId, participant, participant === userId ? "joined" : "invited"],
      );
    }
    await client.query(
      `update public.call_participants set joined_at = now()
        where call_id = $1 and user_id = $2`,
      [callId, userId],
    );
    await client.query("commit");
    const call = await loadOne(pool, callId, userId);
    if (!call) return { ok: false, error: "Appel introuvable après création.", status: 500 };
    return { ok: true, call };
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Entrer dans un canal vocal : on rejoint la salle ouverte, ou on l'ouvre.
 * Personne n'est appelé ; qui passe dans le salon voit qui y parle.
 */
async function enterVoice(pool: SqlPool, input: { userId: string; kind: CallKind; channelId: string }): Promise<StartResult> {
  const { userId, kind, channelId } = input;
  const { rows: [door] } = await pool.query<{ open: boolean }>(
    `select exists (select 1 from public.channels where id = $2 and kind = 'vocal') and public.user_sees_channel($1, $2) as open`,
    [userId, channelId],
  );
  if (!door?.open) return { ok: false, error: "Ce canal vocal ne t'est pas ouvert.", status: 403 };
  const client = await pool.connect();
  let callId = "";
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('vocal'), hashtext($1))", [channelId]);
    // Qui a fermé son ordinateur sans raccrocher ne garde pas sa place.
    await client.query(
      `update public.call_participants p set state = 'left', left_at = now()
         from public.calls c
        where c.id = p.call_id and c.scope = 'vocal' and c.context_id = $1 and c.status = 'active' and p.state = 'joined' and p.user_id <> $2
          and not exists (select 1 from public.user_presence s where s.user_id = p.user_id and s.seen_at > now() - interval '4 minutes')`,
      [channelId, userId],
    );
    const { rows: [room] } = await client.query<{ id: string; seats: number }>(
      `select c.id::text as id, (select count(*)::int from public.call_participants p where p.call_id = c.id and p.state = 'joined' and p.user_id <> $2) as seats
         from public.calls c where c.scope = 'vocal' and c.context_id = $1 and c.status = 'active' order by c.created_at desc limit 1`,
      [channelId, userId],
    );
    if (room && room.seats >= MAX_CALL_PARTICIPANTS) {
      await client.query("rollback");
      return { ok: false, error: `Ce canal est plein : ${MAX_CALL_PARTICIPANTS} personnes au plus.`, status: 409 };
    }
    if (room && room.seats > 0) callId = room.id;
    else {
      if (room) await client.query("update public.calls set status = 'ended', ended_at = now() where id = $1", [room.id]);
      const made = await client.query<{ id: string }>(
        `insert into public.calls (scope, context_id, kind, status, created_by) values ('vocal', $1, $2, 'active', $3) returning id::text as id`,
        [channelId, kind, userId],
      );
      callId = made.rows[0].id;
    }
    await client.query(
      `insert into public.call_participants (call_id, user_id, state, joined_at) values ($1, $2, 'joined', now())
         on conflict (call_id, user_id) do update set state = 'joined', joined_at = now(), left_at = null`,
      [callId, userId],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  const call = await loadOne(pool, callId, userId);
  return call ? { ok: true, call } : { ok: false, error: "Le canal vocal ne s'est pas ouvert, réessaie.", status: 500 };
}

export async function actOnCall(
  pool: SqlPool,
  callId: string,
  userId: string,
  action: "join" | "decline" | "leave" | "end",
): Promise<CallSession | null> {
  if (!(await participantOf(pool, callId, userId))) return null;
  const current = await pool.query<{ created_by: string; status: string; scope: string }>(
    `select created_by::text as created_by, status, scope from public.calls where id = $1`,
    [callId],
  );
  const call = current.rows[0];
  if (!call) return null;

  if (action === "join") {
    await pool.query(
      `update public.call_participants set state = 'joined', joined_at = coalesce(joined_at, now()), left_at = null
        where call_id = $1 and user_id = $2`,
      [callId, userId],
    );
    await pool.query(
      `update public.calls set status = 'active' where id = $1 and status = 'ringing'`,
      [callId],
    );
  } else if (action === "decline") {
    await pool.query(
      `update public.call_participants set state = 'declined', left_at = now()
        where call_id = $1 and user_id = $2`,
      [callId, userId],
    );
  } else if (action === "leave") {
    await pool.query(
      `update public.call_participants set state = 'left', left_at = now()
        where call_id = $1 and user_id = $2`,
      [callId, userId],
    );
  } else {
    if (call.scope === "vocal" || (call.scope !== "direct" && call.created_by !== userId)) {
      // Dans un groupe, raccrocher ne doit pas couper l'appel des autres.
      await pool.query(
        `update public.call_participants set state = 'left', left_at = now()
          where call_id = $1 and user_id = $2`,
        [callId, userId],
      );
    } else {
      await pool.query(
        `update public.calls set status = 'ended', ended_at = now(), ended_by = $2 where id = $1`,
        [callId, userId],
      );
      await pool.query(
        `update public.call_participants set state = 'left', left_at = now()
          where call_id = $1 and state = 'joined'`,
        [callId],
      );
    }
  }

  // Plus personne dans la salle : l'appel est terminé, même en groupe.
  const still = await pool.query<{ count: string }>(
    `select count(*)::text as count from public.call_participants
      where call_id = $1 and state = 'joined'`,
    [callId],
  );
  if (Number(still.rows[0]?.count ?? 0) === 0) {
    await pool.query(
      `update public.calls set status = 'ended', ended_at = coalesce(ended_at, now()) where id = $1`,
      [callId],
    );
  } else if (action === "decline" && call.scope === "direct") {
    await pool.query(
      `update public.calls set status = 'ended', ended_at = now(), ended_by = $2 where id = $1`,
      [callId, userId],
    );
  }

  return loadOne(pool, callId, userId);
}

/**
 * Plafond de participants d'une salle.
 *
 * Seize est le nombre que `startCall` retient pour un groupe. Le même
 * plafond s'applique à l'ajout en cours d'appel : au-delà, le maillage
 * pair-à-pair devient un coût que personne n'a demandé à payer.
 */
export const MAX_CALL_PARTICIPANTS = 16;

export type GuestResult =
  | { ok: true; call: CallSession }
  | { ok: false; error: string; status: number };

type CallHead = { created_by: string; status: string; scope: string };

/**
 * L'appelant peut-il administrer cette salle ?
 *
 * Le lanceur de l'appel, et lui seul, ajoute ou retire quelqu'un : c'est
 * la personne qui a réuni les autres, et un invité qui pourrait retirer
 * les autres ferait de chaque appel de groupe une négociation. Un
 * participant peut toujours se retirer lui-même — c'est `leave`.
 */
async function headOf(pool: SqlPool, callId: string): Promise<CallHead | null> {
  const { rows } = await pool.query<CallHead>(
    `select created_by::text as created_by, status, scope from public.calls where id = $1`,
    [callId],
  );
  return rows[0] ?? null;
}

/**
 * Invitation d'un participant par l'hôte, pendant que l'appel tourne.
 *
 * Un participant déjà passé par la salle (`left`, `declined`) est
 * réinvité plutôt que dupliqué : la clé primaire `(call_id, user_id)` le
 * voudrait, et le ramener est le geste attendu quand on le rappelle.
 */
export async function addGuest(
  pool: SqlPool,
  input: { callId: string; actorId: string; userId: string },
): Promise<GuestResult> {
  const { callId, actorId, userId } = input;
  if (!isUuid(userId)) return { ok: false, error: "Destinataire invalide.", status: 400 };
  if (userId === actorId) return { ok: false, error: "Tu es déjà dans l'appel.", status: 400 };

  const head = await headOf(pool, callId);
  if (!head) return { ok: false, error: "Appel introuvable.", status: 404 };
  if (head.status === "ended") return { ok: false, error: "Cet appel est terminé.", status: 409 };
  if (!(await participantOf(pool, callId, actorId))) {
    return { ok: false, error: "Tu ne participes pas à cet appel.", status: 403 };
  }
  if (head.created_by !== actorId) {
    return {
      ok: false,
      error: "Seul le lanceur de l'appel peut ajouter quelqu'un.",
      status: 403,
    };
  }

  const known = await pool.query(`select 1 from public.users where id = $1`, [userId]);
  if ((known.rowCount ?? 0) === 0) {
    return { ok: false, error: "Compte introuvable.", status: 404 };
  }

  const seats = await pool.query<{ count: string }>(
    `select count(*)::text as count from public.call_participants
      where call_id = $1 and state in ('invited', 'joined')`,
    [callId],
  );
  const taken = Number(seats.rows[0]?.count ?? 0);
  const already = await participantOf(pool, callId, userId);
  if (!already && taken >= MAX_CALL_PARTICIPANTS) {
    return {
      ok: false,
      error: `Un appel tient ${MAX_CALL_PARTICIPANTS} personnes au plus.`,
      status: 409,
    };
  }

  await pool.query(
    `insert into public.call_participants (call_id, user_id, state, added_by)
     values ($1, $2, 'invited', $3)
     on conflict (call_id, user_id) do update
       set state = 'invited', joined_at = null, left_at = null,
           added_by = excluded.added_by, added_at = now()`,
    [callId, userId, actorId],
  );

  const call = await loadOne(pool, callId, actorId);
  if (!call) return { ok: false, error: "Appel introuvable.", status: 404 };
  return { ok: true, call };
}

/**
 * Retrait d'un participant : par l'hôte, ou par soi-même.
 *
 * La ligne est **supprimée**, pas marquée partie. Un retrait doit être
 * définitif du point de vue de la personne retirée : son client interroge
 * l'appel, reçoit 404 et raccroche. Laisser une ligne `left` lui
 * permettrait de revenir par un simple `join` — ce n'est pas un retrait.
 *
 * Les enveloppes SDP/ICE déjà adressées à cette personne partent avec
 * elle : les rejouer plus tard n'aurait aucun sens, et la table est de
 * toute façon purgée après quinze minutes.
 */
export async function removeGuest(
  pool: SqlPool,
  input: { callId: string; actorId: string; userId: string },
): Promise<GuestResult> {
  const { callId, actorId, userId } = input;
  if (!isUuid(userId)) return { ok: false, error: "Participant invalide.", status: 400 };
  if (userId === actorId) {
    return {
      ok: false,
      error: "Pour sortir toi-même, utilise « quitter l'appel ».",
      status: 400,
    };
  }

  const head = await headOf(pool, callId);
  if (!head) return { ok: false, error: "Appel introuvable.", status: 404 };
  if (!(await participantOf(pool, callId, actorId))) {
    return { ok: false, error: "Tu ne participes pas à cet appel.", status: 403 };
  }
  if (head.created_by !== actorId) {
    return {
      ok: false,
      error: "Seul le lanceur de l'appel peut retirer quelqu'un.",
      status: 403,
    };
  }
  if (!(await participantOf(pool, callId, userId))) {
    return { ok: false, error: "Cette personne n'est pas dans l'appel.", status: 404 };
  }

  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      `delete from public.call_participants where call_id = $1 and user_id = $2`,
      [callId, userId],
    );
    await client.query(
      `delete from public.call_signals
        where call_id = $1 and (from_user = $2 or to_user = $2)`,
      [callId, userId],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  // Plus personne dans la salle après ce retrait : l'appel se ferme.
  const still = await pool.query<{ count: string }>(
    `select count(*)::text as count from public.call_participants
      where call_id = $1 and state = 'joined'`,
    [callId],
  );
  if (Number(still.rows[0]?.count ?? 0) === 0) {
    await pool.query(
      `update public.calls set status = 'ended', ended_at = coalesce(ended_at, now())
        where id = $1`,
      [callId],
    );
  }

  const call = await loadOne(pool, callId, actorId);
  if (!call) return { ok: false, error: "Appel introuvable.", status: 404 };
  return { ok: true, call };
}

export async function appendSignal(
  pool: SqlPool,
  input: {
    callId: string;
    from: string;
    to: string;
    kind: SignalKind;
    payload: unknown;
  },
): Promise<boolean> {
  if (input.from === input.to) return false;
  const both = await pool.query(
    `select count(*)::int as count from public.call_participants
      where call_id = $1 and user_id = any($2::uuid[])`,
    [input.callId, [input.from, input.to]],
  );
  if (Number((both.rows[0] as { count?: number } | undefined)?.count ?? 0) !== 2) return false;
  await pool.query(
    `insert into public.call_signals (call_id, from_user, to_user, kind, payload)
     values ($1, $2, $3, $4, $5::jsonb)`,
    [input.callId, input.from, input.to, input.kind, JSON.stringify(input.payload ?? {})],
  );
  return true;
}

export async function signalsFor(
  pool: SqlPool,
  callId: string,
  userId: string,
  since: number,
): Promise<CallSignal[]> {
  if (!(await participantOf(pool, callId, userId))) return [];
  const { rows } = await pool.query<{
    id: string;
    from_user: string;
    to_user: string;
    kind: SignalKind;
    payload: unknown;
    created_at: string;
  }>(
    `select id::text as id, from_user::text as from_user, to_user::text as to_user,
            kind, payload, created_at::text as created_at
       from public.call_signals
      where call_id = $1 and to_user = $2 and id > $3
      order by id asc limit 200`,
    [callId, userId, since],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    from: row.from_user,
    to: row.to_user,
    kind: row.kind,
    payload: row.payload,
    at: row.created_at,
  }));
}
