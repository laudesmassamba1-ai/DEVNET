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
  contributions,
  personnes,
  jours,
}: {
  /** Contributions réelles des dernières 24 heures. */
  contributions?: number;
  /** Personnes réelles ayant publié sur la même fenêtre. */
  personnes?: number;
  /** Jours où le lecteur a publié, sur douze semaines. */
  jours?: number;
}) {
  const date = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
  }).format(new Date());

  const stats: { valeur: number; label: string }[] = [];
  if (typeof contributions === "number") {
    stats.push({ valeur: contributions, label: "contributions · 24 h" });
  }
  if (typeof personnes === "number") {
    stats.push({ valeur: personnes, label: "personnes · 24 h" });
  }
  if (typeof jours === "number") {
    stats.push({ valeur: jours, label: "jours actifs · 12 sem." });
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
