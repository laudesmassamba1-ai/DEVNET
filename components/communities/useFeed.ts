"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { fetchFeed, fetchMyWaiting, fetchPinned, type CommunityPost, type FeedAsk, type FeedSort } from "@/lib/communities";
import { keepScores } from "@/lib/score-guard";

type Shown = Required<Pick<FeedAsk, "sort" | "days" | "words">> & { flair: string | null };
const START: Shown = { sort: "chaud", days: 7, words: "", flair: null };
const SEEN = ["comments", "locked", "state", "state_note", "text", "title", "edited_at", "answer_id", "likes"] as const;

/** Le fil d'une communauté : l'ordre choisi, la suite, et ce qui arrive pendant la lecture. */
export function useFeed(community: string | undefined, me: string | null, readable: boolean) {
  const [ask, setAsk] = useState<Shown>(START);
  const [posts, setPosts] = useState<CommunityPost[] | null>(null);
  const [pinned, setPinned] = useState<CommunityPost[]>([]);
  const [waiting, setWaiting] = useState<CommunityPost[]>([]);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(0);
  const turn = useRef(0);

  const load = useCallback(async (next: Shown) => {
    if (!community || !readable) return;
    const mine = ++turn.current;
    const since = Date.now();
    setBusy(true);
    const [page, top, late] = await Promise.all([fetchFeed({ community, ...next }), fetchPinned(community), me ? fetchMyWaiting(community, me) : []]);
    if (mine !== turn.current) return;
    setPosts((prev) => keepScores(page.posts, prev, since));
    setMore(page.more); setFailed(page.failed); setPinned(top); setWaiting(late); setFresh(0); setBusy(false);
  }, [community, readable, me]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(ask), ask.words ? 260 : 0);
    return () => window.clearTimeout(timer);
  }, [load, ask]);

  const next = useCallback(async () => {
    if (!community || busy || !posts) return;
    setBusy(true);
    const mine = turn.current;
    const page = await fetchFeed({ community, ...ask, offset: posts.length });
    if (mine !== turn.current) return;
    setPosts((prev) => { const known = new Set(prev?.map((one) => one.id)); return [...(prev ?? []), ...page.posts.filter((one) => !known.has(one.id))]; });
    setMore(page.more); setBusy(false);
  }, [community, busy, posts, ask]);

  /** Change une publication partout où elle est affichée. */
  const patch = useCallback((id: string, change: (post: CommunityPost) => CommunityPost | null) => {
    const on = (rows: CommunityPost[]) => rows.flatMap((one) => (one.id === id ? change(one) ?? [] : one));
    setPosts((prev) => (prev ? on(prev) : prev)); setPinned(on); setWaiting(on);
  }, []);

  // Une nouvelle publication s'annonce sans pousser ce qu'on lit.
  useEffect(() => {
    if (!community || !readable) return;
    const channel = api.channel(`community-feed-${community}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts", filter: `community_id=eq.${community}` }, ({ new: row }: { new: { author_id?: string; state?: string } }) => {
        if (row?.author_id !== me && !row?.state) setFresh((n) => n + 1);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "posts", filter: `community_id=eq.${community}` }, ({ new: row }: { new: Record<string, unknown> }) => {
        const since = Date.now() - 4_000;
        patch(String(row.id), (post) => keepScores([{ ...post, ...Object.fromEntries(SEEN.filter((key) => key in row).map((key) => [key, row[key]])) }], [post], since)[0]);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "posts", filter: `community_id=eq.${community}` }, ({ old: row }: { old: { id?: string } }) => { if (row?.id) patch(row.id, () => null); })
      .subscribe();
    return () => { void api.removeChannel(channel); };
  }, [community, readable, me, patch]);

  const set = useCallback((change: Partial<Shown>) => setAsk((prev) => ({ ...prev, ...change })), []);
  return { ask, set, posts, pinned, waiting, more, failed, busy, fresh, next, patch, reload: useCallback(() => load(ask), [load, ask]) };
}
export type FeedApi = ReturnType<typeof useFeed>;
export type { FeedSort };
