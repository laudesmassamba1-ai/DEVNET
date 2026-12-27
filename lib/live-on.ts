"use client";

/**
 * Suis-je en train de diffuser, ou d'écouter un direct ?
 *
 * Toutes les pages le demandent, presque aucune n'a besoin du reste : la caméra,
 * les connexions et la régie ne se chargent que le jour où l'une des deux
 * réponses est oui. `lib/live-host.ts` et `lib/live-listen.ts` écrivent ici.
 */
import { useSyncExternalStore } from "react";
import type { Hosting } from "@/lib/live-host";
import type { Listening } from "@/lib/live-listen";

function slot<T>(flag: string) {
  let now: T | null = null;
  const readers = new Set<() => void>();
  return {
    read: () => now,
    write: (value: T | null) => {
      now = value;
      document.documentElement.toggleAttribute(flag, value !== null);
      readers.forEach((run) => run());
    },
    subscribe: (run: () => void) => {
      readers.add(run);
      return () => void readers.delete(run);
    },
  };
}

const nobody = () => null;
export const onAir = slot<Hosting>("data-hosting");
export const onEar = slot<Listening>("data-listening");
export const useHosting = (): Hosting | null => useSyncExternalStore(onAir.subscribe, onAir.read, nobody);
export const useListening = (): Listening | null => useSyncExternalStore(onEar.subscribe, onEar.read, nobody);

/* ── L'antenne de cet onglet : elle survit à un rechargement ── */

type Air = { live: string; id: string };
const AIR = "devnet:antenne";

export function keptAir(): Air | null {
  try {
    return JSON.parse(sessionStorage.getItem(AIR) ?? "null") as Air | null;
  } catch {
    return null;
  }
}

export function keepAir(air: Air | null): void {
  try {
    if (air) sessionStorage.setItem(AIR, JSON.stringify(air));
    else sessionStorage.removeItem(AIR);
  } catch {
    /* navigation privée : l'onglet rechargé repassera par la salle */
  }
}

/** Le direct que cet onglet diffusait avant d'être rechargé. */
export const leftOnAir = (): string | null => (onAir.read() ? null : (keptAir()?.live ?? null));
