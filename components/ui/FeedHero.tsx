"use client";

/**
 * La tête du fil — le titre seul, sur la mesure de la charte.
 *
 * Le cartouche ne porte plus ni sur-titre daté, ni chapô, ni compteurs :
 * la lecture commence directement sur le titre, puis le filet de 4 px.
 */
export function FeedHero() {
  return (
    <section className="da-hero" aria-labelledby="feed-title">
      <div className="da-hero__top">
        <h1 id="feed-title" className="da-hero__title">
          Ce qui
          <br />
          se code
          <br />
          <em>aujourd’hui.</em>
        </h1>
      </div>
    </section>
  );
}
