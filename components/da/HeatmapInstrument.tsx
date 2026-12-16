"use client";

/**
 * Le calendrier de présence, dessiné comme un relevé.
 *
 * DevNet est un carnet de preuves : ce qu'on publie, on peut le relire. La
 * carte d'activité montrait déjà ces carrés, mais comme une grille. Ici elle
 * devient un **instrument** : les semaines en colonnes, les jours en lignes
 * (donc lundi toujours en haut), un filet tous les sept jours, et les mois
 * écrits là où ils commencent.
 *
 * Ce que ça change à la lecture :
 *
 * - On lit une **saison**, pas une semaine. Une absence se voit comme un
 *   trou dans une trame, pas comme une case vide qu'on ne remarque pas.
 * - La grille est **graduée** : les lignes sont les jours de la semaine.
 *   Une routine — « il publie le mardi soir » — se lit à l'horizontale.
 * - Le survol dit la **date et le compte**, jamais un simple chiffre.
 *
 * Accessible : une vraie `<table>` avec `caption` récapitulatif. Chaque
 * cellule est focusable et nommée pour le lecteur d'écran ; le relevé
 * survit donc sans voir les couleurs.
 *
 * Aucune couleur en dur : les cinq tons viennent des classes `signal`, comme
 * le reste du panneau. Le rouge n'est pas ici une alerte — c'est une mesure.
 */

import { useMemo, useState } from "react";

import { heatLevel } from "@/lib/gamification";

/**
 * Le pas de la trame et la hauteur d'une case.
 *
 * Ils passent par deux variables CSS posées sur la racine du relevé, et non
 * par des valeurs écrites dans les classes : la grille, la graduation et
 * l'échelle dessinent toutes les trois la même trame, et trois longueurs
 * écrites séparément finissent toujours par diverger. Une valeur en dur,
 * ici, serait trois valeurs en dur qui se contredisent.
 */
const GRID_STYLE = { "--cell-step": "3px", "--cell-size": "3px" } as React.CSSProperties;

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const DAY_LABELS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

/** Les cinq tons de l'échelle, alignés sur `heatLevel`. */
const LEVEL_CLASS = [
  "bg-surface-3 border-line",
  "bg-signal/25 border-signal/30",
  "bg-signal/45 border-signal/45",
  "bg-signal/70 border-signal/70",
  "bg-signal border-signal",
] as const;

type Day = { day: string; count: number; label: string; empty: boolean };

const EMPTY: Day = { day: "", count: 0, label: "", empty: true };

function dateOf(day: string): Date {
  return new Date(`${day}T00:00:00`);
}

/** Grille de semaines depuis la liste des jours actifs, du plus ancien au plus récent. */
function toWeeks(days: readonly string[], span: number): { weeks: Day[][]; months: (string | null)[] } {
  if (days.length === 0 || span <= 0) return { weeks: [], months: [] };

  const set = new Set(days);
  const end = new Date();
  end.setHours(0, 0, 0, 0);

  // On remonte `span` jours, puis on recule jusqu'au lundi précédent.
  const start = new Date(end);
  start.setDate(start.getDate() - (span - 1));
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));

  const weeks: Day[][] = [];
  const months: (string | null)[] = [];
  let lastMonth = -1;

  for (let cursor = new Date(start), col = 0; cursor <= end; col++) {
    const week: Day[] = [];
    months[col] = null;

    for (let row = 0; row < 7; row++) {
      if (cursor > end) {
        week.push(EMPTY);
      } else {
        const day = keyOf(cursor);
        week.push({
          day,
          count: set.has(day) ? 1 : 0,
          label: cursor.toLocaleDateString("fr-FR", {
            weekday: "long", day: "numeric", month: "long",
          }),
          empty: false,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    const firstReal = week.find((d) => !d.empty);
    if (!firstReal) break;
    const month = dateOf(firstReal.day).getMonth();
    if (month !== lastMonth) {
      if (col > 0) months[col] = MONTHS[month];
      lastMonth = month;
    }
    weeks.push(week);
  }

  return { weeks, months };
}

function keyOf(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const j = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${j}`;
}

export function HeatmapInstrument({
  activeDays,
  span = 105,
}: {
  /** Les jours où quelque chose a été publié (`YYYY-MM-DD`). */
  activeDays: readonly string[];
  /** Nombre de jours couverts par le relevé. */
  span?: number;
}) {
  const { weeks, months } = useMemo(() => toWeeks(activeDays, span), [activeDays, span]);
  const [hovered, setHovered] = useState<Day | null>(null);

  if (weeks.length === 0) return null;

  const activeInSpan = weeks.flat().filter((d) => !d.empty && d.count > 0).length;
  const since = weeks[0].find((d) => !d.empty);

  return (
    <section
      className="rounded-(--radius-card) border border-line-3 bg-surface p-4 depth-card"
      aria-labelledby="releve-titre"
    >
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="releve-titre" className="label-micro text-chalk-3">
          Relevé de présence
        </h3>
        <p className="tnum font-mono text-12r text-chalk-2">
          {hovered ? (
            <>
              <span className="text-chalk">
                {hovered.count > 0 ? "présent" : "rien"}
              </span>
              <span className="text-chalk-3"> · {hovered.label}</span>
            </>
          ) : (
            <>
              {activeInSpan} jour{activeInSpan > 1 ? "s" : ""} actif{activeInSpan > 1 ? "s" : ""}
              {since && (
                <span className="text-chalk-4">
                  {" · "}depuis le{" "}
                  {dateOf(since.day).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                </span>
              )}
            </>
          )}
        </p>
      </header>

      <div className="flex gap-2" style={GRID_STYLE}>
        {/* La graduation : les jours, du lundi au dimanche. */}
        <div className="flex shrink-0 flex-col gap-(--cell-step) pt-(--cell-step)" aria-hidden="true">
          {DAY_LABELS.map((d) => (
            <span key={d} className="flex h-3 items-center font-mono text-9r leading-none text-chalk-4">
              {d}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto">
          <div
            className="mb-1 grid gap-(--cell-step)"
            style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
            aria-hidden="true"
          >
            {months.map((m, i) => (
              <span key={i} className="truncate font-mono text-9r leading-none text-chalk-4">
                {m}
              </span>
            ))}
          </div>

          <table className="w-full border-separate border-spacing-(--cell-step)">
            <caption className="sr-only">
              Présence sur {span} jours : {activeInSpan} jours actifs depuis le{" "}
              {since ? dateOf(since.day).toLocaleDateString("fr-FR") : "début"}.
              Les lignes sont les jours de la semaine, du lundi au dimanche.
            </caption>
            <tbody>
              {Array.from({ length: 7 }, (_, row) => (
                <tr key={row}>
                  {weeks.map((week, w) => {
                    const cell = week[row];
                    if (cell.empty) {
                      return <td key={w} className="p-0"><span className="block h-3 w-full" /></td>;
                    }
                    const level = heatLevel(cell.count);
                    const spoken = `${cell.label} — ${cell.count > 0 ? "présent" : "aucun geste"}`;
                    return (
                      <td key={w} className="p-0">
                        <button
                          type="button"
                          onMouseEnter={() => setHovered(cell)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(cell)}
                          onBlur={() => setHovered(null)}
                          aria-label={spoken}
                          title={spoken}
                          className={`block h-3 w-full border transition-transform hover:scale-110 ${LEVEL_CLASS[level]}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <footer className="mt-3 flex items-center justify-end gap-1.5 border-t border-line-2 pt-2.5">
        <span className="font-mono text-9r text-chalk-4">rien</span>
        {LEVEL_CLASS.map((cls, i) => (
          <span key={i} className={`block size-2.5 border ${cls}`} aria-hidden="true" />
        ))}
        <span className="font-mono text-9r text-chalk-4">beaucoup</span>
      </footer>
    </section>
  );
}
