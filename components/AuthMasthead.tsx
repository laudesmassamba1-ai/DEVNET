import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/Logo";

/**
 * Les écrans d'accès : le formulaire d'un côté, une affiche de couleur de
 * l'autre. L'affiche montre ce qu'on trouve derrière — des gens et les
 * stickers de DevNet. Sur téléphone elle devient un bandeau au-dessus du
 * titre, assez court pour laisser les champs à l'écran.
 */

type AuthMastheadProps = {
  /** Le titre, en deux temps. */
  title: [string, string?];
  /** Ce qu'on y fait, en une phrase. */
  lede: string;
  /** Le formulaire, déjà rendu par la page. */
  children: React.ReactNode;
  /** Sous le formulaire : renvoi vers l'autre écran. */
  aside: React.ReactNode;
  /** Un contrôle de plus, rangé avec les liens légaux (réglage des cookies). */
  legalExtra?: React.ReactNode;
};

const STICKERS = ["oka-salut", "canard-cool", "mot-ca-marche", "bug-coucou", "cafe-vivant", "mot-force"];

export function AuthMasthead({ title, lede, children, aside, legalExtra }: AuthMastheadProps) {
  return (
    <div className="acces">
      <div className="acces__poster" aria-hidden="true">
        <span className="acces__word">dev<br />net</span>
        {STICKERS.map((id, i) => (
          <Image
            key={id}
            src={`/stickers/${id}.svg`}
            alt=""
            width={140}
            height={140}
            unoptimized
            className={`acces__stk acces__stk--${i + 1}`}
          />
        ))}
      </div>

      <main className="acces__col">
        <Link href="/" className="acces__brand" aria-label="DevNet, accueil">
          <Logo size={34} />
          <span>devnet</span>
        </Link>

        <h1 className="acces__title">
          {title[0]}
          {title[1] ? <span>{title[1]}</span> : null}
        </h1>
        <p className="acces__lede">{lede}</p>

        <div className="acces__form">{children}</div>
        <div className="acces__foot">{aside}</div>

        <nav className="dn-foot acces__links" aria-label="Informations légales">
          <Link href="/a-propos">À propos</Link>
          <Link href="/aide">Aide</Link>
          <Link href="/confidentialite">Confidentialité</Link>
          <Link href="/cgu">CGU</Link>
          {legalExtra}
        </nav>
      </main>
    </div>
  );
}
