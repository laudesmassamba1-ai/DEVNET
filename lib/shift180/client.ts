/** Ce que l'écran lit et écrit : les cours sont des fichiers, le reste est en base. */
import { api } from "@/lib/api/client";
import type { DayProgress, Shift180Day } from "@/lib/shift180/course";
import { fetchProgramme, type Chapter } from "@/lib/shift180/lesson";
import type { Linked } from "@/lib/shift180/sync";

export type Catalog = { kind: "ok"; days: Shift180Day[]; chapters: Chapter[] } | { kind: "offline" };

export async function fetchCatalog(): Promise<Catalog> {
  const programme = await fetchProgramme();
  return programme ? { kind: "ok", ...programme } : { kind: "offline" };
}

export type Mine = { months: number[]; progress: DayProgress[]; chapters: number[]; /** Mon compte Shift180, tel qu'il a répondu la dernière fois. */ linked: Linked | null; /** Les exercices réussis. */ passed: number[] };

type AccountRow = { linked_at: string; synced_at: string | null; done_count: number | null; current_day: number | null; streak: number | null; remote_at: string | null; via: Linked["via"] };
const linkOf = (row: AccountRow | undefined): Linked | null =>
  row ? { linkedAt: row.linked_at, syncedAt: row.synced_at, count: row.done_count, current: row.current_day, streak: row.streak, updatedAt: row.remote_at, via: row.via } : null;

/** Mes cours et mon avancement ; `null` si la lecture a échoué. */
export async function fetchMine(me: string): Promise<Mine | null> {
  const [courses, days, chapters, account, exercises] = await Promise.all([
    api.from("shift180_courses").select("month_number, started_at").eq("user_id", me).order("month_number", { ascending: true }),
    api.from("shift180_days").select("day_number, checks, done_at").eq("user_id", me).order("day_number", { ascending: true }),
    api.from("shift180_chapters").select("chapter_number").eq("user_id", me),
    api.from("shift180_accounts").select("linked_at, synced_at, done_count, current_day, streak, remote_at, via").eq("user_id", me),
    api.from("shift180_exercises").select("day_number").eq("user_id", me),
  ]);
  if (courses.error || days.error) return null;
  return {
    months: ((courses.data ?? []) as { month_number: number }[]).map((row) => row.month_number),
    progress: ((days.data ?? []) as DayProgress[]).map((row) => ({ ...row, checks: row.checks ?? [] })),
    chapters: ((chapters.data ?? []) as { chapter_number: number }[]).map((row) => row.chapter_number),
    linked: linkOf(((account.data ?? []) as AccountRow[])[0]),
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

export type LinkAnswer =
  | { ok: true; account: Linked | null; brought: number; /** Relié, mais Shift180 n'a pas rendu l'avancement. */ unread: boolean }
  | { ok: false; why: "code" | "enflesh" | "slow" | "session" | "refused" | "down" };

/** Échange le code (`code`), ou relit un compte déjà relié (`null`). Le serveur range tout. */
export async function askAccount(code: string | null): Promise<LinkAnswer> {
  try {
    const response = await fetch("/api/shift180/account", code === null ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
    const body = (await response.json().catch(() => null)) as { account?: Linked | null; brought?: number; unread?: boolean } | null;
    if (response.ok) return { ok: true, account: body?.account ?? null, brought: body?.brought ?? 0, unread: body?.unread ?? false };
    const why = ({ 400: "code", 401: "session", 403: "refused", 409: "enflesh", 429: "slow" } as const)[response.status as 400];
    return { ok: false, why: why ?? "down" };
  } catch {
    return { ok: false, why: "down" };
  }
}

/** DevNet peut-il ouvrir Enflesh Account ? Tant qu'Enflesh n'a pas enregistré DevNet, non. */
export async function enfleshOpen(): Promise<boolean> {
  return fetch("/api/shift180/account?etat=1", { cache: "no-store" })
    .then(async (response) => response.ok && ((await response.json()) as { enflesh?: boolean }).enflesh === true)
    .catch(() => false);
}

/** Part chez Enflesh Account ; le code éventuel est échangé au retour. */
export async function startEnflesh(ticket: string | null): Promise<boolean> {
  const response = await fetch("/api/enflesh/authorize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticket, next: "/shift180" }) }).catch(() => null);
  const url = response?.ok ? ((await response.json().catch(() => null)) as { url?: string } | null)?.url : null;
  if (!url) return false;
  window.location.assign(url);
  return true;
}

let lastSync = 0;
/** Au retour sur les cours, on relit Shift180 sans que le membre le demande, une fois toutes les trois minutes. */
export async function syncQuietly(): Promise<number> {
  if (Date.now() - lastSync < 3 * 60_000) return 0;
  lastSync = Date.now();
  const answer = await askAccount(null);
  return answer.ok ? answer.brought : 0;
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
