"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { fetchInbox, type Inbox, type Standing } from "@/lib/inbox";
import { setConversation } from "@/lib/quiet";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";

const EMPTY_STANDING: Record<string, Standing> = {};
const KEY = "conversations";

/** La liste des conversations, tenue à jour par ce qui arrive. */
export function useInbox(me: string | null) {
  const [inbox, setInbox] = useState<Inbox | null>(() => (typeof window === "undefined" ? null : peekCachedQuery<Inbox>(KEY)));
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const load = useCallback(async (fresh: boolean) => {
    if (!me) return;
    if (fresh) invalidateCache(KEY);
    try {
      const next = await cachedQuery(KEY, [me], () => fetchInbox(me));
      if (!alive.current) return;
      setInbox(next);
      setFailed(false);
    } catch {
      if (alive.current) setFailed(true);
    }
  }, [me]);
  const refresh = useCallback(() => load(true), [load]);

  /* Plusieurs messages d'affilée ne font qu'une relecture. */
  const soon = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      void refresh();
    }, 180);
  }, [refresh]);

  useEffect(() => {
    alive.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture au montage, l'état change à la réponse
    void load(false);
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [load]);

  useEffect(() => {
    if (!me) return;
    const about = { schema: "public", table: "conversations", filter: `participants=cs.{${me}}` } as const;
    const channel = api
      .channel(`dm-inbox-${me}`)
      .on("postgres_changes", { event: "INSERT", ...about }, soon)
      .on("postgres_changes", { event: "UPDATE", ...about }, soon)
      .on("postgres_changes", { event: "DELETE", ...about }, soon)
      .subscribe();
    return () => void api.removeChannel(channel);
  }, [me, soon]);

  /** Change le rangement d'une conversation tout de suite, puis l'enregistre. */
  const arrangeOne = useCallback(async (id: string, values: Partial<Standing>): Promise<string | null> => {
    if (!me) return "Reconnecte-toi";
    let before: Standing | undefined;
    setInbox((prev) => {
      if (!prev) return prev;
      before = prev.standing[id];
      return { ...prev, standing: { ...prev.standing, [id]: { ...(before as Standing), id, ...values } } };
    });
    const error = await setConversation(me, id, values);
    invalidateCache(KEY);
    if (error) setInbox((prev) => (prev && before ? { ...prev, standing: { ...prev.standing, [id]: before } } : prev));
    return error && "Ça n'a pas marché, réessaie";
  }, [me]);

  /** Vu à l'écran : la pastille s'éteint sans attendre le serveur. */
  const seen = useCallback((id: string) => {
    invalidateCache(KEY);
    setInbox((prev) => {
      const mine = prev?.standing[id];
      if (!prev || !mine || (mine.unread === 0 && !mine.marked_unread)) return prev;
      return { ...prev, standing: { ...prev.standing, [id]: { ...mine, unread: 0, mentions: 0, marked_unread: false } } };
    });
  }, []);

  return { peers: inbox?.peers ?? null, standing: inbox?.standing ?? EMPTY_STANDING, failed, refresh, arrangeOne, seen };
}
export type InboxApi = ReturnType<typeof useInbox>;
