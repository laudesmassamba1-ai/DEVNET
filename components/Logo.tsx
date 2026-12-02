"use client";

/**
 * La marque DevNet.
 *
 * Elle ne vient pas de nulle part : elle est faite de la **matière de
 * l'app**. Un carré à angle coupé — le chanfrein, forme signature des
 * avatars et des figures d'identité — et un plan rouge posé en décalage,
 * comme un carreau de composition. Pas de dégradé, pas de lueur, pas de
 * rayon : la charte ne connaît que l'angle droit et un seul rouge.
 *
 * Le carré garde toujours la même surface ; c'est **l'angle coupé qui
 * voyage** autour de lui, et le plan rouge qui glisse et change de
 * proportion. Deux déformations continues — l'une sur le contour, l'autre
 * sur le plein. La complexité vient du mouvement, pas du dessin : au
 * repos, la marque est deux formes.
 *
 * La découpe se fait **dans le chemin lui-même**, pas par une forme
 * blanche posée par-dessus : un blanc par-dessus un rouge le mord, et la
 * composition se lisait en lambeaux.
 *
 * L'animation est portée par CSS sur la propriété `d` : le chemin se
 * déforme d'une forme à l'autre sans saut. Neutralisée en
 * `prefers-reduced-motion`, où la marque reste lisible au repos — un logo
 * dont l'état calme est moche est un mauvais logo.
 */
export function Logo({
  size = 32,
  className = "",
  title,
}: {
  size?: number;
  className?: string;
  /** Nom accessible quand la marque est le seul intitulé d'un lien. */
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`da-logo ${className}`}
      role={title ? "img" : "presentation"}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}

      {/* Le contour : un carré dont l'angle coupé voyage. Quatre chemins,
          quatre emplacements du chanfrein ; `d` fait le trajet. La forme
          est **pleine** — le chanfrein est découpé dans son propre
          tracé, il n'y a rien par-dessous à découvrir. */}
      <path className="da-logo__frame" fill="var(--bl)" />

      {/* Le plan rouge se peint **sur** le cadre : posé dessous, le noir
          l'ensevelissait et la marque n'était plus qu'un carré. Décalé,
          jamais centré, il change de proportion en même temps que l'angle
          voyage. Il vit dans la bande centrale, que le chanfrein ne mord
          jamais. */}
      <rect className="da-logo__plan" fill="var(--or)" x="15" y="9" width="13" height="30" />

      <style>{`
        .da-logo__frame { d: path("M14 4 H44 V44 H4 V14 Z"); }
        .da-logo__plan { x: 15px; y: 9px; width: 13px; height: 30px; }

        /* La marque se **transforme une fois** au chargement, puis se
           pose. Une boucle infinie dans la barre du haut tire l'œil en
           permanence : c'est du bruit, pas de la vie. Ici le chanfrein
           fait le tour du carré, le plan change quatre fois de
           proportion, puis tout s'immobilise sur la forme de signature.
           Au survol du lien de marque, le trajet rejoue — la marque
           répond quand on la touche, elle ne réclame pas l'attention.

           C'est aussi ce qui garde le compteur de boucles du cliquet à
           son plafond : une marque qui anime en boucle est un logo de
           jeu, pas d'instrument. */
        @media (prefers-reduced-motion: no-preference) {
          .da-logo__frame {
            animation: da-logo-cut 2.4s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
          .da-logo__plan {
            animation: da-logo-plan 2.4s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
          .da-topbar__wm:hover .da-logo__frame {
            animation: da-logo-cut 1.6s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
          .da-topbar__wm:hover .da-logo__plan {
            animation: da-logo-plan 1.6s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
        }

        /* L'angle coupé tourne : haut-gauche, haut-droit, bas-droit,
           bas-gauche. Le carré ne bouge pas, c'est son retrait qui se
           déplace — un chanfrein qui voyage autour d'un carré. */
        @keyframes da-logo-cut {
          0%, 16%   { d: path("M14 4 H44 V44 H4 V14 Z"); }
          25%, 41%  { d: path("M4 4 H34 L44 14 V44 H4 Z"); }
          50%, 66%  { d: path("M4 4 H44 V34 L34 44 H4 Z"); }
          75%, 91%  { d: path("M4 4 H44 V44 H34 L4 34 Z"); }
          100%      { d: path("M14 4 H44 V44 H4 V14 Z"); }
        }

        /* Le plan rouge glisse et se redécale : vertical, puis carré,
           puis vertical de l'autre côté, puis horizontal en bas. Il ne
           quitte jamais la bande centrale, que le chanfrein respecte. */
        @keyframes da-logo-plan {
          0%, 16%   { x: 15px; y: 9px;  width: 13px; height: 30px; }
          25%, 41%  { x: 9px;  y: 15px; width: 30px; height: 13px; }
          50%, 66%  { x: 21px; y: 9px;  width: 13px; height: 30px; }
          75%, 91%  { x: 9px;  y: 21px; width: 30px; height: 13px; }
          100%      { x: 15px; y: 9px;  width: 13px; height: 30px; }
        }
      `}</style>
    </svg>
  );
}
