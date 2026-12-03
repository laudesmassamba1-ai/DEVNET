"use client";

/**
 * La marque DevNet.
 *
 * La maquette donne le signe : **un cadre épais et une pastille en coin**,
 * pas un monogramme torturé. Le cadre dit la structure (le réseau, le
 * dépôt) ; la pastille rouge dit le point de contact (ce qui se publie,
 * ce qui circule). Deux formes, un seul accent.
 *
 * **La proportion fait tout.** L'anneau garde 6 unités d'épaisseur sur 48
 * et laisse un vide franc ; la pastille déborde du coin haut-droit sans
 * jamais manger le centre. À 26 px — sa taille réelle dans la barre — le
 * signe reste lisible : un carré ouvert, une pastille nette.
 *
 * Le tracé se **dessine** (stroke-dash) pendant que la pastille se pose,
 * sur une seule courbe d'entrée. Aucun rebond, aucune rotation gratuite.
 * Au survol, seule la pastille répond d'un souffle. Neutralisé en
 * `prefers-reduced-motion`.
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

      {/* Le cadre : un carré ouvert, l'angle adouci juste assez pour que
          le signe respire à 26 px. Le tracé est mesuré (pathLength) pour
          que le dessin soit identique quelle que soit la taille. */}
      <rect
        className="da-logo__frame"
        x="7.5"
        y="7.5"
        width="33"
        height="33"
        rx="8"
        fill="none"
        stroke="var(--bl)"
        strokeWidth="6"
        pathLength="100"
      />

      {/* La pastille du coin : le seul rouge, et le seul mouvement. */}
      <rect
        className="da-logo__node"
        x="27.5"
        y="3.5"
        width="13"
        height="13"
        rx="3.5"
        fill="var(--or)"
      />

      <style>{`
        .da-logo__frame {
          stroke-dasharray: 100;
          stroke-dashoffset: 0;
        }
        .da-logo__node {
          transform-origin: 34px 10px;
        }

        /* Le signe se pose une fois, puis se tait. Au survol de la
           signature, la pastille répond d'un souffle — le cadre, lui,
           ne rejoue pas : une marque qui s'agite à chaque passage
           devient un jouet. */
        @media (prefers-reduced-motion: no-preference) {
          .da-logo__frame {
            animation: da-logo-trace var(--d-trace) var(--ease-entrance) both;
          }
          .da-logo__node {
            animation: da-logo-node var(--d-node) var(--ease-entrance) var(--d-node-delay) both;
          }
          .da-topbar__wm:hover .da-logo__node {
            animation: da-logo-node-hover var(--d-enter) var(--ease-spring) both;
          }
        }

        @keyframes da-logo-trace {
          from { stroke-dashoffset: 100; opacity: 0.35; }
          to { stroke-dashoffset: 0; opacity: 1; }
        }
        @keyframes da-logo-node {
          from { opacity: 0; transform: translate(4px, -4px) scale(0.65); }
          to { opacity: 1; transform: translate(0, 0) scale(1); }
        }
        @keyframes da-logo-node-hover {
          0%, 100% { transform: scale(1); }
          45% { transform: scale(1.12); }
        }
      `}</style>
    </svg>
  );
}
