"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  fetchFriendship,
  sendFriendRequest,
  type Friendship,
} from "@/lib/friends";

/**
 * Le geste qui ouvre — ou ferme — la messagerie privée.
 *
 * Un seul bouton, parce que les états sont exclusifs : on ne peut pas
 * « suivre » et « demander » en même temps. Le libellé dit toujours ce
 * que le clic va faire, et l'état « amis » est le seul qui mène à
 * l'écriture.
 */
export function FriendActionButton({
  me,
  targetId,
  targetPseudo,
  onMessage,
  className = "",
}: {
  me: string | null | undefined;
  targetId: string;
  targetPseudo: string;
  onMessage: () => void;
  className?: string;
}) {
  const toast = useToast();
  const [friendship, setFriendship] = useState<Friendship | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!me) return;
    setFriendship(await fetchFriendship(me, targetId));
  }, [me, targetId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!me) return;
      const next = await fetchFriendship(me, targetId);
      if (alive) setFriendship(next);
    })();
    return () => {
      alive = false;
    };
  }, [me, targetId]);

  if (!me || me === targetId) return null;

  const state = friendship?.state ?? "none";

  async function act() {
    if (!me || busy) return;
    if (state === "friends") {
      onMessage();
      return;
    }

    setBusy(true);
    try {
      if (state === "outgoing") {
        const error = await cancelFriendRequest(me, targetId);
        if (error) toast(error, "err");
        else toast("Demande retirée");
      } else if (state === "incoming" && friendship?.requestId) {
        const error = await acceptFriendRequest(me, targetId, friendship.requestId);
        if (error) toast(error, "err");
        else toast(`Vous êtes maintenant ami·e avec @${targetPseudo}`);
      } else if (state === "none") {
        const result = await sendFriendRequest(me, targetId);
        if (result.error) toast(result.error, "err");
        else if (result.friendship.state === "friends") {
          toast(`Vous êtes maintenant ami·e avec @${targetPseudo}`);
        } else toast("Demande d'ami envoyée");
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!me || !friendship?.requestId || busy) return;
    setBusy(true);
    try {
      const error = await declineFriendRequest(me, friendship.requestId);
      if (error) toast(error, "err");
      else toast("Demande refusée");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const label =
    state === "friends"
      ? "Écrire"
      : state === "outgoing"
        ? "Demande envoyée"
        : state === "incoming"
          ? "Accepter"
          : "Demander en ami";

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => void act()}
        disabled={busy || friendship === null}
        aria-label={
          state === "friends"
            ? `Écrire à ${targetPseudo}`
            : state === "outgoing"
              ? "Retirer la demande d'ami"
              : state === "incoming"
                ? `Accepter la demande de ${targetPseudo}`
                : `Demander ${targetPseudo} en ami`
        }
        className="btn-action inline-flex h-(--h-tap) items-center justify-center gap-1.5
          rounded-(--radius-input) border border-line-3 bg-surface px-3.5
          transition-[border-color,color] duration-(--d-fast)
          hover:border-signal hover:text-signal disabled:opacity-55"
      >
        <Icon
          name={
            state === "friends"
              ? "messages"
              : state === "outgoing"
                ? "check"
                : state === "incoming"
                  ? "follow"
                  : "follow"
          }
          size={14}
        />
        {friendship === null ? "…" : label}
      </button>

      {state === "incoming" && (
        <button
          type="button"
          onClick={() => void decline()}
          disabled={busy}
          aria-label={`Refuser la demande de ${targetPseudo}`}
          className="btn-action inline-flex h-(--h-tap) items-center justify-center
            rounded-(--radius-input) border border-line-2 px-2.5 text-chalk-3
            transition-colors duration-(--d-fast) hover:border-danger hover:text-danger
            disabled:opacity-55"
        >
          <Icon name="close" size={12} />
        </button>
      )}
    </span>
  );
}
