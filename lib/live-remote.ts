"use client";

/**
 * Où se trouve la régie de l'hôte quand il n'est pas dans sa salle : posée sur
 * l'application, réduite à une pastille, ou dans sa propre fenêtre. Dans
 * l'application de bureau, c'est la fenêtre entière qui devient la régie et
 * passe devant les autres : son moteur n'ouvre pas de fenêtre flottante.
 */
import { useSyncExternalStore } from "react";
import { isDesktop, setWindowCompact } from "@/lib/desktop";
import { canDetach, detach, type Detached } from "@/lib/ui/detach";

export type Remote = { small: boolean; out: Detached | null; pinned: boolean };

const KEY = "devnet:regie";
const WIDTH = 380;
const HEIGHT = 640;

let now: Remote | null = null;
const FIRST: Remote = { small: false, out: null, pinned: false };
const readers = new Set<() => void>();

function read(): Remote {
  if (now) return now;
  try {
    now = { small: localStorage.getItem(KEY) === "pastille", out: null, pinned: false };
  } catch {
    now = FIRST;
  }
  return now;
}

function set(change: Partial<Remote>): void {
  now = { ...read(), ...change };
  readers.forEach((run) => run());
}

export function useRemote(): Remote {
  return useSyncExternalStore(
    (run) => {
      readers.add(run);
      return () => void readers.delete(run);
    },
    read,
    () => FIRST,
  );
}

export function shrinkRemote(small: boolean): void {
  try {
    localStorage.setItem(KEY, small ? "pastille" : "panneau");
  } catch {
    /* sans mémoire, elle rouvre en grand */
  }
  set({ small });
}

export const canPop = (): boolean => typeof window !== "undefined" && (isDesktop() || canDetach());

/** Sort la régie dans sa fenêtre. À appeler depuis un geste. Rend ce qui l'empêche, ou `null`. */
export async function popRemote(): Promise<string | null> {
  if (isDesktop()) {
    const pinned = await setWindowCompact(true);
    set({ pinned });
    note(pinned);
    return pinned ? null : "Mets DevNet à jour pour garder la régie au premier plan.";
  }
  const { out } = read();
  if (out) {
    out.view.focus();
    return null;
  }
  const fresh = await detach({ title: "Régie de ton direct", width: WIDTH, height: HEIGHT, onClose: () => set({ out: null }) });
  if (fresh) set({ out: fresh });
  return fresh ? null : "Ton navigateur bloque la fenêtre. Autorise-la, puis réessaie.";
}

export function bringRemote(): void {
  const { out, pinned } = read();
  if (!out && !pinned) return;
  set({ out: null, pinned: false });
  out?.view.close();
  if (pinned) void setWindowCompact(false);
  note(false);
}

const COMPACT = "devnet:regie-devant";
function note(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(COMPACT, "1");
    else sessionStorage.removeItem(COMPACT);
  } catch {
    /* au pire, la personne rend sa taille à la fenêtre elle-même */
  }
}

/** La page s'est rechargée en régie : la fenêtre reprend sa taille. */
export function restoreWindow(): void {
  try {
    if (!isDesktop() || !sessionStorage.getItem(COMPACT)) return;
  } catch {
    return;
  }
  void setWindowCompact(false);
  note(false);
}
