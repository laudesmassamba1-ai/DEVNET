/**
 * Contrats partagés des appels.
 *
 * Le serveur ne transporte jamais de média : il relaie des enveloppes SDP/ICE
 * et l'état des participants. Ces types sont volontairement plats pour que la
 * tour, le client et les tests parlent le même langage.
 */

/** `prive` : un groupe de messages ; `group` : un salon ; `vocal` : un canal vocal, où l'on entre sans faire sonner. */
export type CallScope = "direct" | "group" | "prive" | "vocal";

export type CallPhase =
  | "idle"
  | "lobby"
  | "outgoing"
  | "incoming"
  | "active"
  | "denied"
  | "error";
export type CallKind = "audio" | "video";
export type CallStatus = "ringing" | "active" | "ended";
export type ParticipantState = "invited" | "joined" | "declined" | "left";

export type CallParticipant = {
  userId: string;
  name: string;
  pseudo: string;
  avatarColor: string;
  avatarUrl: string | null;
  state: ParticipantState;
  joinedAt: string | null;
};

export type CallSession = {
  id: string;
  scope: CallScope;
  contextId: string;
  kind: CallKind;
  status: CallStatus;
  title: string;
  createdBy: string;
  createdAt: string;
  endedAt: string | null;
  participants: CallParticipant[];
};

export type SignalKind = "offer" | "answer" | "ice" | "join" | "leave" | "media";

/** `sharing` : l'image envoyée est un écran ou un fichier, pas un visage. */
export type CallMediaState = { micOn: boolean; camOn: boolean; sharing: boolean };

export type CallSignal = {
  id: number;
  from: string;
  to: string;
  kind: SignalKind;
  payload: unknown;
  at: string;
};

export type StartCallInput = {
  scope: CallScope;
  kind: CallKind;
  contextId: string;
  title: string;
  /** Renseigné en démo : le serveur, lui, lit les vrais membres. */
  participants?: CallParticipant[];
};

export type CallAction = "join" | "decline" | "leave" | "end";

export const CALL_KINDS: CallKind[] = ["audio", "video"];
export const CALL_SCOPES: CallScope[] = ["direct", "group", "prive", "vocal"];

export function isJoined(call: CallSession, userId: string): boolean {
  return call.participants.some(
    (participant) => participant.userId === userId && participant.state === "joined",
  );
}

/** Raccrocher ferme-t-il la salle ? Jamais dans un canal vocal : les autres y restent. */
export function closesForAll(call: CallSession, userId: string): boolean {
  return call.scope !== "vocal" && (call.scope === "direct" || call.createdBy === userId);
}

export function callKindLabel(kind: CallKind): string {
  return kind === "video" ? "Appel vidéo" : "Appel audio";
}
