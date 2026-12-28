/** Messages, côté serveur : recherche, passage du membre, ménage des messages éphémères. */
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { withUser } from "@/platform/infrastructure/postgres/with-user";
import { messagePreview } from "@/lib/message-preview";
import { openProtectedRows, sealProtectedValue } from "@/lib/security/fields";
import { fold } from "@/lib/fold";

export async function purgeExpiredMessages(): Promise<number> {
  const { rows } = await getPostgresPool().query<{ gone: number }>("select public.purge_private_messages() as gone");
  return Number(rows[0]?.gone ?? 0);
}

/** L'aperçu de la liste : le texte est chiffré, la base ne peut pas le recopier elle-même. */
export async function noteLastMessage(authorId: string, rows: Record<string, unknown>[]): Promise<void> {
  const last = rows[rows.length - 1];
  if (typeof last?.id !== "string") return;
  try {
    await getPostgresPool().query(
      `update public.conversations c set last_message = $2 from public.direct_messages d
        where d.id::text = $1 and d.author_id = $3::uuid and d.deleted_at is null and c.id = d.conversation_id and c.last_id = d.id`,
      [last.id, await sealProtectedValue(messagePreview(last as Parameters<typeof messagePreview>[0]).slice(0, 300)), authorId],
    );
  } catch (error) {
    console.error("[messages] aperçu", error instanceof Error ? error.message : String(error));
  }
}

/** Une écriture par minute et par membre, au plus. */
const SEEN_EVERY_MS = 55_000;
const lastSeen = new Map<string, number>();
export async function noteSeen(userId: string, now = Date.now()): Promise<void> {
  if (now - (lastSeen.get(userId) ?? 0) < SEEN_EVERY_MS) return;
  if (lastSeen.size > 5_000) lastSeen.clear();
  lastSeen.set(userId, now);
  await getPostgresPool().query(
    `insert into public.user_presence (user_id, seen_at) values ($1, now())
     on conflict (user_id) do update set seen_at = now()`,
    [userId],
  ).catch(() => undefined);
}

export type SearchHit = {
  id: string; place: string; channel: string | null; thread: string | null; author_id: string; author_name: string; text: string; media_type: string; media_name: string; created_at: string;
};
export type SearchPage = { hits: SearchHit[]; next: string | null };

const BATCH = 500;
const MAX_BATCHES = 4;
const MAX_HITS = 30;

/**
 * Cherche un mot dans les messages que ce membre peut lire.
 *
 * Le texte est chiffré en base : on lit par paquets, du plus récent au plus
 * ancien, et on compare ici. `next` permet de continuer plus loin.
 */
export async function searchMessages(
  userId: string,
  ask: { words: string; where: "prive" | "salon"; place: string | null; before: string | null },
): Promise<SearchPage> {
  const needles = fold(ask.words).split(/\s+/).filter(Boolean).slice(0, 6);
  if (needles.length === 0) return { hits: [], next: null };
  const from = ask.where === "prive"
    ? `select id, conversation_id as place, null as channel, null as thread, author_id, author_name, text, media_type, media_name, created_at
         from public.direct_messages
        where ($1::text is null or conversation_id = $1) and event = '' and deleted_at is null and created_at < $2 order by created_at desc limit ${BATCH}`
    : `select id, group_id::text as place, channel_id::text as channel, thread_id::text as thread, author_id, author_name, text, media_type, media_name, created_at
         from public.group_messages
        where ($1::text is null or group_id::text = $1) and event = '' and created_at < $2 order by created_at desc limit ${BATCH}`;
  const table = ask.where === "prive" ? "direct_messages" : "group_messages";
  return withUser(userId, async (query) => {
    const hits: SearchHit[] = [];
    let before = ask.before ?? new Date(Date.now() + 60_000).toISOString();
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const rows = await query<Record<string, unknown>>(from, [ask.place, before]);
      for (const open of await openProtectedRows(table, rows)) {
        const at = new Date(open.created_at as string | Date).toISOString();
        before = at;
        const text = fold(`${open.text ?? ""} ${open.media_name ?? ""}`);
        if (!needles.every((one) => text.includes(one))) continue;
        hits.push({ ...open, created_at: at } as SearchHit);
        if (hits.length >= MAX_HITS) return { hits, next: before };
      }
      if (rows.length < BATCH) return { hits, next: null };
    }
    return { hits, next: before };
  });
}
