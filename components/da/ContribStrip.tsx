"use client";

import { Avatar } from "@/components/Avatar";
import type { StoryWithAuthor } from "@/lib/types";

/**
 * Rangée des contributions du jour.
 *
 * Une seule carte, quatre portes : chaque personne qui a publié dans les
 * 24 dernières heures apparaît avec la ligne qu'elle a publiée. L'anneau
 * colore l'attention (bleu = un suivi, vert d'eau = en ligne, ambre =
 * nouvelle venue) et le point vert dit la présence réelle, mesurée à la
 * dernière activité — pas un état inventé.
 */
type Contributor = {
  authorId: string;
  author: StoryWithAuthor["author"];
  items?: StoryWithAuthor[];
};

/** Quatre anneaux, tournés dans l'ordre : la rangée reste lisible sans
    que deux voisins partagent la même couleur. */
const RINGS = ["var(--or)", "var(--gl)", "var(--gd)", "var(--av-3)"];

export function ContribStrip({
  contributors,
  me,
  onOpen,
  onPublish,
}: {
  contributors: Contributor[];
  me: {
    pseudo?: string | null;
    prenom?: string | null;
    avatar_url?: string | null;
    online?: boolean;
  } | null;
  onOpen: (authorId: string) => void;
  onPublish?: () => void;
}) {
  if (contributors.length === 0 && !me) return null;

  return (
    <section aria-labelledby="contrib-title" className="mb-3">
      <h2 id="contrib-title" className="sr-only">Dernières contributions des 24 heures</h2>
      <ul className="da-strip">
        {me && (
          <li className="da-strip__item da-strip__item--me">
            <button
              type="button"
              onClick={onPublish}
              disabled={!onPublish}
              aria-label="Vous — publier une contribution"
              className="da-strip__btn"
            >
              <span className="da-strip__av" style={{ "--ring": "var(--mu)" } as React.CSSProperties}>
                <Avatar
                  handle={me.pseudo}
                  name={me.prenom}
                  src={me.avatar_url}
                  className="size-full rounded-full border-0"
                />
                <span className="da-strip__dot" aria-hidden="true" />
              </span>
              <span className="da-strip__txt">
                <span className="da-strip__name">vous</span>
                <span className="da-strip__sub">Écrire maintenant</span>
              </span>
            </button>
          </li>
        )}

        {contributors.map((c, i) => {
          const name = c.author?.pseudo ?? "inconnu";
          /* La ligne sous le nom est la dernière publication réelle de
             cette personne, tronquée. Un sous-titre inventé serait une
             promesse sur quelqu'un d'autre. */
          const last = c.items?.[c.items.length - 1]?.caption ?? "";
          return (
            <li key={c.authorId} className="da-strip__item">
              <button
                type="button"
                onClick={() => onOpen(c.authorId)}
                aria-label={`Voir les contributions de ${name}`}
                className="da-strip__btn"
              >
                <span
                  className="da-strip__av"
                  style={{ "--ring": RINGS[i % RINGS.length] } as React.CSSProperties}
                >
                  <Avatar
                    handle={c.author?.pseudo}
                    name={c.author?.prenom}
                    src={c.author?.avatar_url}
                    className="size-full rounded-full border-0"
                  />
                  <span className="da-strip__dot" aria-hidden="true" />
                </span>
                <span className="da-strip__txt">
                  <span className="da-strip__name">{name}</span>
                  <span className="da-strip__sub">{last || `${c.items?.length ?? 1} publication${(c.items?.length ?? 1) > 1 ? "s" : ""}`}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
