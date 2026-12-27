/** Ce que l'écran lit et écrit : les cours sont des fichiers, le reste est en base. */
import { api } from "@/lib/api/client";
import type { DayProgress, Shift180Day } from "@/lib/shift180/course";
import { fetchProgramme, type Chapter } from "@/lib/shift180/lesson";

export type Catalog = { kind: "ok"; days: Shift180Day[]; chapters: Chapter[] } | { kind: "offline" };

export async function fetchCatalog(): Promise<Catalog> {
  const programme = await fetchProgramme();
  return programme ? { kind: "ok", ...programme } : { kind: "offline" };
}

export type Mine = { months: number[]; progress: DayProgress[]; chapters: number[]; linked: boolean; /** Les exercices réussis. */ passed: number[] };

/** Mes cours et mon avancement ; `null` si la lecture a échoué. */
export async function fetchMine(me: string): Promise<Mine | null> {
  const [courses, days, chapters, account, exercises] = await Promise.all([
    api.from("shift180_courses").select("month_number, started_at").eq("user_id", me).order("month_number", { ascending: true }),
    api.from("shift180_days").select("day_number, checks, done_at").eq("user_id", me).order("day_number", { ascending: true }),
    api.from("shift180_chapters").select("chapter_number").eq("user_id", me),
    api.from("shift180_accounts").select("linked_at").eq("user_id", me),
    api.from("shift180_exercises").select("day_number").eq("user_id", me),
  ]);
  if (courses.error || days.error) return null;
  return {
    months: ((courses.data ?? []) as { month_number: number }[]).map((row) => row.month_number),
    progress: ((days.data ?? []) as DayProgress[]).map((row) => ({ ...row, checks: row.checks ?? [] })),
    chapters: ((chapters.data ?? []) as { chapter_number: number }[]).map((row) => row.chapter_number),
    linked: (account.data ?? []).length > 0,
    passed: ((exercises.data ?? []) as { day_number: number }[]).map((row) => row.day_number),
  };
}

export async function followMonth(me: string, month: number): Promise<boolean> {
  const { error } = await api.from("shift180_courses").insert({ user_id: me, month_number: month });
  return !error || /duplicate|23505/i.test(error.message);
}

export async function leaveMonth(me: string, month: number): Promise<boolean> {
  const { error } = await api.from("shift180_courses").delete().eq("user_id", me).eq("month_number", month);
  return !error;
}

export async function saveDay(me: string, row: DayProgress): Promise<boolean> {
  const { error } = await api
    .from("shift180_days")
    .upsert(
      { user_id: me, day_number: row.day_number, checks: row.checks, done_at: row.done_at, updated_at: new Date().toISOString() },
      { onConflict: "user_id,day_number" },
    );
  return !error;
}

/** Garde l'exercice réussi et le code qui l'a résolu. */
export async function savePass(me: string, day: number, code: string): Promise<boolean> {
  const { error } = await api
    .from("shift180_exercises")
    .upsert({ user_id: me, day_number: day, passed_at: new Date().toISOString(), code: code.slice(0, 40_000) }, { onConflict: "user_id,day_number" });
  return !error;
}

/** Le code qui a réussi, pour le retrouver sur un autre appareil. */
export async function readPass(me: string, day: number): Promise<string | null> {
  const { data } = await api.from("shift180_exercises").select("code").eq("user_id", me).eq("day_number", day);
  return ((data ?? []) as { code: string }[])[0]?.code ?? null;
}

export async function saveChapter(me: string, chapter: number, done: boolean): Promise<boolean> {
  const { error } = done
    ? await api.from("shift180_chapters").upsert({ user_id: me, chapter_number: chapter, done_at: new Date().toISOString() }, { onConflict: "user_id,chapter_number" })
    : await api.from("shift180_chapters").delete().eq("user_id", me).eq("chapter_number", chapter);
  return !error;
}

export type LinkAnswer = { ok: true; done: Record<string, string> } | { ok: false; why: "code" | "slow" | "session" | "refused" | "down" };

/** Échange le code (`code`), ou relit un compte déjà relié (`null`). */
export async function askAccount(code: string | null): Promise<LinkAnswer> {
  try {
    const response = await fetch("/api/shift180/account", code === null ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
    const body = (await response.json().catch(() => null)) as { done?: Record<string, string> } | null;
    if (response.ok) return { ok: true, done: body?.done ?? {} };
    const why = ({ 400: "code", 401: "session", 403: "refused", 429: "slow" } as const)[response.status as 400];
    return { ok: false, why: why ?? "down" };
  } catch {
    return { ok: false, why: "down" };
  }
}

/** Reprend les jours validés sur Shift180, sans toucher à ceux d'ici. */
export async function bringDays(me: string, mine: Mine, done: Record<string, string>): Promise<number> {
  const here = new Set(mine.progress.filter((row) => row.done_at).map((row) => row.day_number));
  const fresh = Object.entries(done).map(([day, at]) => ({ day: Number(day), at })).filter((one) => !here.has(one.day));
  const kept = await Promise.all(
    fresh.map(({ day, at }) => saveDay(me, { day_number: day, checks: mine.progress.find((row) => row.day_number === day)?.checks ?? [], done_at: at })),
  );
  const months = new Set(fresh.map((one) => Math.floor((one.day - 1) / 30) + 1));
  await Promise.all([...months].filter((one) => !mine.months.includes(one)).map((one) => followMonth(me, one)));
  return kept.filter(Boolean).length;
}

export async function markLinked(me: string, linked: boolean): Promise<boolean> {
  const { error } = linked
    ? await api.from("shift180_accounts").upsert({ user_id: me, linked_at: new Date().toISOString() }, { onConflict: "user_id" })
    : await api.from("shift180_accounts").delete().eq("user_id", me);
  return !error;
}

export async function dropAccount(): Promise<boolean> {
  return fetch("/api/shift180/account", { method: "DELETE" }).then((response) => response.ok, () => false);
}

/** Renvoie un jour à Shift180. Sans effet tant qu'Enflesh n'a pas ouvert l'écriture. */
export function echoDay(day: number, completed: boolean): void {
  void fetch("/api/shift180/account", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ day, completed }) }).catch(() => undefined);
}

export async function publish(me: string, text: string): Promise<boolean> {
  const { error } = await api.from("posts").insert({ author_id: me, text, has_code: false, code: "", lang: "" });
  return !error;
}
