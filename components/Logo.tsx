"use client";

/**
 * La marque DevNet.
 *
 * Deux exigences tenues ensemble : **elle doit dire DevNet** et **couler
 * sans à-coups**.
 *
 * **La forme.** Un « D » — l'initiale de DevNet, lue d'un coup. Un carré
 * n'évoque rien, il occupe la place ; une lettre dit son nom. Le D est
 * dessiné dans la langue de la charte : dos plat (la hampe, à gauche),
 * panse à droite, et le contre — le creux de la lettre — peint en rouge,
 * l'accent unique. Aucun dégradé, aucune lueur.
 *
 * Le creux se **découpe** dans la lettre (fill-rule even-odd) : le noir
 * est la lettre entière, le rouge remplit son vide. Pas un blanc posé
 * par-dessus qui mordrait le noir, pas un rectangle empilé qui ferait une
 * pastille.
 *
 * **Le mouvement.** L'ancienne version déformait le chemin sur des images
 * clés **à temps mort** (« 0 %… 16 %, puis 25 %… 41 % ») : entre deux
 * poses, la forme sautait — d'où le saccadé. Ici tout est **continu** :
 * aucune image clé n'immobilise la forme, interpolation d'un tracé à
 * l'autre à points appariés. La panse respire, le creux coule d'une
 * proportion à l'autre, en un seul geste. La complexité vient du trajet,
 * pas des sursauts.
 *
 * Au repos, la marque est deux formes : un D et son creux rouge. Un logo
 * dont l'état calme doit tenir seul. Neutralisé en `prefers-reduced-motion`.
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

      {/* La lettre : dos plat à gauche, panse à droite. Le creux est le
          **même tracé, contre-découpé** (even-odd) : la lettre est un
          contour, pas un bloc avec une pastille. */}
      <path
        className="da-logo__d"
        fill="var(--bl)"
        fillRule="evenodd"
        d="M8 6 H24 C33 6 40 13 40 24 C40 35 33 42 24 42 H8 Z
           M17 15 H24 C28 15 31 18 31 24 C31 30 28 33 24 33 H17 Z"
      />

      {/* Le creux du D, peint en rouge dans le vide de la lettre. */}
      <path
        className="da-logo__creux"
        fill="var(--or)"
        d="M17 15 H24 C28 15 31 18 31 24 C31 30 28 33 24 33 H17 Z"
      />

      <style>{`
        /* Le geste est **une seule transformation continue** : la panse
           respire et le creux coule de haut en bas. Aucune image clé ne
           fige la forme — d'où l'absence de saccade.

           Le logo se pose après un trajet : une marque qui boucle en
           permanence est un logo de jeu. Au survol, le trajet rejoue — la
           marque répond à la main. */
        @media (prefers-reduced-motion: no-preference) {
          .da-logo__d {
            animation: da-logo-d 1.6s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
          .da-logo__creux {
            animation: da-logo-creux 1.6s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
          .da-topbar__wm:hover .da-logo__d {
            animation: da-logo-d 1.1s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
          .da-topbar__wm:hover .da-logo__creux {
            animation: da-logo-creux 1.1s cubic-bezier(0.45, 0, 0.55, 1) both;
          }
        }

        /* La panse du D **respire** : elle s'ouvre puis revient. Même
           nombre de points d'un tracé à l'autre : la forme glisse, elle ne
           saute pas. Interpolation continue, aucun temps mort. */
        @keyframes da-logo-d {
          0%   { d: path("M8 6 H24 C33 6 40 13 40 24 C40 35 33 42 24 42 H8 Z
                          M17 15 H24 C28 15 31 18 31 24 C31 30 28 33 24 33 H17 Z"); }
          50%  { d: path("M8 6 H25 C35 6 42 13 42 24 C42 35 35 42 25 42 H8 Z
                          M17 15 H25 C29 15 32 18 32 24 C32 30 29 33 25 33 H17 Z"); }
          100% { d: path("M8 6 H24 C33 6 40 13 40 24 C40 35 33 42 24 42 H8 Z
                          M17 15 H24 C28 15 31 18 31 24 C31 30 28 33 24 33 H17 Z"); }
        }

        /* Le creux rouge coule en même temps : il descend et s'élargit un
           instant, puis reprend sa place. Il ne quitte jamais le corps du D. */
        @keyframes da-logo-creux {
          0%   { d: path("M17 15 H24 C28 15 31 18 31 24 C31 30 28 33 24 33 H17 Z"); }
          50%  { d: path("M17 17 H25 C29 17 32 20 32 25 C32 31 29 34 25 34 H17 Z"); }
          100% { d: path("M17 15 H24 C28 15 31 18 31 24 C31 30 28 33 24 33 H17 Z"); }
        }
      `}</style>
    </svg>
  );
}