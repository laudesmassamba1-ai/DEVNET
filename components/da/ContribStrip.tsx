"use client";

import { Avatar } from "@/components/Avatar";
import type { StoryWithAuthor } from "@/lib/types";

/**
 * Dernières contributions des 24 h, en pastilles.
 *
 * Ne montre que de vraies personnes : les auteurs viennent des stories
 * (jamais de pseudo inventé, §7.3). Si personne n'a publié, rien ne s'affiche.
 */
export function ContribStrip({
  contributors,
  me,
  onOpen,
  onPublish,
}: {
  contributors: { authorId: string; author: StoryWithAuthor["author"] }[];
  me: { pseudo?: string | null; prenom?: string | null; avatar_url?: string | null } | null;
  onOpen: (authorId: string) => void;
  onPublish?: () => void;
}) {
  if (contributors.length === 0 && !me) return null;

  return (
    <section aria-labelledby="contrib-title" className="mb-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="contrib-title" className="text-14 text-chalk">
          Dernières contributions
        </h2>
        <span className="font-mono text-12 text-chalk-4">24 h</span>
      </div>

      <ul className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {me && (
          <li className="shrink-0">
            <button
              type="button"
              onClick={onPublish}
              disabled={!onPublish}
              aria-label="Vous, publier une contribution"
              className="flex shrink-0 items-center gap-2 rounded-(--radius-chip) border border-line bg-surface px-2.5 py-1.5 transition-colors hover:border-or disabled:opacity-60"
            >
              <span className="size-5 shrink-0 rounded-full border-[1.5px] border-or bg-transparent" aria-hidden="true" />
              <span className="font-mono text-12 text-chalk">vous</span>
            </button>
          </li>
        )}

        {contributors.map((c) => {
          const name = c.author?.pseudo ?? "inconnu";
          return (
            <li key={c.authorId} className="shrink-0">
              <button
                type="button"
                onClick={() => onOpen(c.authorId)}
                aria-label={`Voir les contributions de ${name}`}
                className="flex shrink-0 items-center gap-2 rounded-(--radius-chip) border border-line bg-surface px-2.5 py-1.5 transition-colors hover:border-or"
              >
                <span className="flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-or p-px">
                  <Avatar
                    handle={c.author?.pseudo}
                    name={c.author?.prenom}
                    src={c.author?.avatar_url}
                    className="size-full rounded-full border-0"
                  />
                </span>
                <span className="font-mono text-12 text-chalk">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
