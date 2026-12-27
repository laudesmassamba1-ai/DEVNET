"use client";

import { use, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { LiveRoom } from "@/components/live/LiveRoom";
import { useSession } from "@/hooks/useSession";
import { bloomIn, bloomOut, takeSeed } from "@/lib/ui/bloom";

/**
 * Un direct a son adresse : elle se partage, et Retour en sort.
 *
 * La carte touchée devient la salle ; en sortant, la salle se replie dans le
 * lecteur réduit, qui continue de jouer.
 */
export default function LivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { profile, loading } = useSession();
  const door = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = door.current;
    if (!el) return;
    const stop = bloomIn(el, takeSeed());
    return () => {
      stop();
      bloomOut(el, el, () => document.getElementById("live-dock"));
    };
  }, []);

  return (
    <div className="lv-door" ref={door}>
      {loading ? (
        <div className="lv" role="status" aria-label="Chargement du direct" />
      ) : (
        <LiveRoom
          key={id}
          liveId={id}
          me={profile}
          onClose={() => {
            // Arrivé par un lien partagé, il n'y a pas de page DevNet derrière.
            const [entry] = performance.getEntriesByType("navigation");
            const inside = entry && new URL(entry.name).pathname !== window.location.pathname;
            if (inside || document.referrer.startsWith(window.location.origin)) router.back();
            else router.replace("/feed");
          }}
        />
      )}
    </div>
  );
}
