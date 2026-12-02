"use client";

/**
 * La tête de fil — l'écran de référence de la charte
 * (`docs/CHARTE-DESIGN.md`, écran « Aéré »).
 *
 * Ce n'est pas une bannière : c'est un **cartouche de journal**. Trois
 * pièces, une seule règle.
 *
 * Le sur-titre posé sur la mesure, suivi d'un filet.
 * Le titre sur 396 px de la mesure de 640 — la section d'or.
 * Le chapô sur les 244 px restants, soit `640 ÷ φ = 396`. Ce n'est pas un
 * alignement heureux : c'est une dérivation.
 *
 * Sous le tout, un filet de **4 px** : le seul trait épais de l'écran. Les
 * autres filets valent 3 (région), 2 (bloc) ou 1 (interne). Un trait n'est
 * pas décoratif, son épaisseur dit à quelle échelle il agit.
 *
 * Les chiffres sont **mesurés ou absents**, et l'étiquette dit la fenêtre
 * qu'ils comptent : un total qu'on ne peut pas compter ne s'affiche pas,
 * et un chiffre partiel présenté comme un total est un mensonge.
 */
export function FeedHero({
  publications,
  cercles,
  depots,
}: {
  /** Publications réelles du fil. */
  publications?: number;
  /** Cercles réellement rejoints. */
  cercles?: number;
  /** Dépôts réellement ouverts. */
  depots?: number;
}) {
  const date = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
  }).format(new Date());

  /* Trois totaux, et pas une fenêtre : « publications », pas
     « contributions · 24 h ». Un chiffre qu'il faut expliquer n'est pas
     un repère, c'est une note de bas de page. La maquette en porte trois,
     libellés seuls — ils se suffisent parce qu'ils disent des choses qui
     se comptent toutes seules. */
  /* Le libellé s'accorde : « 1 dépôt ouvert », pas « 1 dépôts ouverts ».
     Un chiffre juste dans une phrase fausse n'est pas un chiffre propre. */
  const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? plusieurs : un);
  const stats: { valeur: number; label: string }[] = [];
  if (typeof publications === "number") {
    stats.push({
      valeur: publications,
      label: pluriel(publications, "publication", "publications"),
    });
  }
  if (typeof cercles === "number") {
    stats.push({ valeur: cercles, label: pluriel(cercles, "cercle", "cercles") });
  }
  if (typeof depots === "number") {
    stats.push({
      valeur: depots,
      label: `${pluriel(depots, "dépôt", "dépôts")} ${pluriel(depots, "ouvert", "ouverts")}`,
    });
  }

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
          {stats.length > 0 ? (
            <p className="da-hero__stats">
              {stats.map((stat) => (
                <span key={stat.label}>
                  <b>{stat.valeur}</b> {stat.label}
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
