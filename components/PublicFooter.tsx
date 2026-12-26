import Link from "next/link";
import { CookieSettingsButton } from "./CookieConsent";

export function PublicFooter() {
  return (
    <footer>
      <nav aria-label="Informations" className="dn-foot">
        <Link href="/a-propos">À propos</Link>
        <Link href="/aide">Aide</Link>
        <Link href="/confidentialite">Confidentialité</Link>
        <Link href="/cgu">CGU</Link>
        <CookieSettingsButton />
      </nav>
    </footer>
  );
}
