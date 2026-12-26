import Link from "next/link";
import { Logo } from "@/components/flamme/FlammeShell";
import { PublicFooter } from "@/components/PublicFooter";

/**
 * La coque des pages ouvertes à tous : aide, à propos, conditions, profil
 * partagé, page introuvable. Mêmes jetons et mêmes boutons que l'app, sans
 * navigation de membre.
 */
export function PublicShell({
  children,
  signedOut = true,
}: {
  children: React.ReactNode;
  /** Faux : on propose de revenir au fil plutôt que de se connecter. */
  signedOut?: boolean;
}) {
  return (
    <div className="dn-host">
      <div className="dn">
        <div className="dn-public">
          <header className="hdr dn-public-hdr">
            <span className="dn-hdr-logo"><Logo href="/" /></span>
            {signedOut ? (
              <>
                <Link href="/login" className="btn">Se connecter</Link>
                <Link href="/register" className="btn pri">S&apos;inscrire</Link>
              </>
            ) : (
              <Link href="/feed" className="btn pri">Aller au fil</Link>
            )}
          </header>
          <main id="main-content" className="dn-public-main">{children}</main>
          <PublicFooter />
        </div>
      </div>
    </div>
  );
}
