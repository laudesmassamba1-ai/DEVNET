import { Logo } from "@/components/Logo";

/**
 * Le chargement montre la marque : la tuile respire et la flamme tourne
 * autour. En mouvement réduit, elle reste posée.
 */
export function LoadingLogo({
  size = "md",
  className = "",
  ariaLabel = "Chargement",
}: {
  size?: "sm" | "md";
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <span
      className={`loading-logo inline-flex items-center justify-center ${className}`}
      role="status"
      aria-label={ariaLabel}
    >
      <Logo size={size === "sm" ? 20 : 48} />
    </span>
  );
}
