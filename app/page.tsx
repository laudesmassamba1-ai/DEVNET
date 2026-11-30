"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/hooks/useSession";

/**
 * Pivot de l'accueil.
 *
 * Aucun écran de lancement : la racine attend seulement le verdict de
 * session, puis redirige (connecté → /feed, sinon → /login). Le rendu
 * est volontairement vide, sans animation ni logo intermédiaire.
 */
export default function AccueilPage() {
  const router = useRouter();
  const { session, loading } = useSession();

  useEffect(() => {
    if (loading) return; // on attend le verdict de session
    const t = setTimeout(() => {
      router.replace(session ? "/feed" : "/login");
    }, 0);
    return () => clearTimeout(t);
  }, [loading, session, router]);

  return null;
}
