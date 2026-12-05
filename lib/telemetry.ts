/**
 * Collecteur de télémétrie produit, côté navigateur.
 *
 * Le principe est simple : DevNet envoie **les gestes, pas les personnes**.
 * Un écran vu, un bouton nommé, une erreur, un chargement lent. Aucun texte
 * saisi, aucun message, aucun e-mail. C'est ce qui rend la mesure utile pour
 * corriger l'application sans transformer l'outil en mouchard.
 *
 * Trois garde-fous :
 *
 *  1. **Le consentement commande tout.** La mesure d'audience de la bannière
 *     cookies (`devnet.cookie-consent.v1`) doit être `analytics: true`.
 *     Refusée, `track()` ne fait rien : aucun tampon, aucune requête.
 *  2. **Le tampon est local et borné.** 400 événements au maximum dans
 *     `localStorage`, envoyés par lots de 20. Une panne réseau ne perd rien
 *     et ne bloque jamais l'interface — l'envoi est au mieux.
 *  3. **Aucune capture de saisie.** Les clics sont lus sur les éléments
 *     d'action (boutons, liens, `[data-track]`), jamais sur un champ. Un
 *     conteneur peut s'exclure avec `data-telemetry-ignore`.
 *
 * Ce module ne lève jamais : une mesure qui casse l'application qu'elle
 * observe est pire que pas de mesure.
 */
import {
  MAX_TELEMETRY_EVENTS,
  cleanEventName,
  cleanTelemetryProps,
  redactScreen,
  type TelemetryEvent,
  type TelemetryKind,
  type TelemetryValue,
} from "./telemetry-schema";

export const TELEMETRY_EVENTS_KEY = "devnet.telemetry.events.v1";
const COOKIE_CONSENT_KEY = "devnet.cookie-consent.v1";
const DEVICE_KEY = "devnet.telemetry.device.v1";
const SESSION_KEY = "devnet.telemetry.session.v1";
const SESSION_STARTED_KEY = "devnet.telemetry.session-started.v1";
const LOAD_SENT_KEY = "devnet.telemetry.load-sent.v1";

const BATCH_SIZE = 20;
const FLUSH_INTERVAL_MS = 30_000;

type Listener = () => void;
const listeners = new Set<Listener>();

let currentScreen = "";
let startedCleanup: (() => void) | null = null;
let flushing = false;

function safeStorage(kind: "local" | "session"): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    // Navigation privée verrouillée : la mesure se tait, l'app continue.
    return null;
  }
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Un abonné fautif ne doit pas interrompre les autres.
    }
  }
}

function uid(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    // Repli ci-dessous.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * L'accord « mesure d'audience » de la bannière cookies.
 *
 * Absent ou refusé ⇒ `false`. On ne suppose jamais un accord implicite :
 * la mesure démarre seulement après un choix explicite.
 */
export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  const storage = safeStorage("local");
  if (!storage) return false;
  try {
    const raw = storage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { version?: number; analytics?: boolean };
    return parsed.version === 1 && parsed.analytics === true;
  } catch {
    return false;
  }
}

/** Abonnement aux changements du tampon local (console développeur). */
export function subscribeTelemetry(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const EMPTY_SNAPSHOT: TelemetryEvent[] = [];
let snapshot: TelemetryEvent[] = EMPTY_SNAPSHOT;
let snapshotKey = "";

/**
 * Instantané stable pour `useSyncExternalStore`.
 *
 * `readTelemetryEvents` construit un tableau neuf à chaque appel ; le
 * renvoyer tel quel à React provoquerait une boucle de rendu. L'identité ne
 * change donc que si le contenu a changé (nombre + dernier identifiant).
 */
export function getTelemetrySnapshot(): TelemetryEvent[] {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  const events = readTelemetryEvents();
  const key = `${events.length}:${events[events.length - 1]?.id ?? ""}`;
  if (key !== snapshotKey) {
    snapshot = events;
    snapshotKey = key;
  }
  return snapshot;
}

/** Abonnement à l'accord de mesure d'audience. */
export function subscribeConsent(listener: Listener): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener("devnet:cookie-consent", handler);
  return () => window.removeEventListener("devnet:cookie-consent", handler);
}


/** Tous les événements conservés sur cet appareil, du plus ancien au plus récent. */
export function readTelemetryEvents(): TelemetryEvent[] {
  if (typeof window === "undefined") return [];
  const storage = safeStorage("local");
  if (!storage) return [];
  try {
    const raw = storage.getItem(TELEMETRY_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is TelemetryEvent => {
      if (!item || typeof item !== "object") return false;
      const event = item as Partial<TelemetryEvent>;
      return (
        typeof event.id === "string" &&
        typeof event.name === "string" &&
        typeof event.at === "number" &&
        typeof event.session === "string" &&
        typeof event.screen === "string" &&
        Boolean(event.props)
      );
    });
  } catch {
    return [];
  }
}

function writeEvents(events: TelemetryEvent[]): void {
  const storage = safeStorage("local");
  if (!storage) return;
  try {
    storage.setItem(
      TELEMETRY_EVENTS_KEY,
      JSON.stringify(events.slice(-MAX_TELEMETRY_EVENTS)),
    );
  } catch {
    // Quota dépassé : on garde la session en cours, sans insister.
  }
}

function deviceId(): string {
  const storage = safeStorage("local");
  if (!storage) return "appareil-ephemere";
  try {
    const existing = storage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const created = uid();
    storage.setItem(DEVICE_KEY, created);
    return created;
  } catch {
    return "appareil-ephemere";
  }
}

function ensureSession(): string {
  const storage = safeStorage("session");
  if (!storage) return "session-ephemere";
  try {
    const existing = storage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = uid();
    storage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return "session-ephemere";
  }
}

/**
 * L'environnement, en propriétés utiles et non identifiantes.
 *
 * Pas de chaîne `User-Agent` complète (elle sert de quasi-empreinte), pas
 * d'adresse IP côté client : un type de réseau, une taille d'écran et trois
 * capacités suffisent à expliquer la plupart des lenteurs.
 */
export function describeEnvironment(): Record<string, TelemetryValue> {
  if (typeof window === "undefined") return {};
  const navigatorWithNetwork = navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  const connection = navigatorWithNetwork.connection;
  return {
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    mobile: window.matchMedia("(max-width: 640px)").matches,
    touch: navigator.maxTouchPoints > 0,
    lang: (navigator.language || "fr").slice(0, 12),
    network: connection?.effectiveType ?? "inconnu",
    saveData: Boolean(connection?.saveData),
    standalone: window.matchMedia("(display-mode: standalone)").matches,
    reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
}

/**
 * Enregistre un geste.
 *
 * `kind` est déduit par les aides ci-dessous plutôt que passé partout : un
 * appel `track("post.create")` resterait une action, ce qui est le cas
 * courant. Le nom doit être stable — c'est la clé d'agrégation.
 */
export function track(
  name: string,
  props: Record<string, unknown> = {},
  kind: TelemetryKind = "action",
): void {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return;
  try {
    const events = readTelemetryEvents();
    events.push({
      id: uid(),
      kind,
      name: cleanEventName(name),
      at: Date.now(),
      session: ensureSession(),
      screen: currentScreen || "/",
      props: cleanTelemetryProps(props),
    });
    writeEvents(events);
    notify();
    if (events.filter((event) => !event.sentAt).length >= BATCH_SIZE) {
      void flushTelemetry();
    }
  } catch {
    // Jamais de bruit : la mesure est accessoire, l'écran ne l'est pas.
  }
}

/** Un écran vu. Un chemin normalisé ; jamais deux noms pour le même écran. */
export function trackScreen(pathname: string): void {
  const screen = redactScreen(pathname);
  if (screen === currentScreen) return;
  currentScreen = screen;
  track("screen.view", { screen }, "screen");
}

/** Une erreur attrapée, avec juste assez de trace pour la relier à un écran. */
export function trackError(error: unknown, source = "manuel"): void {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Erreur inconnue";
  const stack =
    error instanceof Error && typeof error.stack === "string"
      ? error.stack.split("\n").slice(0, 3).join(" | ")
      : "";
  track(
    "app.error",
    { message: message.slice(0, 200), stack: stack.slice(0, 400), source },
    "error",
  );
}

function markSent(ids: string[]): void {
  if (ids.length === 0) return;
  const wanted = new Set(ids);
  const events = readTelemetryEvents().map((event) =>
    wanted.has(event.id) ? { ...event, sentAt: Date.now() } : event,
  );
  writeEvents(events);
}

/**
 * Envoie un lot.
 *
 * `beacon` est utilisé quand la page se ferme : `sendBeacon` survit à la
 * navigation, `fetch` non. Un beacon ne rend pas de statut lisible — le lot
 * est donc marqué envoyé de façon optimiste, et le pire est une perte d'un
 * lot de vingt gestes, jamais un doublon (les identifiants sont uniques).
 */
export async function flushTelemetry(beacon = false): Promise<number> {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return 0;
  if (flushing && !beacon) return 0;

  const pending = readTelemetryEvents()
    .filter((event) => !event.sentAt)
    .slice(0, BATCH_SIZE);
  if (pending.length === 0) return 0;

  const payload = JSON.stringify({
    device: deviceId(),
    session: ensureSession(),
    events: pending.map(({ sentAt: _sentAt, ...event }) => event),
  });

  if (beacon && typeof navigator.sendBeacon === "function") {
    try {
      const accepted = navigator.sendBeacon(
        "/api/telemetry",
        new Blob([payload], { type: "application/json" }),
      );
      if (accepted) {
        markSent(pending.map((event) => event.id));
        return pending.length;
      }
    } catch {
      return 0;
    }
    return 0;
  }

  flushing = true;
  try {
    const response = await fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    });
    if (!response.ok) return 0;
    markSent(pending.map((event) => event.id));
    return pending.length;
  } catch {
    return 0;
  } finally {
    flushing = false;
  }
}

/** Efface tout l'historique local. Utilisé par la console développeur. */
export function clearTelemetry(): void {
  if (typeof window === "undefined") return;
  const storage = safeStorage("local");
  try {
    storage?.removeItem(TELEMETRY_EVENTS_KEY);
  } catch {
    // Rien à effacer.
  }
  notify();
}

function readableLabel(element: HTMLElement): string {
  const explicit = element.dataset.track;
  if (explicit) return explicit.replace(/\s+/g, " ").trim().slice(0, 60);
  const aria = element.getAttribute("aria-label");
  if (aria) return aria.replace(/\s+/g, " ").trim().slice(0, 60);
  const text = (element.innerText || element.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
  if (text) return text.slice(0, 60);
  const title = element.getAttribute("title");
  return (title || element.tagName.toLowerCase()).slice(0, 60);
}

function startSessionIfNeeded(): void {
  if (!hasAnalyticsConsent()) return;
  const storage = safeStorage("session");
  try {
    if (storage?.getItem(SESSION_STARTED_KEY) === "1") return;
    storage?.setItem(SESSION_STARTED_KEY, "1");
  } catch {
    return;
  }
  track("session.start", describeEnvironment(), "session");
}

function trackLoadIfNeeded(): void {
  if (!hasAnalyticsConsent()) return;
  const storage = safeStorage("session");
  try {
    if (storage?.getItem(LOAD_SENT_KEY) === "1") return;
    storage?.setItem(LOAD_SENT_KEY, "1");
  } catch {
    return;
  }
  try {
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (!navigation) return;
    track(
      "app.load",
      {
        ttfb: Math.round(navigation.responseStart),
        dom: Math.round(navigation.domContentLoadedEventEnd),
        load: Math.round(navigation.loadEventEnd || navigation.duration),
        type: navigation.type,
      },
      "performance",
    );
  } catch {
    // Performance API absente : pas de mesure de chargement, rien de plus.
  }
}

/**
 * Démarre la collecte automatique.
 *
 * Idempotent : deux montages ne posent pas deux fois les écouteurs (le
 * fournisseur est monté une fois, mais le mode strict de React monte,
 * démonte et remonte en développement).
 */
export function startTelemetry(): () => void {
  if (typeof window === "undefined") return () => {};
  if (startedCleanup) return startedCleanup;

  startSessionIfNeeded();
  if (document.readyState === "complete") trackLoadIfNeeded();
  const onLoad = () => trackLoadIfNeeded();
  window.addEventListener("load", onLoad, { once: true });

  const onError = (event: ErrorEvent) => {
    if (!hasAnalyticsConsent()) return;
    track(
      "app.error",
      {
        message: String(event.message || "Erreur sans message").slice(0, 200),
        source: redactScreen(event.filename ? new URL(event.filename, location.origin).pathname : location.pathname),
        line: Number.isFinite(event.lineno) ? event.lineno : 0,
      },
      "error",
    );
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    if (!hasAnalyticsConsent()) return;
    const reason = event.reason;
    track(
      "app.rejection",
      {
        message:
          reason instanceof Error
            ? reason.message.slice(0, 200)
            : String(reason ?? "promesse rejetée").slice(0, 200),
      },
      "error",
    );
  };

  const onClick = (event: MouseEvent) => {
    if (!hasAnalyticsConsent()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("[data-telemetry-ignore]")) return;
    const actionable = target.closest<HTMLElement>(
      "button, a[href], [role='button'], [data-track]",
    );
    if (!actionable || actionable.closest("[data-telemetry-ignore]")) return;
    const label = readableLabel(actionable);
    if (!label) return;
    track("ui.click", {
      label,
      target: actionable.tagName.toLowerCase(),
      screen: currentScreen || "/",
    });
  };

  const onSubmit = (event: Event) => {
    if (!hasAnalyticsConsent()) return;
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.closest("[data-telemetry-ignore]")) return;
    const name =
      form.id ||
      form.getAttribute("name") ||
      form.getAttribute("aria-label") ||
      "formulaire";
    track("ui.submit", { form: name.slice(0, 60) });
  };

  const onVisibility = () => {
    if (document.visibilityState === "hidden") void flushTelemetry(true);
  };

  const onPageHide = () => {
    void flushTelemetry(true);
  };

  const onOnline = () => track("network.change", { online: true }, "network");
  const onOffline = () => track("network.change", { online: false }, "network");

  const onConsent = () => {
    if (hasAnalyticsConsent()) {
      startSessionIfNeeded();
      trackLoadIfNeeded();
    }
    notify();
  };

  document.addEventListener("click", onClick, true);
  document.addEventListener("submit", onSubmit, true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  window.addEventListener("devnet:cookie-consent", onConsent);

  const timer = window.setInterval(() => {
    void flushTelemetry();
  }, FLUSH_INTERVAL_MS);

  const cleanup = () => {
    window.clearInterval(timer);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("submit", onSubmit, true);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    window.removeEventListener("devnet:cookie-consent", onConsent);
    startedCleanup = null;
  };

  startedCleanup = cleanup;
  return cleanup;
}
