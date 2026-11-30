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
      <span className="font-mono text-12 text-chalk-4">votre projet</span>
    );
  }
  if (!seeking) {
    return (
      <span className="font-mono text-12 text-chalk-4">recrutement clos</span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="mo-press inline-flex h-(--h-tap) items-center justify-center gap-2
        rounded-(--radius-input) border border-signal bg-signal px-4
        text-15 font-bold text-void shadow-sh-2"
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
  const color =
    tone === "ok" ? "text-chalk border-line-3 bg-surface-2"
    : tone === "warn" ? "text-chalk-2 border-line-3 bg-surface-2"
    : "text-danger border-danger/40 bg-danger/8";

  /* Le chiffre et son unité tiennent ensemble. Séparés en « 23 » puis
     « % COMPAT. », ils se lisaient comme deux informations : une valeur
     sans unité, et une étiquette sans valeur — et l'orange du niveau « ok »
     faisait d'une mesure anodine une alerte. « Compatibilité » passe en
     libellé, l'explication du calcul dans l'infobulle. */
  return (
    <span
      title={`Compatibilité ${score} % — ${label}. Calculée sur le langage, le rôle cherché et le niveau d'étude de votre profil.`}
      className={`shrink-0 rounded-(--radius-input) border px-2 py-1 text-center ${color}`}
    >
      <span className="tnum block font-display text-15 font-bold leading-none">
        {score} %
      </span>
      <span className="mt-0.5 block font-mono text-12 uppercase tracking-[0.08em] text-chalk-4">
        compatibilité
      </span>
    </span>
  );
}
