"use client";

import Link from "next/link";
import { useSession } from "@/hooks/useSession";

/**
 * Les deux portes de l'accueil.
 *
 * La page est publique et indexable : le serveur rend toujours les liens
 * « Se connecter » et « Créer un compte ». Une fois la session connue,
 * un membre voit plutôt « Ouvrir le fil » — la même place, la bonne
 * action. Le rendu initial ne dépend pas de la session, donc aucun écart
 * d'hydratation.
 */
export function LandingActions({
  compact = false,
  primaryOnly = false,
}: {
  compact?: boolean;
  primaryOnly?: boolean;
}) {
  const { session, loading } = useSession();
  const connected = !loading && Boolean(session);

  if (connected) {
    return (
      <Link
        href="/feed"
        className={`inline-flex items-center justify-center whitespace-nowrap rounded-(--radius-input)
          bg-signal font-bold shadow-sh-2 transition-transform
          duration-(--d-fast) active:scale-[0.97] ${
            compact ? "h-9 px-3 text-13" : "h-(--h-tap) px-4 text-13"
          }`}
      >
        Ouvrir le fil
      </Link>
    );
  }

  return (
    <div className={`flex items-center ${compact ? "gap-2" : "gap-2.5"}`}>
      {!primaryOnly && (
        <Link
          href="/login"
        /* Sur un téléphone, la barre tient la marque et une seule
           porte : deux boutons plus la marque ne rentrent pas dans
           390 px, et le second se coupait en deux lignes. La connexion
           reste offerte dans le héros, juste en dessous — rien n'est
           perdu, seulement déplacé. */
        className={`${compact ? "hidden sm:inline-flex" : "inline-flex"} items-center justify-center whitespace-nowrap rounded-(--radius-input)
          border border-line-3 bg-surface px-3 font-semibold text-chalk
          transition-colors hover:border-signal ${
            compact ? "h-9 text-13" : "h-(--h-tap) text-13"
          }`}
      >
          Se connecter
        </Link>
      )}
      <Link
        href="/register"
        className={`inline-flex items-center justify-center whitespace-nowrap rounded-(--radius-input)
          bg-signal px-3 font-bold shadow-sh-2 transition-transform
          duration-(--d-fast) active:scale-[0.97] ${
            compact ? "h-9 text-13" : "h-(--h-tap) text-13"
          }`}
      >
        Créer un compte
      </Link>
    </div>
  );
}