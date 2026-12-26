"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { LiveRoom } from "@/components/live/LiveRoom";
import { useSession } from "@/hooks/useSession";

/** Un direct a son adresse : elle se partage, et Retour en sort. */
export default function LivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { profile, loading } = useSession();

  if (loading) return <div className="lv" role="status" aria-label="Chargement du direct" />;
  return (
    <LiveRoom
      key={id}
      liveId={id}
      me={profile}
      onClose={() => {
        // Arrivé par un lien partagé, il n'y a pas de page DevNet derrière.
        if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back();
        else router.replace("/feed");
      }}
    />
  );
}
