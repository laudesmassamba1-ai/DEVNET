import { Icon } from "@/components/Icon";

export function ApplyAction({
  seeking,
  mine,
  onClick,
}: {
  seeking: boolean;
  mine: boolean;
  onClick: () => void;
}) {
  if (mine) {
    return (
      <span className="meta">Ton projet</span>
    );
  }
  if (!seeking) {
    return (
      <span className="meta">Recrutement clos</span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn pri"
      style={{ height: 38, padding: "0 16px", fontSize: 13.5 }}
    >
      <Icon name="send" size={14} strokeWidth={2} />
      Postuler
    </button>
  );
}

export function CompatibilityBadge({
  score,
  tone,
  label,
}: {
  score: number;
  tone: "ok" | "warn" | "danger";
  label: string;
}) {
  const color = tone === "ok" ? "var(--g)" : tone === "warn" ? "var(--a)" : "var(--c)";
  return (
    <span
      title={`Compatibilité ${score} % — ${label}. Calculée sur le langage, le rôle cherché et le niveau d'étude de ton profil.`}
      className="dn-match"
      style={{ "--pc": score, "--dot": color } as React.CSSProperties}
    >
      <i aria-hidden="true" />
      <span><b>{score} %</b> compatible</span>
    </span>
  );
}
