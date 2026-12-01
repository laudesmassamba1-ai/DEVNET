"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/hooks/useSession";

/**
 * Une fois la session connue du client, l'accueil ne se montre plus :
 * on entre directement dans le fil.
 *
 * Le serveur ne voit que le cookie de session réel ; la démonstration,
 * elle, tient sa session côté client. Ce composant couvre ce second cas,
 * pour que « ouvrir DevNet » veuille dire « ouvrir le fil » dans les deux
 * modes. Les visiteurs non connectés gardent la page d'accueil, qui est
 * la page publique indexée et partagée.
 */
export function LandingAutoEnter() {
  const router = useRouter();
  const { session, loading } = useSession();
  const connected = !loading && Boolean(session);

  useEffect(() => {
    if (connected) router.replace("/feed");
  }, [connected, router]);

  return null;
}
