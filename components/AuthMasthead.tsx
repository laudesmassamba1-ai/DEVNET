/**
 * La feuille d'accès : la moitié gauche où l'on écrit, la moitié droite qui
 * accroche.
 *
 * Les deux écrans d'accès portaient la même coquille — la marque centrée,
 * puis une carte arrondie flottant au milieu du papier. Elle est ici une
 * fois, et elle emprunte à PROOFSTACK-refonte sa composition : la page *est*
 * la feuille, l'encre s'y pose à même, et le titre se lit avant le
 * formulaire. Ce qui ne transfère pas de la refonte est laissé de côté — son
 * tiers d'écran en aplat noir, son titre diagonale, ses pilules : DevNet a un
 * seul papier et un seul rouge.
 *
 * Le plein de droite ne porte aucun mot qui compte. C'est du papier, deux
 * règles d'encre et une courbe : l'œil y repose pendant que la main remplit
 * les champs. Il disparaît sous 900 px — sur un téléphone, la feuille est la
 * colonne, et une illustration au-dessus du formulaire repousse les champs
 * hors de l'écran.
 */

type AuthMastheadProps = {
  /** La ligne de crête : où l'on entre, en deux temps. */
  title: [string, string];
  /** Ce qu'on y fait, en une phrase. */
  lede: string;
  /** Le formulaire, déjà rendu par la page. */
  children: React.ReactNode;
  /** Sous le formulaire : renvoi vers l'autre écran. */
  aside: React.ReactNode;
  /** Un contrôle de plus, rangé avec les liens légaux (réglage des cookies). */
  legalExtra?: React.ReactNode;
};

export function AuthMasthead({ title, lede, children, aside, legalExtra }: AuthMastheadProps) {
  return (
    <div className="refonte-auth">
      <div className="refonte-auth__col">
        <div className="refonte-auth__brand">
          <span className="refonte-auth__wordmark">
            DevNet<span>.</span>
          </span>
        </div>

        <h1 className="refonte-auth__title">
          {title[0]}
          <span>{title[1]}</span>
        </h1>
        <p className="refonte-auth__lede">{lede}</p>

        <div className="refonte-auth__form">{children}</div>
        <div className="refonte-auth__foot">{aside}</div>

        <nav className="refonte-auth__links" aria-label="Informations légales">
          <a href="/a-propos">À propos</a>
          <a href="/aide">Aide</a>
          <a href="/confidentialite">Confidentialité</a>
          <a href="/cgu">CGU</a>
          {legalExtra}
        </nav>
      </div>

      <AuthPlate />
    </div>
  );
}

/**
 * Le plein : une marque de passage, et beaucoup de papier.
 *
 * Ce n'est pas une illustration. La refonte pose ici son objet peint ; DevNet
 * n'en a pas, et lui en inventer un serait le décor que la charte récuse —
 * rien ne se dessine qui ne dise quelque chose.
 *
 * Ce qu'une vérification laisse, elle, est une marque : un trait qui
 * traverse, et un seul point qui le marque. Le trait va de bord à bord et
 * sort du cadre — une vérification emprunte plus que son formulaire, il
 * entre dans la page. Le point est rouge, et il est le seul de l'écran.
 *
 * Deux filets, un disque, sur le papier : aucun aplat, aucune ombre, aucun
 * dégradé. Tout est dérivé des jetons de l'écran, sauf le rouge, qui est
 * nommé — c'est une information, pas une ambiance.
 */
function AuthPlate() {
  return (
    <div className="refonte-auth__plate" aria-hidden="true">
      {/* Une seule fenêtre, c'est ce que fait un disque : il se lit et il
          tranche. Le dessin est d'un seul tenant, donc il garde ses
          proportions — le disque reste rond, les règles restent droites.
          Le cadrage serre les deux règles, qui s'inclinent d'un seul tenant
          avec la colonne (voir `.refonte-auth__plate`). */}
      <svg viewBox="254 508 480 126" role="presentation">
        {/* Celle du bas est le second trait : on est entré par la page. */}
        <line x1="254" y1="600" x2="734" y2="600" className="refonte-auth__trace-faint" />
        <line x1="254" y1="522" x2="734" y2="522" className="refonte-auth__trace" />
        {/* Le disque tranche entre les deux. */}
        <circle cx="492" cy="561" r="47" className="refonte-auth__dot" />
      </svg>
    </div>
  );
}
