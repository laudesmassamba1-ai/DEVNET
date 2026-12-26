import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { AuthMasthead } from "@/components/AuthMasthead";

export const metadata: Metadata = {
  title: "Connexion — DevNet",
  robots: { index: false, follow: false },
};

const REASONS: Record<string, string> = {
  denied: "La connexion a été annulée chez le fournisseur.",
  state: "La tentative a expiré avant le retour du fournisseur.",
  email: "Le compte du fournisseur n'a pas d'adresse vérifiée.",
  unconfigured: "La connexion Google/GitHub n'est pas configurée sur ce serveur.",
  failed: "La connexion a échoué avant de pouvoir être déposée.",
};

/**
 * La page que le navigateur affiche après un OAuth lancé depuis le bureau.
 *
 * Le navigateur ne peut pas poser de cookie utile à l'application : la
 * session, elle, est déjà déposée derrière le billet, et l'application la
 * récupère toute seule. Cette page n'a donc qu'un rôle : dire à la
 * personne que c'est fini, et qu'elle peut refermer cet onglet.
 */
export default async function DesktopAuthPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; reason?: string }>;
}) {
  const { state, reason } = await searchParams;
  const failed = state === "failed" || state === "expired";
  const detail = failed
    ? state === "expired"
      ? "Le lien de retour a expiré. Relance la connexion depuis DevNet."
      : REASONS[reason ?? ""] ?? REASONS.failed
    : "";

  return (
    <AuthMasthead
      title={failed ? ["Connexion", "interrompue"] : ["C’est bon,", "tu es connecté"]}
      lede={failed ? "Reviens dans l’application pour réessayer." : "L’application DevNet reprend la main."}
      aside={null}
    >
        <div className="flex items-start gap-3 rounded-(--radius-input)
          border border-line-2 bg-sunken p-4">
          <Icon
            name={failed ? "flag" : "check"}
            size={20}
            className={`mt-0.5 shrink-0 ${failed ? "text-signal" : "text-chalk"}`}
          />
          <div className="text-13 leading-relaxed text-chalk-2">
            {failed ? (
              <>
                <p>{detail}</p>
                <p className="mt-2 text-chalk-3">
                  Reviens dans l&apos;application DevNet et relance la connexion.
                </p>
              </>
            ) : (
              <>
                <p>
                  Ton compte est connecté dans l&apos;application DevNet.
                </p>
                <p className="mt-2 text-chalk-3">
                  Tu peux fermer cet onglet : la fenêtre DevNet reprend la main
                  toute seule.
                </p>
              </>
            )}
          </div>
        </div>

        <Link
          href="/feed"
          className="lift-press mt-5 flex h-(--h-tap) items-center justify-center gap-2
            rounded-(--radius-input) border border-line-3 bg-surface px-3 text-13
            font-semibold text-chalk transition-colors hover:border-signal"
        >
          Continuer sur le site
        </Link>
    </AuthMasthead>
  );
}
