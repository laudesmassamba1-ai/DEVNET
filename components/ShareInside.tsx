"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { haptic } from "@/lib/haptics";
import { fetchFriends, sendInside } from "@/lib/share-inside";
import { play } from "@/lib/sounds";
import type { UserLite } from "@/lib/types";

/** Les amis en tête du partage : un appui envoie, le visage devient une coche. */
export function ShareInside({ url }: { url: string }) {
  const { profile } = useSession();
  const toast = useToast();
  const [friends, setFriends] = useState<UserLite[] | null>(null);
  const [sent, setSent] = useState<Record<string, "part" | "fait">>({});
  const me = profile?.id;

  useEffect(() => {
    if (!me) return;
    let alive = true;
    void fetchFriends(me).then((rows) => alive && setFriends(rows));
    return () => {
      alive = false;
    };
  }, [me]);

  if (!me || !friends || friends.length === 0) return null;

  async function give(friend: UserLite) {
    if (sent[friend.id] || !profile) return;
    haptic("light");
    setSent((all) => ({ ...all, [friend.id]: "part" }));
    const ok = await sendInside({ id: profile.id, prenom: profile.prenom }, friend.id, url);
    if (ok) play("envoi");
    else toast(`${friend.prenom} n'a rien reçu. Réessaie.`, "err");
    setSent((all) => {
      const next = { ...all };
      if (ok) next[friend.id] = "fait";
      else delete next[friend.id];
      return next;
    });
  }

  return (
    <div className="shi" role="group" aria-label="Envoyer à un ami" data-overflow-ok>
      {friends.slice(0, 24).map((friend) => (
        <button key={friend.id} type="button" data-sent={sent[friend.id]} data-haptic="none" aria-label={sent[friend.id] === "fait" ? `Envoyé à ${friend.prenom}` : `Envoyer à ${friend.prenom}`} onClick={() => void give(friend)}>
          <span className="shi-face">
            <Avatar name={friend.prenom} handle={friend.pseudo} color={friend.avatar_color} src={friend.avatar_url} px={58} ring />
            <i aria-hidden="true"><FxIcon name="check" size={26} /></i>
          </span>
          <span className="shi-name">{sent[friend.id] === "fait" ? "Envoyé" : friend.prenom}</span>
        </button>
      ))}
    </div>
  );
}
