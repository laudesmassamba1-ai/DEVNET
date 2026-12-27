"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { useToast } from "@/components/Toast";
import { isFollowing, toggleFollow } from "@/lib/social";

/**
 * Le bouton « Suivre » du thème flamme, dans les classes de la maquette
 * (`.btn`, `.btn.sec`, `.btn.soft`). Même logique que `FollowButton` :
 * l'état vient de `follows`, la bascule est optimiste, l'erreur revient
 * au toast. Le composant n'écrit rien d'autre.
 */
export function FxFollow({
  me,
  targetId,
  pseudo,
  defaultFollowing,
  label,
}: {
  me: string | null;
  targetId: string;
  pseudo: string;
  defaultFollowing?: boolean;
  /** Variante pleine et large (profil) ; sinon bouton compact de liste. */
  label?: string;
}) {
  const toast = useToast();
  const [following, setFollowing] = useState<boolean | undefined>(defaultFollowing);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    if (defaultFollowing !== undefined || !me || me === targetId) return;
    let alive = true;
    void isFollowing(me, targetId).then((value) => {
      if (alive) setFollowing(value);
    });
    return () => {
      alive = false;
    };
  }, [defaultFollowing, me, targetId]);

  if (!me || me === targetId) return null;

  async function onClick() {
    if (busy || !me) return;
    const prev = following;
    if (prev !== undefined) setFollowing(!prev);
    setBusy(true);
    const { following: real, error, asked: waiting } = await toggleFollow(me, targetId);
    setBusy(false);
    if (error) {
      if (prev !== undefined) setFollowing(prev);
      toast("Suivi impossible", "err");
      return;
    }
    setFollowing(real);
    setAsked(waiting === true);
    if (waiting) toast(`Demande envoyée à @${pseudo}`);
  }

  const big = Boolean(label);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-pressed={Boolean(following)}
      aria-label={asked ? `Demandé, annuler la demande à ${pseudo}` : following ? `Ne plus suivre ${pseudo}` : `Suivre @${pseudo}`}
      className={`btn fw ${following || asked ? "soft" : "pri"}`}
      style={
        big
          ? { flex: 1 }
          : { height: 34, padding: "0 14px", fontSize: 13, flex: "none" }
      }
    >
      <FxIcon name={asked ? "timer" : following ? "check" : "plus"} size={big ? 18 : 15} />
      <Swap>{asked ? "Demandé" : following ? "Suivi" : (label ?? "Suivre")}</Swap>
    </button>
  );
}
