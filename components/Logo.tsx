/**
 * Marque DevNet : l'ancien logo `>_` orange, celui des captures de référence.
 * Carré orange à coins arrondis, chevron et curseur sombres. Statique,
 * sans dégradé ni animation, lisible à 20 px comme à 64 px.
 */
export function Logo({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="var(--or)" />
      <path
        d="M8 10l6 6-6 6M16 22h8"
        stroke="var(--ink)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
