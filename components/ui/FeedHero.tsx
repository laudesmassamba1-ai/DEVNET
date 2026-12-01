"use client";

import { useId } from "react";

/**
 * En-tête du Fil : une ligne de titre, pas une bannière. Le document
 * garde son `h1` — un lecteur d'écran s'y accroche — mais la première
 * publication arrive dès le premier écran.
 */
export function FeedHero() {
  /* La bannière de 300 px est tombée : la référence pose les statuts du
     jour dès le premier écran. Le titre reste, parce qu'un document a
     besoin d'un `h1` et qu'un lecteur d'écran s'y accroche ; il devient
     une ligne, plus un poster. */
  return (
    <section className="da-hero" aria-labelledby="feed-title">
      <h1 id="feed-title" className="da-hero__title">
        Fil<b aria-hidden="true">_</b>
      </h1>
      <p className="da-hero__note">Les publications de tes cercles, dans l’ordre du temps.</p>
    </section>
  );
}
