"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Icon, type IconName } from "./Icon";
import { Motion } from "./Motion";
import { Sheet } from "./Sheet";
import {
  PWA_ICONS,
  PWA_INSTALL_DISMISS_MS,
  PWA_INSTALL_DISMISSED_KEY,
  PWA_INSTALL_PROMPT_MS,
  PWA_NOTIFY_DISMISSED_KEY,
  PWA_NOTIFY_DISMISS_MS,
  PWA_NOTIFY_PROMPT_MS,
  PWA_SERVICE_WORKER_URL,
} from "@/lib/pwa";
import {
  currentPushState,
  notificationState,
  requestNotifications,
  subscribeToPush,
  type PushState,
} from "@/lib/device-notify";
import { isNativeApp } from "@/lib/native";
import { wishAnswer } from "@/lib/calls/answer";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type PwaContextValue = {
  installed: boolean;
  canInstall: boolean;
  isIos: boolean;
  updateReady: boolean;
  install: () => Promise<void>;
  dismissInstall: () => void;
  applyUpdate: () => void;
};

const PwaContext = createContext<PwaContextValue | null>(null);

const PUBLIC_PAGES = new Set([
  "/",
  "/login",
  "/register",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/auth/confirmer",
  "/aide",
  "/a-propos",
  "/cgu",
  "/confidentialite",
]);

const subscribeNoop = () => () => {};

function subscribeStandalone(onChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getStandalone() {
  return (
    isNativeApp() ||
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function getServerStandalone() {
  return false;
}

function getMounted() {
  return true;
}

function getServerMounted() {
  return false;
}

function getIos() {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** Android : même détection serveur, jamais de `navigator` au rendu. */
export function isAndroidClient() {
  return typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
}

function getServerIos() {
  return false;
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function getOnline() {
  return navigator.onLine;
}

function getServerOnline() {
  return true;
}

function readInstallDismissed() {
  try {
    const saved = Number(localStorage.getItem(PWA_INSTALL_DISMISSED_KEY));
    return Number.isFinite(saved) && Date.now() - saved < PWA_INSTALL_DISMISS_MS;
  } catch {
    return false;
  }
}

function readNotifyDismissed() {
  try {
    const saved = Number(localStorage.getItem(PWA_NOTIFY_DISMISSED_KEY));
    return Number.isFinite(saved) && Date.now() - saved < PWA_NOTIFY_DISMISS_MS;
  } catch {
    return false;
  }
}

export function usePwa(): PwaContextValue {
  const value = useContext(PwaContext);
  if (!value) throw new Error("usePwa doit être utilisé dans PwaManager.");
  return value;
}

export function PwaManager({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useSyncExternalStore(subscribeNoop, getMounted, getServerMounted);
  const standalone = useSyncExternalStore(
    subscribeStandalone,
    getStandalone,
    getServerStandalone,
  );
  const isIos = useSyncExternalStore(subscribeNoop, getIos, getServerIos);
  const online = useSyncExternalStore(subscribeOnline, getOnline, getServerOnline);

  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(readInstallDismissed);
  const [installReady, setInstallReady] = useState(false);
  const [notifyReady, setNotifyReady] = useState(false);
  const [notifyDismissed, setNotifyDismissed] = useState(readNotifyDismissed);
  const [pushState, setPushState] = useState<PushState | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [iosSheet, setIosSheet] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const updateRequested = useRef(false);
  const installPrompt = useRef<BeforeInstallPromptEvent | null>(null);
  const autoPushAt = useRef(0);

  const installed = standalone || appInstalled;
  const canInstall = Boolean(installEvent) && !installed;

  useEffect(() => {
    const adopt = (event: Event) => {
      installPrompt.current = event as BeforeInstallPromptEvent;
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      adopt(event);
    };
    const onInstalled = () => {
      installPrompt.current = null;
      setInstallEvent(null);
      setAppInstalled(true);
      setInstallReady(false);
    };

    // L'événement a peut-être déjà été émis avant l'hydratation : le script
    // `beforeInteractive` du layout l'a mis de côté. Sans cette reprise, le
    // bouton « Installer » restait invisible sur un premier chargement.
    const early = (window as Window & { __devnetInstallPrompt?: Event }).__devnetInstallPrompt;
    if (early) adopt(early);

    const onAvailable = () => {
      const stashed = (window as Window & { __devnetInstallPrompt?: Event }).__devnetInstallPrompt;
      if (stashed) adopt(stashed);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("devnet:install-available", onAvailable);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("devnet:install-available", onAvailable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let cancelled = false;
    let visibilityCleanup: (() => void) | undefined;
    let lastUpdateCheck = 0;

    const onControllerChange = () => {
      if (!updateRequested.current) return;
      updateRequested.current = false;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register(PWA_SERVICE_WORKER_URL)
      .then((registration) => {
        if (cancelled) return;

        const showWaiting = () => {
          if (registration.waiting && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
        };

        showWaiting();

        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setUpdateReady(true);
            }
          });
        });

        /* Une application installée n'a pas de barre d'adresse : sans ce
           contrôle, elle pouvait tourner des jours sur une version
           ancienne. On interroge le service worker au retour au premier
           plan, toutes les quinze minutes au plus — assez pour publier, et
           assez rare pour ne rien coûter.
           À l'inverse, une PWA *affichée* sur une page que le serveur vient
           de rendre : la coupure se voit à l'instant. */
        const checkForUpdate = () => {
          if (document.visibilityState !== "visible") return;
          const now = Date.now();
          if (now - lastUpdateCheck < 15 * 60 * 1000) return;
          lastUpdateCheck = now;
          void registration.update().catch(() => {});
        };

        document.addEventListener("visibilitychange", checkForUpdate);
        window.addEventListener("online", checkForUpdate);
        visibilityCleanup = () => {
          document.removeEventListener("visibilitychange", checkForUpdate);
          window.removeEventListener("online", checkForUpdate);
        };
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      visibilityCleanup?.();
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  /* Une notification touchée change d'écran sans recharger l'application. */
  useEffect(() => {
    // Même chose pour l'application Android, qui n'a pas de service worker à elle.
    const onOpen = (event: Event) => {
      const path = String((event as CustomEvent<string>).detail);
      if (!path.startsWith("/") || path.startsWith("//")) return;
      event.preventDefault();
      router.push(path);
    };
    window.addEventListener("devnet:ouvrir", onOpen);
    return () => window.removeEventListener("devnet:ouvrir", onOpen);
  }, [router]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "OUVRIR") return;
      const url = new URL(String(event.data.url), window.location.origin);
      if (url.origin !== window.location.origin) return;
      if (event.data.repondre) wishAnswer(String(event.data.repondre));
      event.ports[0]?.postMessage(true);
      router.push(`${url.pathname}${url.search}${url.hash}`);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  useEffect(() => {
    if (!mounted || installed || installDismissed) return;
    if (!canInstall && !isIos) return;
    if (PUBLIC_PAGES.has(pathname)) return;

    // Laisser le temps de lire l'écran avant de proposer l'installation.
    // Une invite trop tôt recouvre le contenu et gêne la prise en main.
    const timer = window.setTimeout(() => setInstallReady(true), PWA_INSTALL_PROMPT_MS);
    return () => window.clearTimeout(timer);
  }, [canInstall, installDismissed, installed, isIos, mounted, pathname]);

  useEffect(() => {
    if (!mounted || !online || notifyDismissed) return;
    if (PUBLIC_PAGES.has(pathname)) return;
    const permission = notificationState();
    if (permission !== "default" && permission !== "granted") return;

    /* La bannière ne dépend pas de l'état du push : une permission
       encore vierge autorise déjà les alertes locales, et c'est elle
       qu'on vient demander. Attendre une réponse serveur pouvait la
       taire indéfiniment quand le service worker tardait. L'état du
       push est donc lu en parallèle, seulement pour choisir le libellé. */
    const timer = window.setTimeout(() => setNotifyReady(true), PWA_NOTIFY_PROMPT_MS);
    let alive = true;
    void currentPushState().then((state) => {
      if (alive) setPushState(state);
    });

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [mounted, online, notifyDismissed, pathname]);

  /* La permission peut déjà être accordée sans qu'un abonnement serveur
     existe : appareil installé avant l'activation des alertes, abonnement
     perdu lors d'une mise à jour, ou compte différent sur le même appareil.
     `subscribeToPush` réutilise l'abonnement du navigateur s'il existe et le
     ré-enregistre côté serveur — ce que `currentPushState` ne fait pas. On
     tente une fois par session, avec un délai de garde contre les boucles. */
  useEffect(() => {
    if (!mounted || !online) return;
    if (PUBLIC_PAGES.has(pathname)) return;
    if (notificationState() !== "granted") return;
    if (autoPushAt.current === Number.MAX_SAFE_INTEGER) return;
    if (Date.now() - autoPushAt.current < 5 * 60 * 1000) return;
    autoPushAt.current = Date.now();

    let alive = true;
    void (async () => {
      const next = await subscribeToPush();
      if (!alive) return;
      if (next === "on") {
        setPushState("on");
        autoPushAt.current = Number.MAX_SAFE_INTEGER;
      }
    })();

    return () => {
      alive = false;
    };
  }, [mounted, online, pathname]);

  const dismissInstall = useCallback(() => {
    setInstallDismissed(true);
    setInstallReady(false);
    try {
      localStorage.setItem(PWA_INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      return;
    }
  }, []);

  const dismissNotify = useCallback(() => {
    setNotifyDismissed(true);
    setNotifyReady(false);
    try {
      localStorage.setItem(PWA_NOTIFY_DISMISSED_KEY, String(Date.now()));
    } catch {
      return;
    }
  }, []);

  const enableNotifications = useCallback(async () => {
    setNotifyBusy(true);
    try {
      const permission = await requestNotifications();
      if (permission !== "granted") {
        dismissNotify();
        return;
      }
      const state = await subscribeToPush();
      setPushState(state);
      dismissNotify();
    } finally {
      setNotifyBusy(false);
    }
  }, [dismissNotify]);

  const install = useCallback(async () => {
    const event = installPrompt.current ?? installEvent;
    if (!event) return;

    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") setAppInstalled(true);
    } catch {
      return;
    } finally {
      installPrompt.current = null;
      setInstallEvent(null);
      setInstallReady(false);
    }
  }, [installEvent]);

  const applyUpdate = useCallback(() => {
    updateRequested.current = true;
    navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (registration?.waiting) {
          registration.waiting.postMessage({ type: "SKIP_WAITING" });
          return;
        }
        window.location.reload();
      })
      .catch(() => window.location.reload());
  }, []);

  const value = useMemo(
    () => ({
      installed,
      canInstall,
      isIos,
      updateReady,
      install,
      dismissInstall,
      applyUpdate,
    }),
    [installed, canInstall, isIos, updateReady, install, dismissInstall, applyUpdate],
  );

  const showOffline = mounted && !online;
  const showUpdate = mounted && online && updateReady;
  const showInstall =
    mounted &&
    online &&
    !showUpdate &&
    !installed &&
    !installDismissed &&
    installReady &&
    !PUBLIC_PAGES.has(pathname) &&
    (canInstall || isIos);
  const showNotify =
    mounted &&
    online &&
    !showUpdate &&
    !showInstall &&
    !notifyDismissed &&
    notifyReady &&
    // Deux situations seulement : la personne n'a jamais été invitée, ou
    // elle a accepté les alertes locales sans que l'appareil soit abonné
    // au push. Un refus explicite ne se redemande pas.
    (notificationState() === "default" ||
      (notificationState() === "granted" && pushState === "off")) &&
    !PUBLIC_PAGES.has(pathname);

  return (
    <PwaContext.Provider value={value}>
      {children}

      {showOffline && (
        <PwaBanner
          icon="info"
          title="Hors ligne"
          description="La connexion reviendra automatiquement. Les pages déjà ouvertes restent accessibles."
        />
      )}

      {showUpdate && (
        <PwaBanner
          icon="download"
          title="Mise à jour prête"
          description="Une nouvelle version de DevNet est disponible."
          action={{ label: "Recharger", onClick: applyUpdate }}
          secondary={{ label: "Plus tard", onClick: () => setUpdateReady(false) }}
          dismiss={{ label: "Plus tard", onClick: () => setUpdateReady(false) }}
        />
      )}

      {showNotify && (
        <PwaBanner
          dismiss={{ label: "Plus tard", onClick: dismissNotify }}
          icon="notifications"
          title="Activer les notifications"
          description={
            notificationState() === "granted"
              ? "Ton appareil est autorisé, mais les alertes écran verrouillé ne sont pas encore abonnées."
              : "Sois prévenu d'un message ou d'une réponse, même quand DevNet est fermé."
          }
          action={{
            label: notifyBusy ? "Activation…" : "Activer",
            onClick: () => void enableNotifications(),
          }}
          secondary={{
            label: "Réglages",
            onClick: () => {
              dismissNotify();
              router.push("/settings#autorisations");
            },
          }}
        />
      )}

      {showInstall && (
        <PwaBanner
          icon="plus"
          title="Installer DevNet"
          description={
            "Elle s'ouvre en plein écran, sans la barre du navigateur, et sonne quand on t'appelle."
          }
          action={
            canInstall
              ? { label: "Installer", onClick: () => void install() }
              : { label: "Comment faire", onClick: () => setIosSheet(true) }
          }
          secondary={
            canInstall ? { label: "Plus tard", onClick: dismissInstall } : undefined
          }
        />
      )}

      {/*
        Sur iOS, il n'existe pas d'invite programmatique : seul le menu
        Partager de Safari installe l'application. Plutôt que d'écrire un
        mode d'emploi dans une bannière qui disparaît, on ouvre une feuille
        qui montre les trois gestes, image et numéros à l'appui.
      */}
      <Sheet open={iosSheet} onClose={() => setIosSheet(false)} title="Installer DevNet">
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex items-center gap-3">
            <Image
              src={PWA_ICONS.appleTouch}
              alt=""
              width={56}
              height={56}
              unoptimized
              className="size-14 rounded-[var(--radius-card)] border border-line-2"
            />
            <p className="text-sm leading-relaxed text-chalk-2">
              Ajoute DevNet à ton écran d&apos;accueil depuis Safari.
            </p>
          </div>

          <ol className="prs-list">
            {[
              {
                icon: "share" as IconName,
                title: "Ouvre Partager",
                body: "Dans Safari, touche l'icône Partager. Sur les iPhone récents, elle est dans le menu « … ».",
              },
              {
                icon: "plus" as IconName,
                title: "Sur l'écran d'accueil",
                body: "Fais défiler le menu et choisis « Sur l'écran d'accueil ».",
              },
              {
                icon: "check" as IconName,
                title: "Ajoute",
                body: "Confirme avec « Ajouter » : l'icône apparaît à côté de tes apps.",
              },
            ].map((step, index) => (
              <li key={step.title} className="prs">
                <Icon name={step.icon} size={24} strokeWidth={2} />
                <span>
                  <b>{index + 1}. {step.title}</b>
                  <small>{step.body}</small>
                </span>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={() => {
              setIosSheet(false);
              dismissInstall();
            }}
            className="lift-press mt-1 flex min-h-(--h-tap) w-full items-center justify-center
              rounded-(--radius-input) border border-signal bg-signal px-4
              text-sm font-bold text-void"
          >
            Compris
          </button>
        </div>
      </Sheet>
    </PwaContext.Provider>
  );
}

function PwaBanner({
  icon,
  title,
  description,
  action,
  secondary,
  dismiss,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
  dismiss?: { label: string; onClick: () => void };
}) {
  return (
    <Motion
      role="none"
      as="section"
      attrs={{ role: "status", "aria-live": "polite" }}
      className="pwa-toast pointer-events-none fixed inset-x-3 mx-auto max-w-md
        shell:inset-x-auto shell:right-4 shell:bottom-6 shell:w-96"
      style={{ paddingBottom: "var(--sa-b)" }}
    >
      <div className="pointer-events-auto flex items-start gap-3 rounded-(--radius-card) border
        border-edge bg-surface-2 p-3.5 text-chalk shadow-(--shadow-sh-1)">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-pill)]
          bg-signal/15 text-signal">
          <Icon name={icon} size={18} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-chalk">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-chalk-2">{description}</p>
          {(action || secondary) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {action && (
                <button
                  type="button"
                  onClick={action.onClick}
                  className="lift-press flex min-h-(--h-tap) items-center justify-center
                    rounded-(--radius-input) border border-signal bg-signal px-4
                    text-xs font-bold text-void"
                >
                  {action.label}
                </button>
              )}
              {secondary && (
                <button
                  type="button"
                  onClick={secondary.onClick}
                  className="flex min-h-(--h-tap) items-center justify-center
                    rounded-(--radius-input) border border-line-3 bg-surface px-4
                    text-xs font-bold text-chalk-3 hover:border-signal hover:text-chalk"
                >
                  {secondary.label}
                </button>
              )}
            </div>
          )}
        </div>
        {dismiss && (
          <button
            type="button"
            onClick={dismiss.onClick}
            aria-label={dismiss.label}
            className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center
              rounded-[var(--radius-pill)] text-chalk-3 hover:bg-surface hover:text-chalk"
          >
            <Icon name="close" size={14} strokeWidth={2.2} />
          </button>
        )}
      </div>
    </Motion>
  );
}
