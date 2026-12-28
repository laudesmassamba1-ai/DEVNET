/**
 * « Quoi de neuf depuis ce point ? », côté serveur.
 *
 * Quand rien n'a bougé, tout tient en une seule requête, sans transaction et
 * sans lire une seule publication. Quand quelque chose a bougé, les lignes
 * concernées sont relues avec l'identité du membre : le journal dit *où*
 * regarder, les règles de la base disent toujours *ce qu'on peut voir*.
 */
import { openProtectedRow } from "@/lib/security/fields";
import { loadRestSchema } from "@/lib/rest/schema";
import { activeTarget, getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { withUser, type UserQuery } from "@/platform/infrastructure/postgres/with-user";
import { NEVER_GIVEN, WATCHED, parseWatch, type NewsEvent, type NewsReply, type NewsRequest, type Watch } from "./watched";

/** Le journal garde vingt-quatre heures ; on s'arrête avant sa purge. */
const REACH_MS = 20 * 3_600_000;
/** Un message arrivé pendant l'ouverture de la conversation ne se perd pas. */
const OVERLAP_MS = 20_000;
const MAX_EVENTS = 200;
const MAX_MISSED = 60;

type Row = Record<string, unknown>;
interface Point { xid: string; at: number }
interface Raw { i: number; tbl: string; key: Row; n: number; ins: boolean; del: boolean }

/**
 * Le point porte la base qui l'a donné : après une bascule sur la secours, les
 * numéros de transaction n'ont plus rien à voir.
 */
export function readPoint(text: string | null, target: string, now = Date.now()): Point | null {
  const found = /^(primary|standby)\.(\d{1,20})\.(\d{13})$/.exec(text ?? "");
  if (!found || found[1] !== target) return null;
  const at = Number(found[3]);
  return at > now + 60_000 ? null : { xid: found[2], at };
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

async function columnsOf(table: string): Promise<string> {
  const give = WATCHED[table].give;
  if (give) return give.map((name) => `b.${quote(name)}`).join(", ");
  const known = (await loadRestSchema()).tables.get(table);
  if (!known) throw new Error(`table inconnue : ${table}`);
  return [...known.columns.values()]
    .filter((column) => column.readable && !NEVER_GIVEN.has(column.name))
    .map((column) => `b.${quote(column.name)}`)
    .join(", ");
}

const keyText = (table: string, row: Row) => WATCHED[table].keys.map((name) => String(row[name])).join("|");

/** Les lignes changées que ce membre a le droit de voir, rangées par clé. */
async function visibleRows(query: UserQuery, table: string, keys: Row[]): Promise<Map<string, Row>> {
  const names = WATCHED[table].keys;
  const picked = [...new Set([...names.map((name) => `b.${quote(name)}`), ...(await columnsOf(table)).split(", ")])].join(", ");
  const rows = await query<Row>(
    `select ${picked}
       from jsonb_populate_recordset(null::public.${quote(table)}, $1::jsonb) k
       join public.${quote(table)} b on ${names.map((name) => `b.${quote(name)} = k.${quote(name)}`).join(" and ")}`,
    [JSON.stringify(keys)],
  );
  const opened = await Promise.all(rows.map((row) => openProtectedRow(table, row)));
  return new Map(opened.map((row) => [keyText(table, row), row]));
}

/** Retour après une longue absence : le journal ne suffit plus, on relit les dernières lignes. */
async function missedRows(query: UserQuery, watch: Watch, since: number): Promise<Row[]> {
  const where = watch.column ? `and b.${quote(watch.column)}::text = $2` : "";
  const rows = await query<Row>(
    `select ${await columnsOf(watch.table)}
       from public.${quote(watch.table)} b
      where b.created_at > to_timestamp($1 / 1000.0) ${where}
      order by b.created_at desc
      limit ${MAX_MISSED}`,
    watch.column ? [since, watch.scope] : [since],
  );
  return Promise.all(rows.reverse().map((row) => openProtectedRow(watch.table, row)));
}

export async function readNews(userId: string, asked: NewsRequest["w"], now = Date.now()): Promise<Omit<NewsReply, "line">> {
  const target = activeTarget();
  const watches = asked.map(([table, filter]) => parseWatch(table, filter));
  const points = asked.map(([, , since]) => readPoint(since, target, now));

  const live: { i: number; table: string; scope: string | null; xid: string }[] = [];
  const missed: { i: number; watch: Watch; since: number }[] = [];
  watches.forEach((watch, i) => {
    if (!watch) return;
    // Ses propres conversations seulement : le cadre est l'identité.
    if (watch.column === "participants" && watch.scope !== userId) return;
    const point = points[i];
    if (point && now - point.at < REACH_MS) {
      live.push({ i, table: watch.table, scope: watch.scope, xid: point.xid });
    } else if (asked[i][2] && WATCHED[watch.table].give === null) {
      const at = Number(/\.(\d{13})$/.exec(asked[i][2] ?? "")?.[1]);
      if (Number.isFinite(at) && at <= now) missed.push({ i, watch, since: at });
    } else if (!asked[i][2] && watch.column && watch.column === WATCHED[watch.table].replays) {
      missed.push({ i, watch, since: now - OVERLAP_MS });
    }
  });

  const { rows: [head] } = await getPostgresPool().query<{ point: string; events: Raw[]; bell: string; ring: string | null }>(
    `with w as (
       select * from unnest($2::int[], $3::text[], $4::text[], $5::text[]) as t(i, tbl, scope, since)
     )
     select pg_snapshot_xmin(pg_current_snapshot())::text as point,
            (select coalesce(json_agg(e order by e.n), '[]'::json) from (
               select w.i, l.tbl, l.row_key as key, max(l.id)::float8 as n,
                      bool_or(l.op = 'I') as ins, bool_or(l.op = 'D') as del
                 from w join public.change_log l
                   on l.xid >= w.since::xid8 and l.tbl = w.tbl and (w.scope is null or w.scope = any (l.scopes))
                group by w.i, l.tbl, l.row_key
                order by n desc
                limit ${MAX_EVENTS}) e) as events,
            (select count(*) || ':' || coalesce(extract(epoch from max(created_at))::text, '')
               from public.notifications where recipient_id = $1::uuid and read_at is null) as bell,
            (select c.id::text
               from public.call_participants p join public.calls c on c.id = p.call_id
              where p.user_id = $1::uuid and p.state = 'invited' and c.status = 'ringing'
                and c.created_by <> $1::uuid and c.created_at > now() - interval '90 seconds'
              order by c.created_at desc limit 1) as ring`,
    [userId, live.map((one) => one.i), live.map((one) => one.table), live.map((one) => one.scope), live.map((one) => one.xid)],
  );

  const reply = { c: `${target}.${head.point}.${now}`, e: [] as NewsEvent[], bell: head.bell, ring: head.ring };
  if (head.events.length === 0 && missed.length === 0) return reply;

  await withUser(userId, async (query) => {
    const byTable = new Map<string, Map<string, Row>>();
    for (const { tbl, key } of head.events) {
      const keys = byTable.get(tbl) ?? new Map<string, Row>();
      keys.set(keyText(tbl, key), key);
      byTable.set(tbl, keys);
    }
    const seen = new Map<string, Map<string, Row>>();
    for (const [table, keys] of byTable) seen.set(table, await visibleRows(query, table, [...keys.values()]));

    const readable = new Map<number, boolean>();
    const mayKnow = async (i: number): Promise<boolean> => {
      const watch = watches[i];
      if (!watch?.column) return true;
      const known = readable.get(i);
      if (known !== undefined) return known;
      const check = WATCHED[watch.table].scopes[watch.column];
      const ok = !check || (await query<{ ok: boolean }>(check, [watch.scope]))[0]?.ok === true;
      readable.set(i, ok);
      return ok;
    };

    for (const { i, watch, since } of missed) {
      for (const row of await missedRows(query, watch, since)) reply.e.push([i, "INSERT", 0, row, {}]);
    }
    for (const { i, tbl, key, n, ins, del } of head.events) {
      const row = seen.get(tbl)?.get(keyText(tbl, key));
      if (row) reply.e.push([i, ins ? "INSERT" : "UPDATE", n, row, {}]);
      // Même si l'arrivée est dans la même lecture : elle a pu être montrée au
      // tour d'avant. Effacer une ligne jamais reçue ne fait rien à l'écran.
      // Une conversation qui a bougé et qu'on ne lit plus : on vient d'en être retiré.
      else if ((del || tbl === "conversations") && (await mayKnow(i))) reply.e.push([i, "DELETE", n, {}, watches[i]?.column ? key : {}]);
    }
  });
  return reply;
}

export async function purgeChangeLog(): Promise<number> {
  const { rows } = await getPostgresPool().query<{ gone: number }>("select public.purge_change_log() as gone");
  return rows[0]?.gone ?? 0;
}
