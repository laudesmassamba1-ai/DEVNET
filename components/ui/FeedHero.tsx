"use client";

/**
 * La tête de fil — l'écran de référence de la charte
 * (`docs/CHARTE-DESIGN.md`, écran « Aéré »).
 *
 * Ce n'est pas une bannière : c'est un **cartouche de journal**. Trois
 * pièces, une seule règle.
 *
 *   Le sur-titre  posé sur la mesure, suivi d'un filet.
 *   Le titre      61,8 % de la mesure — la section d'or.
 *   Le chapô      les 38,2 % restants, soit `640 ÷ φ = 396` pour un
 *                 bloc de 640. Ce n'est pas un alignement heureux :
 *                 c'est une dérivation.
 *
 * Sous le tout, un filet de **4 px** : le seul trait épais de l'écran.
 * Les autres filets valent 3 (région), 2 (bloc) ou 1 (interne). Un trait
 * n'est pas décoratif, son épaisseur dit à quelle échelle il agit.
 *
 * Les chiffres sont **mesurés ou absents**. Un total qu'on ne peut pas
 * compter ne s'affiche pas : une pastille arrondie sur un nombre inventé
 * est une promesse qu'on ne tiendra pas.
 */
export function FeedHero({
  publications,
  cercles,
  contributeurs,
}: {
  /** Nombre réel de publications chargées pour la période. */
  publications?: number;
  /** Nombre réel de cercles représentés dans le fil. */
  cercles?: number;
  /** Nombre réel de personnes ayant publié. */
  contributeurs?: number;
}) {
  const date = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <section className="da-hero" aria-labelledby="feed-title">
      <p className="da-hero__kick">
        <span>Le fil</span>
        <span aria-hidden="true">·</span>
        <span>{date}</span>
        <span className="da-hero__rule" aria-hidden="true" />
      </p>

      <div className="da-hero__top">
        <h1 id="feed-title" className="da-hero__title">
          Ce qui
          <br />
          se code
          <br />
          <em>aujourd’hui.</em>
        </h1>

        <div className="da-hero__side">
          <p className="da-hero__chapo">
            Les publications de vos cercles, dans l’ordre du temps. Le vote
            fait remonter ce qui aide.
          </p>
          <dl className="da-hero__stats">
            {typeof publications === "number" ? (
              <div>
                <dt>Publications</dt>
                <dd>{publications}</dd>
              </div>
            ) : null}
            {typeof cercles === "number" ? (
              <div>
                <dt>Cercles</dt>
                <dd>{cercles}</dd>
              </div>
            ) : null}
            {typeof contributeurs === "number" ? (
              <div>
                <dt>Personnes</dt>
                <dd>{contributeurs}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>
    </section>
  );
}
