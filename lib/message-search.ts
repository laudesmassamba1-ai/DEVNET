/** Recherche dans les messages, côté écran. */
import { api, usingDemoData } from "@/lib/api/client";
import type { SearchHit, SearchPage } from "@/lib/messages-server";
import { fold } from "@/lib/fold";

export type { SearchHit, SearchPage };
export type SearchAsk = { words: string; where: "prive" | "salon"; place?: string | null; before?: string | null };

export async function searchMessages(ask: SearchAsk): Promise<SearchPage & { error?: string }> {
  if (usingDemoData()) return demoSearch(ask);
  const response = await fetch("/api/messages/recherche", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ask),
  }).catch(() => null);
  const body = (await response?.json().catch(() => null)) as (SearchPage & { error?: string }) | null;
  if (!response?.ok || !body) return { hits: [], next: null, error: body?.error ?? "La recherche n'a pas marché, réessaie." };
  return body;
}

async function demoSearch({ words, where, place }: SearchAsk): Promise<SearchPage> {
  const [table, column] = where === "prive" ? ["direct_messages", "conversation_id"] : ["group_messages", "group_id"];
  let query = api.from(table).select("*").order("created_at", { ascending: false }).limit(500);
  if (place) query = query.eq(column, place);
  const { data } = await query;
  const needles = fold(words).split(/\s+/).filter(Boolean);
  const hits = ((data as Record<string, unknown>[] | null) ?? [])
    .filter((row) => !row.event && !row.deleted_at && needles.every((one) => fold(`${row.text ?? ""} ${row.media_name ?? ""}`).includes(one)))
    .slice(0, 30)
    .map((row) => ({ ...row, place: row[column], channel: row.channel_id ?? null, thread: row.thread_id ?? null }) as unknown as SearchHit);
  return { hits, next: null };
}

/** Le passage à montrer autour du mot trouvé. */
export function excerpt(text: string, words: string, around = 34): { before: string; hit: string; after: string } {
  const flat = text.replace(/\s+/g, " ").trim();
  const needle = fold(words).split(/\s+/).filter(Boolean)[0] ?? "";
  // La forme repliée garde un caractère par caractère : les places concordent.
  const at = needle ? fold(flat).indexOf(needle) : -1;
  if (at < 0) return { before: flat.slice(0, 90), hit: "", after: "" };
  const start = Math.max(0, at - around);
  return {
    before: `${start > 0 ? "…" : ""}${flat.slice(start, at)}`,
    hit: flat.slice(at, at + needle.length),
    after: flat.slice(at + needle.length, at + needle.length + 70),
  };
}
