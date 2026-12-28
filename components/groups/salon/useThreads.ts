"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import { fetchThreads, type SalonThread } from "@/lib/groups/salon";

/** Les fils d'un canal, tenus à jour : ils arrivent, grandissent et se ferment. */
export function useThreads(channel: string | null) {
  const [held, setHeld] = useState<{ channel: string; list: SalonThread[] } | null>(null);
  const put = useCallback((row: SalonThread) => setHeld((prev) => {
    if (!prev || prev.channel !== row.channel_id) return prev;
    return { ...prev, list: [row, ...prev.list.filter((one) => one.id !== row.id)] };
  }), []);
  useEffect(() => {
    if (!channel) return;
    let alive = true;
    void fetchThreads(channel).then((list) => { if (alive) setHeld({ channel, list }); });
    const about = { schema: "public", table: "group_threads", filter: `channel_id=eq.${channel}` } as const;
    const line = api.channel(`salon-fils-${channel}`)
      .on("postgres_changes", { event: "INSERT", ...about }, ({ new: row }: { new: SalonThread }) => put(row))
      .on("postgres_changes", { event: "UPDATE", ...about }, ({ new: row }: { new: SalonThread }) => put(row))
      .on("postgres_changes", { event: "DELETE", ...about }, ({ old: row }: { old: SalonThread }) => setHeld((prev) => prev && { ...prev, list: prev.list.filter((one) => one.id !== row.id) }))
      .subscribe();
    return () => { alive = false; void api.removeChannel(line); };
  }, [channel, put]);
  const list = held && held.channel === channel ? held.list : null;
  const byId = useMemo(() => new Map((list ?? []).map((one) => [one.id, one])), [list]);
  return { list, byId, put };
}
export type ThreadsApi = ReturnType<typeof useThreads>;
