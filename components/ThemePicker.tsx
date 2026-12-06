"use client";

/**
 * Le choix du thème — deux cartes, deux fenêtres de prévisualisation.
 *
 * Chaque carte présente le thème **dans ses couleurs réelles** (la fenêtre
 * de `components/ThemePreview.tsx`) et dit ce qu'il change. Sélectionner
 * une carte applique le thème aussitôt : l'écran derrière le sélecteur est
 * la vraie prévisualisation, celle qu'on ne peut pas dessiner en double —
 * c'est le contrat de `onChange`, tenu par `hooks/useTheme.ts`.
 *
 * Composant contrôlé : l'écran garde la valeur (`value`) et décide où la
 * mémoriser ; le sélecteur ne connaît que la sélection.
 */
import { ThemePreview } from "@/components/ThemePreview";
import { Tilt } from "@/components/Motion";
import { Icon } from "@/components/Icon";
import { THEMES, type ThemeId } from "@/lib/themes";

export function ThemePicker({
  value,
  onChange,
  className = "",
}: {
  value: ThemeId;
  onChange: (id: ThemeId) => void;
  className?: string;
}) {
  function select(id: ThemeId) {
    // L'application immédiate est la prévisualisation : le sélecteur ne
    // montre pas un rendu hypothétique, il habille l'appareil. C'est
    // `onChange` qui applique — ici, on ne fait que choisir.
    onChange(id);
  }

  return (
    <fieldset className={className}>
      <legend className="sr-only">Thème de l’application</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {THEMES.map((theme) => {
          const selected = value === theme.id;
          return (
            /* L'inclinaison : la carte répond au pointeur. C'est ici qu'on
               choisit une *matière* — deux cartes qui s'enfoncent sous la
               souris disent la profondeur mieux qu'une légende. `max={4}`
               reste sous le seuil où le texte se déforme. */
            <Tilt key={theme.id} max={4} className="min-w-0">
              <button
                type="button"
                onClick={() => select(theme.id)}
                aria-pressed={selected}
                className={`lift-press h-full w-full min-w-0 overflow-hidden rounded-(--radius-card) border p-3 text-left transition-[border-color,transform] duration-(--d-fast) ${
                  selected
                    ? "border-signal bg-surface shadow-sh-3"
                    : "border-line-3 bg-surface shadow-sh-1 hover:border-signal hover:shadow-sh-2"
                }`}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="block">
                    <span className="block text-13 font-bold text-chalk">{theme.name}</span>
                    <span className="mt-0.5 block text-12 text-chalk-3">{theme.tagline}</span>
                  </span>
                  <span
                    className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                      selected ? "bg-signal text-void" : "border border-line-3 text-transparent"
                    }`}
                  >
                    <Icon name="check" size={11} strokeWidth={2.6} />
                  </span>
                </span>

                <ThemePreview theme={theme.id} className="mt-2.5" />

                <span className="mt-2.5 block text-12 leading-relaxed text-chalk-2">
                  {theme.description}
                </span>
              </button>
            </Tilt>
          );
        })}
      </div>
    </fieldset>
  );
}