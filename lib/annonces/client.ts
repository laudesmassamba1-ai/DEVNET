"use client";

/** Les annonces côté écran : une lecture partagée, et ce qu'on a masqué. */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usingDemoData } from "@/lib/api/client";
import { fetchAgenda } from "@/lib/events";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";
import type { Tableau } from "@/lib/annonces/model";

const KEY = "annonces";
const TTL = 60_000;

/** La démonstration n'a pas de serveur : ses annonces sont ses rendez-vous. */
async function fromDemo(me: string): Promise<Tableau> {
  const { events } = await fetchAgenda(me);
  return {
    communiques: [],
    annonces: events.filter((one) => one.kind !== "tache").map((one) => ({
      id: one.id, nature: one.kind === "hackathon" ? "hackathon" as const : "evenement" as const, kind: one.kind,
      title: one.title, org: "", place: one.place, remote: null, stack: [], pay: "", about: one.description,
      starts_at: one.starts_at, ends_at: one.ends_at, created_at: one.created_at,
      people: one.attendees.length, mine: one.attendees.some((a) => a.id === me), followed: false, author: one.host,
    })),
  };
}

function read(me: string): Promise<Tableau> {
  return cachedQuery(KEY, [me], async () => {
    if (usingDemoData()) return fromDemo(me);
    const res = await fetch("/api/annonces", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) throw new Error(`annonces ${res.status}`);
    return (await res.json()) as Tableau;
  }, TTL);
}

export const forgetAnnonces = () => invalidateCache(`${KEY}:`);

export function useAnnonces(me: string | null | undefined): { data: Tableau | null; failed: boolean; reload: () => Promise<void> } {
  const [data, setData] = useState<Tableau | null>(() => (typeof window === "undefined" ? null : peekCachedQuery<Tableau>(KEY)));
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (alive: () => boolean) => {
    if (!me) return;
    try {
      const next = await read(me);
      if (!alive()) return;
      setData(next);
      setFailed(false);
    } catch {
      if (alive()) setFailed(true);
    }
  }, [me]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      await load(() => alive);
    })();
    return () => {
      alive = false;
    };
  }, [load]);
  const reload = useCallback(async () => {
    forgetAnnonces();
    await load(() => true);
  }, [load]);
  return { data, failed, reload };
}

/* ── Ce qu'on a masqué, sur cet appareil ── */
const STORE = "devnet:annonces-masquees";
const NONE: readonly string[] = [];
const watchers = new Set<() => void>();
let hidden: readonly string[] | null = null;

function readHidden(): readonly string[] {
  if (hidden) return hidden;
  try {
    const kept = JSON.parse(window.localStorage.getItem(STORE) ?? "[]") as unknown;
    hidden = Array.isArray(kept) ? kept.filter((one): one is string => typeof one === "string") : NONE;
  } catch {
    hidden = NONE;
  }
  return hidden;
}

export function hideAnnonce(key: string): void {
  hidden = [key, ...readHidden().filter((one) => one !== key)].slice(0, 200);
  try {
    window.localStorage.setItem(STORE, JSON.stringify(hidden));
  } catch {
    /* Stockage refusé : elle reste masquée jusqu'au prochain chargement. */
  }
  for (const tell of watchers) tell();
}

export function useHiddenAnnonces(): readonly string[] {
  return useSyncExternalStore(
    (tell) => {
      watchers.add(tell);
      return () => watchers.delete(tell);
    },
    readHidden,
    () => NONE,
  );
}
