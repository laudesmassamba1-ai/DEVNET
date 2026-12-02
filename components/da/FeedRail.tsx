"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Avatar } from "@/components/Avatar";
import { DaIcon } from "@/components/da/DaIcon";
import { heatmap, todayKey } from "@/lib/gamification";
import type { StoryWithAuthor } from "@/lib/types";
import type { FeedDensity } from "@/lib/ui-preferences";

/** Les quatre niveaux de la grille, en aplats pleins. */
const GRID_LEVEL = ["da-heat0", "da-heat1", "da-heat2", "da-heat3"];

/**
 * Le panneau droit — 275 px de papier posés à droite de la colonne.
 *
 * Trois blocs, dans l'ordre de ce qu'on vient chercher : ce qui monte,
 * qui travaille, ce que j'ai fait. Chacun porte un titre de 2 px
 * d'encre — le rang « bloc » de l'échelle des filets.
 *
 * Une seule règle tient l'ensemble, et c'est elle qui a été ratée deux
 * fois sur les captures précédentes : **la marge pendante**. Les index et
 * les avatars sortent du rectangle de contenu, de 36 px, et s'alignent
 * tous sur la même verticale. Un texte qui ne tombe pas sur cette
 * verticale est un défaut, pas une nuance.
 */
/* Les quatre natures, dans l'ordre de la charte : ce qui s'exécute, ce
   qui se construit, ce qu'on a découvert, ce qui se dit. */
const NATURES = [
  { value: "code", label: "Code" },
  { value: "projet", label: "Projet" },
  { value: "trouvaille", label: "Trouvaille" },
  { value: "texte", label: "Texte" },
] as const;

export function FeedRail({
  density,
  onDensity,
  tags,
  activeDays,
  natures = {},
  nature = "toutes",
  onNature,
  compte = {},
  builders = [],
}: {
  density: FeedDensity;
  onDensity: (value: FeedDensity) => void;
  tags: { tag: string; count: number }[];
  /** Jours où le lecteur a publié (dates réelles de ses posts). */
  activeDays: string[];
  /** Nature dominante de chaque jour actif : la grille se compose avec
     les quatre couleurs de composition, elle ne gradue pas en gris. */
  natures?: Record<string, string>;
  /** La nature filtrée, « toutes » par défaut. Le panneau de natures est
     un filtre, pas une légende : il change ce qui se lit dans la colonne. */
  nature?: "toutes" | "code" | "trouvaille" | "projet" | "texte";
  onNature?: (value: "toutes" | "code" | "trouvaille" | "projet" | "texte") => void;
  /** Combien de publications de chaque nature dans le fil. */
  compte?: Record<string, number>;
  /** Personnes qui ont publié dans les 24 heures, avec leur comptage réel. */
  builders?: {
    authorId: string;
    author: StoryWithAuthor["author"];
    count: number;
  }[];
}) {
  const total = Object.values(compte).reduce((a, b) => a + b, 0);

  const views = [
    { value: "comfortable", label: "Vue cartes", icon: "grid" },
    { value: "compact", label: "Vue compacte", icon: "feed" },
  ] as const;

  /* Le nombre de cases que la grille va montrer : douze semaines de sept
     jours, moins celles de l'avenir. Connu ici, il permet à la légende du
     bloc de dire la géométrie réelle au lieu d'une formule recopiée. */
  const cases = 12 * 7 - (new Date().getDay() + 6) % 7;

  return (
    <div className="da-rail__inner">
      <section className="da-blk" aria-labelledby="da-tags">
        <h2 id="da-tags" className="da-blk__ttl">
          <span>Sujets qui montent</span>
          <span>7 j</span>
        </h2>
        {tags.length === 0 ? (
          <p className="da-blk__vide">Aucun tag pour l’instant.</p>
        ) : (
          <ul className="da-liste">
            {tags.slice(0, 6).map((item, i) => (
              <li key={item.tag}>
                <Link
                  href={`/search?tag=${encodeURIComponent(item.tag)}`}
                  className="da-tr"
                >
                  <span className="da-tr__ix" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="da-tr__nm">#{item.tag}</span>
                  <span className="da-tr__ct">{item.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Les bâtisseurs sont les personnes qui ont publié dans les
          24 heures, avec leur comptage réel. La rangée du haut du fil
          montre la dernière ligne de chacune ; ici on lit qui travaille,
          pas ce qu'ils ont écrit. */}
      {builders.length > 0 && (
        <section className="da-blk" aria-labelledby="da-builders">
          <h2 id="da-builders" className="da-blk__ttl">
            <span>Bâtisseurs actifs</span>
          </h2>
          <ul className="da-liste">
            {builders.slice(0, 5).map((b) => (
              <li key={b.authorId}>
                <Link
                  href={`/u/${b.author?.pseudo ?? ""}`}
                  className="da-p"
                  aria-label={`${b.author?.pseudo ?? "inconnu"}, ${b.count} publication${b.count > 1 ? "s" : ""} dans les 24 heures`}
                >
                  {/* Le chanfrein : 28 px d'avatar coupés à 7 px, soit le
                      côté ÷ φ³. Un rond serait un avatar comme ailleurs ;
                      un angle coupé est une signature. */}
                  <span className="da-p__cham" aria-hidden="true">
                    <Avatar
                      handle={b.author?.pseudo}
                      name={b.author?.prenom}
                      src={b.author?.avatar_url}
                      className="size-full rounded-none border-0"
                    />
                  </span>
                  <span>
                    <span className="da-p__nm">{b.author?.pseudo ?? "inconnu"}</span>
                    <span className="da-p__m">
                      {b.count} contribution{b.count > 1 ? "s" : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="da-blk" aria-labelledby="da-heat">
        <h2 id="da-heat" className="da-blk__ttl">
          <span>Activité</span>
          {/* La légende dit la géométrie réelle de la grille, pas une
              formule de maquette : 21 colonnes, autant de rangs que le
              compte y tient. */}
          <span>21 × {Math.max(1, Math.ceil(cases / 21))}</span>
        </h2>
        <DaHeatmap activeDays={activeDays} natures={natures} />
      </section>

      {/* Les quatre natures de contenu, en quatre carreaux. C'est le
          panneau Mondrian de la référence — mais un carreau qui ne fait
          rien est de la tapisserie : chacun filtre le fil. La couleur du
          plan se lit sur la forme, et le carreau choisi s'inverse, comme
          tout état actif ici. */}
      <section className="da-blk" aria-labelledby="da-natures">
        <h2 id="da-natures" className="da-blk__ttl">
          <span>Natures</span>
          <span>{total}</span>
        </h2>
        <div className="da-nat" role="group" aria-label="Filtrer le fil par nature de contenu">
          {NATURES.map((n) => {
            const on = nature === n.value;
            return (
              <button
                key={n.value}
                type="button"
                className={`da-nat__t${on ? " is-on" : ""}`}
                aria-pressed={on}
                onClick={() => onNature?.(on ? "toutes" : n.value)}
              >
                <span className={`da-nat__g da-nat__g--${n.value}`} aria-hidden="true" />
                <span className="da-nat__n">{n.label}</span>
                <span className="da-nat__c">{compte[n.value] ?? 0}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Le réglage de vue ferme le panneau : c'est un outil, pas une
          information. Placé en tête, il concurrentait ce qu'on vient
          lire. */}
      <section className="da-blk" aria-labelledby="da-display">
        <h2 id="da-display" className="da-blk__ttl">
          <span>Affichage</span>
        </h2>
        <div className="mt-2 flex gap-1">
          {views.map((view) => (
            <button
              key={view.value}
              type="button"
              onClick={() => onDensity(view.value)}
              aria-label={view.label}
              aria-pressed={density === view.value}
              title={view.label}
              /* La vue retenue s'inverse (encre, texte blanc) au lieu de
                 prendre un fond gris : un état choisi n'est pas un état
                 survolé. */
              className={`da-vue${density === view.value ? " da-vue--on" : ""}`}
            >
              <DaIcon name={view.icon} size={16} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * Grille d'activité du lecteur — les mêmes dates que la base.
 * Douze semaines, cases carrées. Les jours vides restent visibles : une
 * grille qui n'en montre que les cases actives ment sur la régularité.
 */
/* La grille d'activité n'est pas un dégradé d'intensité : c'est une
   composition, et ses couleurs disent les natures de contenu du jour. Un
   jour sans rien garde la couleur du filet. C'est la règle de la charte —
   la couleur code, elle ne décore pas — appliquée au seul endroit du
   panneau où elle a une place. */
const NATURE_CLASS: Record<string, string> = {
  code: "n-code",
  projet: "n-projet",
  trouvaille: "n-trouvaille",
  texte: "n-texte",
};

function DaHeatmap({
  activeDays,
  natures,
}: {
  activeDays: string[];
  natures: Record<string, string>;
}) {
  const { cells } = useMemo(() => heatmap(activeDays, todayKey(), 12), [activeDays]);
  const flat = useMemo(() => cells.flat().filter((c) => !c.future), [activeDays]);
  return (
    <div className="da-heat-grid mt-3">
      {flat.map((c) => {
        const nature = natures[c.day];
        return (
          <span
            key={c.day}
            className={`da-heat-cell ${nature ? (NATURE_CLASS[nature] ?? "") : ""}`}
            title={nature ? `${c.day} · ${nature}` : c.day}
          />
        );
      })}
    </div>
  );
}
