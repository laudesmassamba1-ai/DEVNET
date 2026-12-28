"use client";

import { Icon } from "@/components/Icon";
import { useCall } from "@/components/calls/CallContext";
import type { CallKind, CallParticipant, CallScope } from "@/lib/calls/types";

/** Transforme des profils publics en invités d'appel (utile en démo). */
export function participantsFromUsers(
  users: {
    id: string;
    prenom: string;
    pseudo: string;
    avatar_color: string;
    avatar_url?: string | null;
  }[],
): CallParticipant[] {
  return users.map((user) => ({
    userId: user.id,
    name: user.prenom || user.pseudo,
    pseudo: user.pseudo,
    avatarColor: user.avatar_color,
    avatarUrl: user.avatar_url ?? null,
    state: "invited",
    joinedAt: null,
  }));
}

/**
 * Les deux entrées d'appel d'un contexte (conversation privée ou groupe).
 * Les boutons sont désactivés pendant un appel : on ne lance pas deux
 * sonneries depuis le même compte.
 */
export function CallButtons({
  scope,
  contextId,
  title,
  participants,
}: {
  scope: CallScope;
  contextId: string;
  title: string;
  participants?: CallParticipant[];
}) {
  const { begin, phase } = useCall();
  const disabled = phase !== "idle";
  const base =
    "ib shrink-0 disabled:cursor-not-allowed disabled:opacity-35";

  function start(kind: CallKind) {
    begin({ scope, kind, contextId, title, participants });
  }

  const where = scope === "direct" ? title : "le groupe";
  return (
    <>
      <button
        type="button"
        onClick={() => start("audio")}
        disabled={disabled}
        aria-label={`Appeler ${where} en audio`}
        title={`Appel audio — ${where}`}
        className={base}
      >
        <Icon name="phone" size={20} />
      </button>
      <button
        type="button"
        onClick={() => start("video")}
        disabled={disabled}
        aria-label={`Appeler ${where} en vidéo`}
        title={`Appel vidéo — ${where}`}
        className={base}
      >
        <Icon name="video" size={22} />
      </button>
    </>
  );
}
