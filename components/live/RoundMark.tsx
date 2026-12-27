import type { LiveRoundKind } from "@/lib/types";

export type PlayKind = LiveRoundKind | "question" | "epingle";

/**
 * Le dessin d'une façon de faire participer : le même cadre que les scènes, et
 * dedans ce que la salle va vraiment voir. Au survol, le trait se refait.
 */
export function RoundMark({ kind }: { kind: PlayKind }) {
  return (
    <svg className="rm" viewBox="0 0 64 40" aria-hidden="true">
      <rect x="2" y="2" width="60" height="36" rx="7" className="rm-bed" />
      {kind === "question" ? (
        <>
          <path className="rm-fill" d="M15 9h34a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H27l-8 6v-6h-4a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z" />
          <path className="rm-ink" pathLength="1" d="M18 16h22M18 22h13" />
        </>
      ) : null}
      {kind === "sondage" ? (
        <>
          <g className="rm-dim"><rect x="10" y="9" width="44" height="6" rx="3" /><rect x="10" y="17" width="44" height="6" rx="3" /><rect x="10" y="25" width="44" height="6" rx="3" /></g>
          <path className="rm-bar" pathLength="1" d="M13 12h32" /><path className="rm-bar" pathLength="1" d="M13 20h15" /><path className="rm-bar" pathLength="1" d="M13 28h6" />
        </>
      ) : null}
      {kind === "quiz" ? (
        <>
          <g className="rm-dim"><rect x="10" y="8" width="20" height="10" rx="4" /><rect x="34" y="8" width="20" height="10" rx="4" /><rect x="10" y="22" width="20" height="10" rx="4" /></g>
          <rect className="rm-fill" x="34" y="22" width="20" height="10" rx="4" />
          <path className="rm-ink" pathLength="1" d="m39.500 27 3 2.800 6-5.600" />
        </>
      ) : null}
      {kind === "pronostic" ? (
        <>
          <path className="rm-line" pathLength="1" d="M10 20h14c8 0 8-9 17-9h7" />
          <path className="rm-line rm-line--dim" pathLength="1" d="M24 20c8 0 8 9 17 9h7" />
          <circle className="rm-fill" cx="51" cy="11" r="3.600" /><circle className="rm-dot" cx="51" cy="29" r="3.600" />
        </>
      ) : null}
      {kind === "nuage" ? (
        <>
          <path className="rm-word rm-word--1" pathLength="1" d="M20 21h25" /><path className="rm-word" pathLength="1" d="M12 12h9" /><path className="rm-word" pathLength="1" d="M28 11h18" />
          <path className="rm-word" pathLength="1" d="M13 30h15" /><path className="rm-word" pathLength="1" d="M36 30h12" />
        </>
      ) : null}
      {kind === "objectif" ? (
        <>
          <path className="rm-goal" d="M50 7v26" />
          <path className="rm-line" pathLength="1" d="M10 31c10 0 11-7 18-8s9-9 20-10" />
          <path className="rm-fill" d="M50 7h7l-2.200 3 2.200 3h-7z" />
        </>
      ) : null}
      {kind === "tirage" ? (
        <>
          <g className="rm-dim"><rect x="11" y="17" width="12" height="15" rx="3" /><rect x="41" y="17" width="12" height="15" rx="3" /></g>
          <rect className="rm-fill rm-lift" x="26" y="8" width="12" height="15" rx="3" />
          <path className="rm-ink" pathLength="1" d="M29.500 13.500h5M29.500 17.500h3" />
        </>
      ) : null}
      {kind === "epingle" ? (
        <>
          <rect className="rm-dim" x="11" y="13" width="42" height="18" rx="5" />
          <path className="rm-line rm-line--dim" pathLength="1" d="M17 20h16M17 25h10" />
          <circle className="rm-fill" cx="46" cy="11" r="4.200" /><path className="rm-goal" d="M46 15.200V21" />
        </>
      ) : null}
    </svg>
  );
}
