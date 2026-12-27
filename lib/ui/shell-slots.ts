"use client";

/**
 * Les emplacements de la coque.
 *
 * La coque (colonne, en-tête, panneau, barre basse) est montée une fois pour
 * toutes dans la mise en page racine. Une page ne la rend pas : elle y
 * déclare son titre et y pose son contenu (`AppShell`, par un portail). Sans
 * cela, chaque clic détruisait puis reconstruisait tout l'écran, et aucune
 * animation de navigation ne pouvait vivre d'une page à l'autre.
 */
import { useSyncExternalStore } from "react";

export type ShellSlot = {
  title?: string;
  wide: boolean;
  immersive: boolean;
  hasRail: boolean;
};

export type OutletName = "main" | "action" | "rail";
type State = { slot: ShellSlot | null; outlets: Record<OutletName, HTMLElement | null>; going: string | null };

const EMPTY: State = { slot: null, outlets: { main: null, action: null, rail: null }, going: null };
let state: State = EMPTY;
let owner: symbol | null = null;
const listeners = new Set<() => void>();

function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((run) => run());
}

function subscribe(run: () => void) {
  listeners.add(run);
  return () => {
    listeners.delete(run);
  };
}

/** La page montée prend la coque ; la dernière arrivée l'emporte. */
export function claimShell(me: symbol, slot: ShellSlot) {
  const now = state.slot;
  if (
    owner === me && now && now.title === slot.title && now.wide === slot.wide &&
    now.immersive === slot.immersive && now.hasRail === slot.hasRail
  ) return;
  owner = me;
  set({ slot });
}

export function releaseShell(me: symbol) {
  if (owner !== me) return;
  owner = null;
  set({ slot: null });
}

export function setOutlet(name: OutletName, node: HTMLElement | null) {
  if (state.outlets[name] === node) return;
  set({ outlets: { ...state.outlets, [name]: node } });
}

/** L'adresse qu'on vient de toucher, tant que la page n'est pas arrivée. */
export function setGoing(href: string | null) {
  if (state.going !== href) set({ going: href });
}

export function useShellSlot() {
  return useSyncExternalStore(subscribe, () => state.slot, () => null);
}

export function useOutlet(name: OutletName) {
  return useSyncExternalStore(subscribe, () => state.outlets[name], () => null);
}

export function useGoing() {
  return useSyncExternalStore(subscribe, () => state.going, () => null);
}
