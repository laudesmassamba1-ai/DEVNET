/**
 * Retours utilisateurs — dépôt local et envoi au serveur.
 *
 * Un formulaire de bug qui perd le message quand le réseau tombe est un
 * formulaire qui n'existe pas : la personne qui signale un problème est
 * souvent justement en train de vivre une panne. Le retour est donc
 * **écrit sur l'appareil d'abord**, puis envoyé. En cas d'échec il reste
 * visible, marqué « en attente », et repart au prochain chargement.
 *
 * Ce qui part : le message, la catégorie, l'écran normalisé et — seulement
 * si la personne le coche — un diagnostic technique (environnement, trois
 * dernières erreurs). Jamais de mot de passe, jamais de message privé.
 */
import {
  cleanTelemetryProps,
  redactScreen,
  type TelemetryValue,
} from "./telemetry-schema";
import {
  describeEnvironment,
  hasAnalyticsConsent,
  readTelemetryEvents,
} from "./telemetry";

export type FeedbackKind = "bug" | "idea" | "question";

export const FEEDBACK_KINDS: { value: FeedbackKind; label: string; hint: string }[] = [
  { value: "bug", label: "Bug", hint: "Un écran casse, un bouton ne répond pas." },
  { value: "idea", label: "Idée", hint: "Une fonction qui manque, un parcours à simplifier." },
  { value: "question", label: "Question", hint: "Un fonctionnement à éclaircir." },
];

export type FeedbackDiagnostics = {
  screen: string;
  appVersion: string;
  environment: Record<string, TelemetryValue>;
  errors: string[];
};

export type FeedbackTicket = {
  reference: string;
  kind: FeedbackKind;
  message: string;
  contact: string;
  at: number;
  status: "sent" | "pending";
  screen: string;
  diagnostics: FeedbackDiagnostics | null;
};

const STORAGE_KEY = "devnet.feedback.v1";
const MAX_TICKETS = 20;

const listeners = new Set<() => void>();

export function subscribeFeedback(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Un abonné fautif ne bloque pas les autres.
    }
  }
}
const MAX_MESSAGE = 4000;
const MAX_CONTACT = 200;

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0";

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function localReference(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `DN-${stamp}-${random}`;
}

export function readFeedbackTickets(): FeedbackTicket[] {
  if (typeof window === "undefined") return [];
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is FeedbackTicket => {
        if (!item || typeof item !== "object") return false;
        const ticket = item as Partial<FeedbackTicket>;
        return (
          typeof ticket.reference === "string" &&
          typeof ticket.message === "string" &&
          typeof ticket.at === "number" &&
          (ticket.kind === "bug" || ticket.kind === "idea" || ticket.kind === "question")
        );
      })
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_TICKETS);
  } catch {
    return [];
  }
}

function writeTickets(tickets: FeedbackTicket[]): FeedbackTicket[] {
  const sorted = [...tickets].sort((a, b) => b.at - a.at).slice(0, MAX_TICKETS);
  const store = storage();
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Quota plein : le ticket reste en mémoire pour cette visite.
  }
  notify();
  return sorted;
}

const EMPTY_SNAPSHOT: FeedbackTicket[] = [];
let snapshot: FeedbackTicket[] = EMPTY_SNAPSHOT;
let snapshotKey = "";

/** Instantané stable pour `useSyncExternalStore`. */
export function getFeedbackSnapshot(): FeedbackTicket[] {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  const tickets = readFeedbackTickets();
  const key = tickets.map((ticket) => `${ticket.reference}:${ticket.status}`).join("|");
  if (key !== snapshotKey) {
    snapshot = tickets;
    snapshotKey = key;
  }
  return snapshot;
}

function placeTicket(
  ticket: FeedbackTicket,
  previousReference?: string,
): FeedbackTicket[] {
  const others = readFeedbackTickets().filter(
    (existing) =>
      existing.reference !== ticket.reference &&
      existing.reference !== previousReference,
  );
  return writeTickets([ticket, ...others]);
}

/** Le diagnostic proposé dans le formulaire — montré avant l'envoi. */
export function buildDiagnostics(screen: string): FeedbackDiagnostics {
  const errors = readTelemetryEvents()
    .filter((event) => event.kind === "error")
    .slice(-3)
    .map((event) => String(event.props.message ?? event.name))
    .filter(Boolean);

  return {
    screen: redactScreen(screen),
    appVersion: APP_VERSION,
    environment: cleanTelemetryProps(describeEnvironment()),
    errors,
  };
}

type SubmitInput = {
  kind: FeedbackKind;
  message: string;
  contact: string;
  includeDiagnostics: boolean;
  screen: string;
};

type ApiReply = { ok?: boolean; reference?: string; error?: string };

async function send(ticket: FeedbackTicket): Promise<{ reference: string } | null> {
  try {
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: ticket.kind,
        message: ticket.message,
        contact: ticket.contact,
        screen: ticket.screen,
        diagnostics: ticket.diagnostics,
        consent: hasAnalyticsConsent(),
      }),
    });
    if (!response.ok) return null;
    const body = (await response.json().catch(() => ({}))) as ApiReply;
    if (!body.ok) return null;
    return { reference: body.reference ?? ticket.reference };
  } catch {
    return null;
  }
}

/**
 * Enregistre puis tente d'envoyer.
 *
 * `queued: true` signifie « conservé ici, pas encore parti » — le message
 * affiché à l'utilisateur doit le dire ainsi, pas « envoyé ».
 */
export async function submitFeedback(
  input: SubmitInput,
): Promise<{ ticket: FeedbackTicket; queued: boolean; error: string | null }> {
  const message = input.message.trim().slice(0, MAX_MESSAGE);
  if (message.length < 10) {
    return {
      ticket: {
        reference: localReference(),
        kind: input.kind,
        message,
        contact: input.contact.trim(),
        at: Date.now(),
        status: "pending",
        screen: redactScreen(input.screen),
        diagnostics: null,
      },
      queued: false,
      error: "Décris le problème en une phrase au moins (10 caractères).",
    };
  }

  const ticket: FeedbackTicket = {
    reference: localReference(),
    kind: input.kind,
    message,
    contact: input.contact.trim().slice(0, MAX_CONTACT),
    at: Date.now(),
    status: "pending",
    screen: redactScreen(input.screen),
    diagnostics: input.includeDiagnostics ? buildDiagnostics(input.screen) : null,
  };

  // Le ticket est écrit avant l'envoi : si l'onglet se ferme pendant la
  // requête, le texte reste lisible sur l'appareil.
  placeTicket(ticket);
  const accepted = await send(ticket);
  const finalTicket: FeedbackTicket = accepted
    ? { ...ticket, reference: accepted.reference, status: "sent" }
    : ticket;

  // La référence locale est remplacée par celle du serveur : la ligne ne
  // doit pas apparaître deux fois dans l'historique.
  placeTicket(finalTicket, accepted ? ticket.reference : undefined);

  return {
    ticket: finalTicket,
    queued: !accepted,
    error: accepted ? null : "Le serveur n'a pas répondu : le retour est conservé sur cet appareil.",
  };
}

/** Renvoie les retours en attente. Appelé au montage de l'écran des retours. */
export async function retryPendingFeedback(): Promise<number> {
  const pending = readFeedbackTickets().filter((ticket) => ticket.status === "pending");
  let sent = 0;
  for (const ticket of pending) {
    const accepted = await send(ticket);
    if (!accepted) continue;
    placeTicket({ ...ticket, reference: accepted.reference, status: "sent" }, ticket.reference);
    sent += 1;
  }
  return sent;
}
