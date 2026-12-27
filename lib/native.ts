/**
 * L'application Android, vue depuis la page.
 *
 * L'application (`android/`) pose `window.DevNetNatif` avant le premier script
 * du site. Sur le web, tout ici est sans effet : la même page sert partout.
 */
type Bridge = {
  version(): string;
  vibrer(kind: string): void;
  sonner(on: boolean): void;
  tenir(quoi: "" | "audio" | "video" | "direct"): void;
  hautParleur(on: boolean): void;
  barres(sombre: boolean): void;
  badge(count: number): void;
  notifier(title: string, body: string, url: string, tag: string): void;
  ouvrir(url: string): void;
  veille(on: boolean): void;
  veilleActive(): boolean;
  notificationsPermises(): boolean;
  demanderNotifications(): void;
  partager(title: string, url: string): void;
  /** L'appel auquel on vient de répondre depuis la notification, ou "". */
  repondre(): string;
};

declare global {
  interface Window {
    DevNetNatif?: Bridge;
  }
}

export function native(): Bridge | null {
  return typeof window === "undefined" ? null : (window.DevNetNatif ?? null);
}

export function isNativeApp(): boolean {
  return native() !== null;
}

/**
 * Un appel ou un direct est en cours : l'application reste active en arrière-plan
 * et passe en miniature. Un direct garde le son des médias, un appel celui du
 * téléphone.
 */
export function hold(what: "audio" | "video" | "direct"): () => void {
  native()?.tenir(what);
  return () => native()?.tenir("");
}

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isAndroid(): boolean {
  return typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
}

/**
 * Un appel ou un direct occupe tout l'écran, bords compris : la barre d'état
 * prend son noir, puis retrouve la couleur du thème.
 */
export function goDark(): () => void {
  const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  const before = metas.map((meta) => meta.content);
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--scene").trim();
  metas.forEach((meta) => { meta.content = ink; });
  document.documentElement.toggleAttribute("data-scene", true);
  native()?.barres(true);
  return () => {
    metas.forEach((meta, i) => { meta.content = before[i]; });
    document.documentElement.removeAttribute("data-scene");
    native()?.barres(document.documentElement.dataset.mode !== "clair");
  };
}

/** Garde l'écran allumé tant qu'un appel ou un direct est à l'image. */
export function keepAwake(): () => void {
  let lock: { release: () => Promise<void> } | null = null;
  let done = false;
  const take = async () => {
    if (done || document.visibilityState !== "visible") return;
    try {
      lock = await (navigator as Navigator & { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } })
        .wakeLock?.request("screen") ?? null;
      if (done) void lock?.release();
    } catch {
      /* batterie faible ou navigateur ancien : l'écran suit son réglage */
    }
  };
  void take();
  document.addEventListener("visibilitychange", take);
  return () => {
    done = true;
    document.removeEventListener("visibilitychange", take);
    void lock?.release().catch(() => undefined);
  };
}
