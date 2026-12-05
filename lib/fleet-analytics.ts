/**
 * Analytics de la flotte, lues depuis la console d'administration.
 *
 * La console développeur montre deux niveaux qui ne se remplacent pas :
 *
 *  - **cet appareil** — le tampon de télémétrie local, immédiat, détaillé,
 *    disponible même en démonstration ;
 *  - **la flotte** — les comptes, sessions et cohortes réels de
 *    `/api/admin/analytics`, accessibles seulement avec une session
 *    administratrice.
 *
 * Ce magasin existe pour une raison précise : charger en arrière-plan sans
 * `setState` dans un effet (le projet traite cet avertissement comme une
 * dette mesurée). L'état vit au niveau du module et `useSyncExternalStore`
 * s'y abonne.
 */

export type FleetAnalytics = {
  window?: { days: number; computedAt: string };
  totals?: {
    users: number;
    users_7d: number;
    users_30d: number;
    posts: number;
    posts_7d: number;
    comments: number;
    stories_live: number;
    projects: number;
    follows: number;
    direct_messages: number;
    story_views: number;
    sessions_active: number;
  };
  retention?: {
    cohort: string;
    size: number;
    d1: number;
    d7: number;
    d30: number;
    d30_eligible: boolean;
  }[];
  product?: {
    activity: { dau: number; mau: number; stickiness: number | null };
    activation: {
      cohort: number;
      activated: number;
      rate: number | null;
      rule: string;
    };
    funnel: {
      signups: number;
      session_opened: number;
      posted: number;
      commented: number;
    };
  };
  /** Télémétrie persistée (migration 098), fenêtre de 30 jours. */
  telemetry?: {
    sessions: number;
    crash_free_sessions: number;
    events: number;
    errors: number;
    users: number;
    crash_free_rate: number | null;
    funnel: { start: number; screen: number; action: number; post: number };
    gestures: { name: string; sessions: number; events: number }[];
  };
  caveats?: string[];
};

export type FleetState = {
  status: "idle" | "loading" | "ready" | "error";
  data: FleetAnalytics | null;
  error: string;
};

const IDLE: FleetState = { status: "idle", data: null, error: "" };

let state: FleetState = IDLE;
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function emit(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Isolation des abonnés.
    }
  }
}

export function subscribeFleetAnalytics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getFleetSnapshot(): FleetState {
  return state;
}

export function getFleetServerSnapshot(): FleetState {
  return IDLE;
}

async function load(): Promise<void> {
  state = { status: "loading", data: state.data, error: "" };
  emit();
  try {
    const response = await fetch("/api/admin/analytics", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(
        response.status === 401 || response.status === 403
          ? "session administratrice absente"
          : `lecture impossible (statut ${response.status})`,
      );
    }
    const data = (await response.json()) as FleetAnalytics;
    if (!data.totals) throw new Error("réponse sans totaux");
    state = { status: "ready", data, error: "" };
  } catch (error) {
    state = {
      status: "error",
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "analytics de la flotte indisponibles",
    };
  } finally {
    inflight = null;
    emit();
  }
}

/** Déclenche un chargement, une seule fois à la fois. */
export function ensureFleetAnalytics(): void {
  if (inflight || state.status === "ready") return;
  inflight = load();
}
