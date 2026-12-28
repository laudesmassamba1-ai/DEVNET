/**
 * Ranger dans DevNet ce que Shift180 sait d'un membre.
 *
 * Tout passe en une transaction, sous l'identité du membre : soit tout
 * l'avancement arrive, soit rien. Un jour déjà validé ici garde sa date, et les
 * points cochés des deux côtés s'additionnent : relire ne retire jamais rien.
 */
import type { Remote } from "@/lib/shift180/account";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

export type Linked = {
  linkedAt: string;
  syncedAt: string | null;
  count: number | null;
  current: number | null;
  streak: number | null;
  updatedAt: string | null;
  via: "code" | "enflesh";
};

export async function keepRemote(me: string, remote: Remote, via: Linked["via"]): Promise<number> {
  const days = [...new Set([...Object.keys(remote.done), ...Object.keys(remote.checks)].map(Number))];
  return withUser(me, async (query) => {
    const [before] = await query<{ n: number }>("select count(*)::int as n from public.shift180_days where user_id = $1 and done_at is not null", [me]);
    if (days.length) {
      await query(
        `insert into public.shift180_days as d (user_id, day_number, checks, done_at, updated_at)
         select $1, x.day, x.checks, x.done_at, now()
           from jsonb_to_recordset($2::jsonb) as x(day smallint, checks smallint[], done_at timestamptz)
         on conflict (user_id, day_number) do update
            set checks = (select coalesce(array_agg(c order by c), '{}') from (select distinct unnest(d.checks || excluded.checks) as c limit 40) t),
                done_at = coalesce(d.done_at, excluded.done_at),
                updated_at = now()`,
        [me, JSON.stringify(days.map((day) => ({ day, checks: remote.checks[day] ?? [], done_at: remote.done[day] ?? null })))],
      );
      await query(
        `insert into public.shift180_courses (user_id, month_number)
         select $1, m from unnest($2::smallint[]) as m on conflict do nothing`,
        [me, [...new Set(days.map((day) => Math.floor((day - 1) / 30) + 1))]],
      );
    }
    await query(
      `insert into public.shift180_accounts as a (user_id, linked_at, synced_at, done_count, current_day, streak, remote_at, via)
       values ($1, now(), now(), $2, $3, $4, $5, $6)
       on conflict (user_id) do update set synced_at = now(), done_count = excluded.done_count, current_day = excluded.current_day,
         streak = excluded.streak, remote_at = excluded.remote_at, via = excluded.via`,
      [me, remote.count, remote.current, remote.streak, remote.updatedAt, via],
    );
    const [after] = await query<{ n: number }>("select count(*)::int as n from public.shift180_days where user_id = $1 and done_at is not null", [me]);
    return after.n - before.n;
  });
}

/** La liaison existe, mais Shift180 n'a pas répondu : on la garde, sans rien inventer. */
export async function keepLink(me: string): Promise<void> {
  await withUser(me, (query) => query("insert into public.shift180_accounts (user_id) values ($1) on conflict do nothing", [me]));
}

export async function forgetLink(me: string): Promise<void> {
  await withUser(me, (query) => query("delete from public.shift180_accounts where user_id = $1", [me]));
}

export async function readLink(me: string): Promise<Linked | null> {
  const [row] = await withUser(me, (query) =>
    query<{ linked_at: Date; synced_at: Date | null; done_count: number | null; current_day: number | null; streak: number | null; remote_at: Date | null; via: Linked["via"] }>(
      "select linked_at, synced_at, done_count, current_day, streak, remote_at, via from public.shift180_accounts where user_id = $1",
      [me],
    ),
  );
  if (!row) return null;
  const iso = (value: Date | null) => (value ? new Date(value).toISOString() : null);
  return { linkedAt: iso(row.linked_at)!, syncedAt: iso(row.synced_at), count: row.done_count, current: row.current_day, streak: row.streak, updatedAt: iso(row.remote_at), via: row.via };
}
