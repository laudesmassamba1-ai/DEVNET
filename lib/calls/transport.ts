/**
 * Transport de signalisation des appels.
 *
 * Deux implémentations derrière la même interface :
 *  - **réelle** : les routes `/api/calls` persistent l'enveloppe et les
 *    enveloppes SDP/ICE en base, ce qui marche entre deux navigateurs ;
 *  - **démo** : un magasin `localStorage` et un `BroadcastChannel`, pour
 *    essayer un appel à deux onglets sans backend.
 *
 * Dans les deux cas, le média ne passe jamais par ce module : seuls l'état
 * des participants et les enveloppes de négociation transitent.
 */
import { usingDemoData } from "@/lib/api/client";
import {
  closesForAll,
  type CallAction,
  type CallParticipant,
  type CallScope,
  type CallSession,
  type CallSignal,
  type SignalKind,
  type StartCallInput,
} from "./types";

export type StartTransportInput = StartCallInput & {
  me: string;
  meName: string;
  mePseudo: string;
  meAvatarColor: string;
};

export type CallTransport = {
  incoming(me: string): Promise<CallSession[]>;
  start(input: StartTransportInput): Promise<CallSession>;
  get(callId: string): Promise<CallSession | null>;
  action(callId: string, action: CallAction, me: string): Promise<CallSession | null>;
  signals(callId: string, me: string, since: number): Promise<CallSignal[]>;
  signal(callId: string, from: string, to: string, kind: SignalKind, payload: unknown): Promise<void>;
  /**
   * Ajoute un invité (le lanceur de l'appel seulement).
   *
   * `guest` n'est lu qu'en démonstration : sans base, personne ne peut
   * retrouver le nom de l'invité à partir de son identifiant. En réel, le
   * serveur lit le profil, et un identifiant suffit.
   */
  add(callId: string, userId: string, guest?: Omit<CallParticipant, "state" | "joinedAt">): Promise<CallSession | null>;
  /** Retire un invité ou un participant (le lanceur de l'appel seulement). */
  remove(callId: string, userId: string): Promise<CallSession | null>;
};

const DEMO_KEY = "devnet.calls.v19";
const CHANNEL = "devnet-calls";

type DemoSignal = CallSignal & { callId: string };

type DemoStore = {
  calls: CallSession[];
  signals: DemoSignal[];
  nextSignal: number;
};

function readStore(): DemoStore {
  if (typeof window === "undefined") return { calls: [], signals: [], nextSignal: 1 };
  try {
    const raw = window.localStorage.getItem(DEMO_KEY);
    if (!raw) return { calls: [], signals: [], nextSignal: 1 };
    const parsed = JSON.parse(raw) as Partial<DemoStore>;
    return {
      calls: Array.isArray(parsed.calls) ? parsed.calls : [],
      signals: Array.isArray(parsed.signals) ? parsed.signals : [],
      nextSignal: typeof parsed.nextSignal === "number" ? parsed.nextSignal : 1,
    };
  } catch {
    return { calls: [], signals: [], nextSignal: 1 };
  }
}

function writeStore(store: DemoStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DEMO_KEY,
      JSON.stringify({
        calls: store.calls.slice(-12),
        signals: store.signals.slice(-600),
        nextSignal: store.nextSignal,
      }),
    );
    new BroadcastChannel(CHANNEL).postMessage({ type: "calls" });
  } catch {
    /* stockage plein ou navigation privée : l'onglet courant garde son état */
  }
}

function id(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function ageMs(call: CallSession): number {
  return Date.now() - new Date(call.createdAt).getTime();
}

function demoParticipant(input: StartTransportInput): CallParticipant[] {
  const me: CallParticipant = {
    userId: input.me,
    name: input.meName || "Moi",
    pseudo: input.mePseudo,
    avatarColor: input.meAvatarColor,
    avatarUrl: null,
    state: "joined",
    joinedAt: new Date().toISOString(),
  };
  const others = (input.participants ?? [])
    .filter((participant) => participant.userId !== input.me)
    .map((participant) => ({ ...participant, state: "invited" as const, joinedAt: null }));
  if (others.length === 0 && input.scope === "direct") {
    others.push({
      userId: input.contextId,
      name: input.title,
      pseudo: "",
      avatarColor: "amber",
      avatarUrl: null,
      state: "invited",
      joinedAt: null,
    });
  }
  return [me, ...others];
}

/**
 * Sérialise les écritures de démonstration entre onglets.
 *
 * `localStorage` n'a pas de transaction : deux onglets qui lisent puis
 * écrivent en même temps perdent l'écriture de l'autre (une offre SDP
 * disparaît, et la tuile reste sur « connexion… »). `navigator.locks` est
 * disponible dans les navigateurs récents ; ailleurs, on retombe sur le
 * comportement d'avant, suffisant pour deux onglets.
 */
async function mutateStore<T>(mutate: (store: DemoStore) => T): Promise<T> {
  const run = () => {
    const store = readStore();
    const result = mutate(store);
    writeStore(store);
    return result;
  };
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (locks?.request) return locks.request("devnet-calls-store", run);
  return run();
}

const demoTransport: CallTransport = {
  async incoming(me) {
    const store = readStore();
    return store.calls.filter(
      (call) =>
        call.status !== "ended" &&
        ageMs(call) < 90_000 &&
        call.createdBy !== me &&
        call.participants.some(
          (participant) =>
            participant.userId === me &&
            (participant.state === "invited" || participant.state === "joined"),
        ),
    );
  },

  async start(input) {
    return mutateStore((store) => {
      const me = demoParticipant(input)[0];
      const room = input.scope === "vocal" ? store.calls.find((one) => one.scope === "vocal" && one.contextId === input.contextId && one.status === "active") : undefined;
      if (room) {
        room.participants = [...room.participants.filter((one) => one.userId !== me.userId), me];
        return room;
      }
      const call: CallSession = {
        id: id(),
        scope: input.scope as CallScope,
        contextId: input.contextId,
        kind: input.kind,
        status: input.scope === "vocal" ? "active" : "ringing",
        title: input.title,
        createdBy: input.me,
        createdAt: new Date().toISOString(),
        endedAt: null,
        participants: demoParticipant(input),
      };
      // Une seule sonnerie à la fois par contexte, comme côté serveur.
      store.calls = store.calls.map((existing) =>
        existing.status === "ringing" &&
        existing.scope === call.scope &&
        existing.contextId === call.contextId
          ? { ...existing, status: "ended", endedAt: new Date().toISOString() }
          : existing,
      );
      store.calls = [...store.calls.filter((existing) => existing.id !== call.id), call];
      return call;
    });
  },

  async get(callId) {
    return readStore().calls.find((call) => call.id === callId) ?? null;
  },

  async action(callId, action, me) {
    return mutateStore((store) => {
      const call = store.calls.find((entry) => entry.id === callId);
      if (!call) return null;
      const target = call.participants.find((participant) => participant.userId === me);

      // Dans un groupe, raccrocher ne coupe pas l'appel des autres, sauf pour
      // le créateur qui ferme la salle.
      const endsForEveryone =
        action === "end" && closesForAll(call, me);

      if (endsForEveryone) {
        call.status = "ended";
        call.endedAt = new Date().toISOString();
        call.participants = call.participants.map((participant) =>
          participant.state === "joined" ? { ...participant, state: "left" } : participant,
        );
      } else if (target) {
        if (action === "join") {
          target.state = "joined";
          target.joinedAt = new Date().toISOString();
          call.status = "active";
        } else if (action === "decline") {
          target.state = "declined";
          if (call.scope === "direct") {
            call.status = "ended";
            call.endedAt = new Date().toISOString();
          }
        } else {
          target.state = "left";
        }
        if (call.participants.every((participant) => participant.state !== "joined")) {
          call.status = "ended";
          call.endedAt = call.endedAt ?? new Date().toISOString();
        }
      }
      return call;
    });
  },

  async signals(callId, me, since) {
    return readStore().signals.filter(
      (signal) => signal.callId === callId && signal.to === me && signal.id > since,
    );
  },

  async signal(callId, from, to, kind, payload) {
    await mutateStore((store) => {
      store.signals.push({
        id: store.nextSignal++,
        callId,
        from,
        to,
        kind,
        payload,
        at: new Date().toISOString(),
      });
    });
  },

  async add(callId, userId, guest) {
    return mutateStore((store) => {
      const call = store.calls.find((entry) => entry.id === callId);
      if (!call || call.status === "ended") return null;
      if (call.participants.some((participant) => participant.userId === userId)) return call;
      if (call.participants.length >= 16) return null;
      call.participants.push({
        userId,
        name: guest?.name || "Invité",
        pseudo: guest?.pseudo ?? "",
        avatarColor: guest?.avatarColor ?? "amber",
        avatarUrl: guest?.avatarUrl ?? null,
        state: "invited",
        joinedAt: null,
      });
      return call;
    });
  },

  async remove(callId, userId) {
    return mutateStore((store) => {
      const call = store.calls.find((entry) => entry.id === callId);
      if (!call) return null;
      call.participants = call.participants.filter((participant) => participant.userId !== userId);
      store.signals = store.signals.filter(
        (signal) => signal.callId !== callId || (signal.from !== userId && signal.to !== userId),
      );
      if (call.participants.every((participant) => participant.state !== "joined")) {
        call.status = "ended";
        call.endedAt = call.endedAt ?? new Date().toISOString();
      }
      return call;
    });
  },
};

async function json<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Échec de l'appel (${response.status}).`);
  }
  return payload as T;
}

const realTransport: CallTransport = {
  async incoming() {
    const payload = await json<{ calls: CallSession[] }>(
      await fetch("/api/calls", { cache: "no-store", credentials: "same-origin" }),
    );
    return payload.calls;
  },

  async start(input) {
    const payload = await json<{ call: CallSession }>(
      await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          scope: input.scope,
          kind: input.kind,
          contextId: input.contextId,
        }),
      }),
    );
    return payload.call;
  },

  async get(callId) {
    const response = await fetch(`/api/calls/${callId}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status === 404) return null;
    const payload = await json<{ call: CallSession }>(response);
    return payload.call;
  },

  async action(callId, action) {
    const payload = await json<{ call: CallSession }>(
      await fetch(`/api/calls/${callId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action }),
      }),
    );
    return payload.call;
  },

  async signals(callId, _me, since) {
    const payload = await json<{ signals: CallSignal[] }>(
      await fetch(`/api/calls/${callId}/signals?since=${since}`, {
        cache: "no-store",
        credentials: "same-origin",
      }),
    );
    return payload.signals;
  },

  async signal(callId, _from, to, kind, payload) {
    await json(
      await fetch(`/api/calls/${callId}/signals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ to, kind, payload }),
      }),
    );
  },

  async add(callId, userId) {
    return guestAction(callId, "add", userId);
  },

  async remove(callId, userId) {
    return guestAction(callId, "remove", userId);
  },
};

/**
 * Ajout ou retrait d'un participant. `null` quand l'appel n'est plus.
 *
 * Une erreur de droit remonte telle quelle : l'appelant affiche la phrase
 * du serveur, qui dit pourquoi (seul le lanceur peut retirer quelqu'un).
 */
async function guestAction(
  callId: string,
  action: "add" | "remove",
  userId: string,
): Promise<CallSession | null> {
  const response = await fetch(`/api/calls/${callId}/participants`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ action, userId }),
  });
  if (response.status === 404) return null;
  const payload = await json<{ call: CallSession }>(response);
  return payload.call;
}

export function callTransport(): CallTransport {
  return usingDemoData() ? demoTransport : realTransport;
}

/** Le participant courant, pour les en-têtes et la démo. */
export function participantFrom(
  user: { id: string; prenom?: string | null; pseudo?: string | null; avatar_color?: string | null } | null,
  fallbackName = "Moi",
): CallParticipant | null {
  if (!user?.id) return null;
  return {
    userId: user.id,
    name: user.prenom || user.pseudo || fallbackName,
    pseudo: user.pseudo ?? "",
    avatarColor: user.avatar_color ?? "amber",
    avatarUrl: null,
    state: "joined",
    joinedAt: new Date().toISOString(),
  };
}
