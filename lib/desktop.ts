/**
 * La coquille de bureau, vue depuis la page.
 *
 * Tauri injecte `window.__DEVNET_DESKTOP__` dès la création de la fenêtre,
 * mais la page ne doit pas deviner : cette couche ne fait rien sur le web,
 * et dit la vérité quand elle est présente. Tout ici doit rester sans
 * effet si la coquille n'existe pas — la même page sert aux trois
 * plateformes.
 */

import { native } from "@/lib/native";

type DesktopGlobals = {
  platform: string;
  version: string;
};

type DesktopInfo = {
  app: string;
  desktop: boolean;
  platform: string;
  version: string;
};

declare global {
  interface Window {
    __DEVNET_DESKTOP__?: DesktopGlobals;
    __TAURI_INTERNALS__?: unknown;
  }
}

/** Sommes-nous dans la coquille de bureau ? */
export function isDesktop(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.__DEVNET_DESKTOP__) || Boolean(window.__TAURI_INTERNALS__);
}

export function desktopPlatform(): "linux" | "windows" | "macos" | null {
  const platform = window.__DEVNET_DESKTOP__?.platform;
  return platform === "linux" || platform === "windows" || platform === "macos"
    ? platform
    : null;
}

type InvokeResult<T> = { ok: true; value: T } | { ok: false };

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<InvokeResult<T>> {
  if (!isDesktop()) return { ok: false };
  try {
    const { invoke: call } = await import("@tauri-apps/api/core");
    const value = await call<T>(command, args);
    return { ok: true, value: value as T };
  } catch {
    return { ok: false };
  }
}

export async function desktopInfo(): Promise<DesktopInfo | null> {
  const result = await invoke<DesktopInfo>("desktop_info");
  return result.ok ? result.value : null;
}

/** Ouvre une adresse dans le navigateur du système. */
export async function openExternal(url: string): Promise<boolean> {
  const app = native();
  if (app) {
    app.ouvrir(url);
    return true;
  }
  const result = await invoke<null>("open_external", { url });
  return result.ok;
}

/**
 * Affiche une notification native.
 *
 * Le web utilise la bannière système via le service worker ; le bureau
 * passe par le gestionnaire de notifications de la machine, qui reste
 * visible quand la fenêtre est fermée et qui survit au redémarrage.
 */
export async function notifyNative(title: string, body: string): Promise<boolean> {
  const result = await invoke<null>("notify_native", { title, body });
  return result.ok;
}

/**
 * Ramène la fenêtre au premier plan.
 *
 * Après un OAuth, la personne est dans son navigateur : la coquille doit
 * revenir devant elle, sinon la session arrive sans que rien ne bouge.
 */
export async function focusWindow(): Promise<void> {
  await invoke<null>("focus_window");
}

/**
 * Le plein écran de la **fenêtre**.
 *
 * WebKitGTK ne met pas un élément de page en plein écran comme Chrome :
 * `requestFullscreen` y échoue en silence. Depuis l'application, le
 * lecteur demande donc la fenêtre entière — même intention, autre
 * chemin.
 */
export async function setWindowFullscreen(fullscreen: boolean): Promise<boolean> {
  const result = await invoke<null>("set_window_fullscreen", { fullscreen });
  return result.ok;
}

/** Réduit la fenêtre en petite régie devant toutes les autres, ou lui rend sa taille. */
export async function setWindowCompact(compact: boolean): Promise<boolean> {
  const result = await invoke<null>("set_window_compact", { compact });
  return result.ok;
}

/**
 * Le moteur web de Linux ne sait pas encore passer d'appels (pas de
 * `RTCPeerConnection`). L'appel ou le direct s'ouvre alors dans le navigateur.
 */
export function callsWork(): boolean {
  return typeof RTCPeerConnection !== "undefined";
}

/** Badge de la barre des tâches (Windows) ou du dock (Linux). */
export async function setTaskbarBadge(count: number): Promise<void> {
  await invoke<null>("set_taskbar_badge", { count: Math.max(0, Math.min(9999, count)) });
}

export type { DesktopInfo };
