"use client";

import { Icon } from "@/components/Icon";
import { ThemePicker } from "@/components/ThemePicker";
import type { ThemeId } from "@/lib/themes";
import type { FeedDensity, MotionLevel } from "@/lib/ui-preferences";

type Props = {
  theme: ThemeId;
  onTheme: (value: ThemeId) => void;
  themeMessage: string;
  feedDensity: FeedDensity;
  onDensity: (value: FeedDensity) => void;
  motionLevel: MotionLevel;
  onMotionLevel: (value: MotionLevel) => void;
  motionMessage: string;
  motionError: string;
};

/** Thème et rythme de lecture : deux réglages d'appareil, isolés de la page. */
export function AppearanceSettings({
  theme,
  onTheme,
  themeMessage,
  feedDensity,
  onDensity,
  motionLevel,
  onMotionLevel,
  motionMessage,
  motionError,
}: Props) {
  return (
    <>
          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="sun" size={18} strokeWidth={2} />
              Thème de l’app
            </h2>
            <p className="mt-2 text-13 leading-relaxed text-chalk-3">
              Deux habillages, une seule application : la charte papier et le
              classique orange sur noir. Mêmes écrans, mêmes fonctions — la
              fenêtre de prévisualisation montre le fil dans chaque thème, et
              ta sélection s’applique aussitôt.
            </p>
            {themeMessage ? (
              <p role="status" className="mt-3 text-12 text-ok">
                {themeMessage}
              </p>
            ) : null}
            <ThemePicker value={theme} onChange={onTheme} className="mt-4" />
            <p className="mt-3 text-12 text-chalk-4">
              Le thème est enregistré sur cet appareil : chaque appareil garde
              son réglage.
            </p>
          </section>

          <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
              <Icon name="settings" size={18} strokeWidth={2} />
              Lecture du fil
            </h2>
            <p className="mt-1 text-13 text-chalk-3">
              La densité change la quantité d’information affichée par
              publication, sans toucher aux cibles tactiles.
            </p>
            <fieldset className="mt-6">
              <legend className="label text-chalk-3">Densité du fil</legend>
              <p className="mt-1 text-12 text-chalk-4">
                Le choix est appliqué au prochain affichage du fil.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {([
                  ["comfortable", "Confortable"],
                  ["compact", "Compacte"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onDensity(value)}
                    aria-pressed={feedDensity === value}
                    className={`min-h-(--h-tap) rounded-(--radius-input) border px-3
                      text-13 font-semibold ${
                        feedDensity === value
                          ? "border-signal bg-signal text-void"
                          : "border-line-3 bg-surface text-chalk hover:border-signal"
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-5 border-t border-line-2 pt-4">
              <legend className="text-13 font-semibold text-chalk">Mouvement de l’interface</legend>
              <p className="mt-1 text-12 text-chalk-4">
                Trois niveaux, du plus calme au plus vivant. Les indicateurs
                de chargement restent toujours visibles : « ça travaille »
                est une information.
              </p>
              {motionMessage || motionError ? (
                <p
                  role={motionError ? "alert" : "status"}
                  className={`mt-3 text-12 ${motionError ? "text-warn" : "text-ok"}`}
                >
                  {motionError || motionMessage}
                </p>
              ) : null}
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {([
                  ["sobre", "Sobre", "Tout est coupé, l’interface est figée."],
                  ["essentiel", "Essentiel", "Entrées et actions restent, l’ambiance continue disparaît."],
                  ["standard", "Standard", "La grammaire de mouvement complète."],
                ] as const).map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onMotionLevel(value)}
                    aria-pressed={motionLevel === value}
                    className={`flex min-h-(--h-tap) flex-col items-start rounded-(--radius-input) border px-3 py-2
                      text-left text-13 font-semibold ${
                        motionLevel === value
                          ? "border-signal bg-signal text-void"
                          : "border-line-3 bg-surface text-chalk hover:border-signal"
                      }`}
                  >
                    {label}
                    <span
                      className={`mt-0.5 font-normal leading-(--lh-label) ${
                        motionLevel === value ? "text-void/80" : "text-chalk-4"
                      }`}
                    >
                      {hint}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
          </section>

    </>
  );
}
