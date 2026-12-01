"use client";

import { useId } from "react";

/**
 * Le hero du Fil, repris de l'annexe A : grille de repérage, disque
 * orange à demi-teinte, demi-disque bleu, carré filaire et anneau fin.
 * Les formes sont décoratives ; le titre porte le sens.
 */
export function FeedShapes() {
  const raw = useId();
  const id = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  const grid = `grid-${id}`;
  const paint = `paint-${id}`;
  const grain = `grain-${id}`;
  const dots = `dots-${id}`;
  const half = `half-${id}`;
  const edge = `edge-${id}`;

  return (
    <svg
      viewBox="0 0 640 300"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      className="da-hero__shapes"
    >
      <defs>
        <pattern id={grid} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="var(--hero-grid)" />
        </pattern>
        <filter id={paint} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".03 .045" numOctaves="3" seed="11" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="6" />
        </filter>
        <filter id={grain}>
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .13 0" />
        </filter>
        <pattern id={dots} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="4.5" cy="4.5" r="1.9" fill="var(--pi)" />
        </pattern>
        {/* Moitié droite du disque orange, en trame de points. */}
        <clipPath id={half}>
          <rect x="490" y="0" width="150" height="300" />
        </clipPath>
        {/* Le demi-disque ocre dépasse du bord droit : seul son flanc
            gauche est peint, comme si la forme continuait hors cadre. */}
        <clipPath id={edge}>
          <rect x="588" y="0" width="52" height="300" />
        </clipPath>
      </defs>
      <rect width="640" height="300" fill={`url(#${grid})`} />
      {/* La composition de la maquette : cercle en pointillés, disque
          orange à trame, carré bleu traversé par un viseur, demi-disque
          ocre au bord droit. Quatre formes, aucune décoration de plus. */}
      <g filter={`url(#${paint})`}>
        <circle cx="404" cy="150" r="86" fill="none" stroke="var(--pi)" strokeWidth="1.5" strokeDasharray="3 9" />
        <circle cx="490" cy="150" r="86" fill="var(--or)" />
        <circle cx="490" cy="150" r="86" fill={`url(#${dots})`} clipPath={`url(#${half})`} />
        <rect x="544" y="64" width="130" height="130" fill="var(--bl)" />
        <path d="M594 96v108M560 150h108" stroke="var(--av-5)" strokeWidth="2" />
        <circle cx="666" cy="150" r="70" fill="var(--gd)" clipPath={`url(#${edge})`} />
      </g>
      <rect width="640" height="300" filter={`url(#${grain})`} />
    </svg>
  );
}

export function FeedHero() {
  return (
    <section className="da-hero" aria-labelledby="feed-title">
      <span className="da-hero__tag da-hero__tag--tl">devnet / fil</span>
      <span className="da-hero__tag da-hero__tag--tr">n° 01</span>
      <h1 id="feed-title" className="da-hero__title">
        Fil<b aria-hidden="true">_</b>
      </h1>
      <FeedShapes />
    </section>
  );
}
