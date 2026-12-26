"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { FxIcon } from "./flamme/FxIcon";
import { cascade } from "./Motion";
import { readSeenStoryIds, SEEN_EVENT } from "@/lib/stories";
import type { LiveWithHost, StoryWithAuthor, User } from "@/lib/types";

/**
 * Stories DevNet — ce que le réseau a écrit dans les dernières 24 h.
 *
 * L'analogie Instagram est assumée : un rail horizontal de cercles, un
 * lecteur plein écran avec des barres de progression. Mais le contenu
 * n'est pas un statut décoratif : c'est une **vraie ligne** de `stories`,
 * avec une échéance. Une story vide n'existe pas — l'écran refuse de la
 * publier, et il n'y a dès lors rien à afficher.
 *
 * ## Un cercle par personne, une série par personne
 *
 * La table autorise plusieurs stories du même auteur ; le rail les
 * regroupe donc sous un seul cercle, et le lecteur déroule la série de
 * cette personne. C'est ce qui évite un rail où quelqu'un qui publie
 * trois fois occupe trois places, poussant les autres hors de l'écran.
 */

/**
 * Regroupe les stories par auteur, en gardant l'ordre d'arrivée.
 *
 * L'entrée est triée du plus récent au plus ancien : la personne qui
 * vient de publier passe donc en tête. À l'intérieur d'une série,
 * l'ordre est **chronologique** — c'est l'ordre dans lequel on la
 * regarde.
 */
export function groupStoriesByAuthor(
  stories: StoryWithAuthor[],
): { authorId: string; author: StoryWithAuthor["author"]; items: StoryWithAuthor[] }[] {
  const order: string[] = [];
  const groups = new Map<string, StoryWithAuthor[]>();

  for (const s of stories) {
    if (!groups.has(s.author_id)) order.push(s.author_id);
    const list = groups.get(s.author_id) ?? [];
    list.push(s);
    groups.set(s.author_id, list);
  }

  return order.map((authorId) => {
    const items = [...(groups.get(authorId) ?? [])].sort((a, b) =>
      a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0,
    );
    return { authorId, author: items[0]?.author ?? null, items };
  });
}

export function StoryRail({
  stories,
  me,
  viewer,
  lives = [],
  onOpen,
  onPublish,
  onLive,
}: {
  stories: StoryWithAuthor[];
  /** Le lecteur — pour marquer sa propre story d'un signe distinct. */
  me: string | null;
  /** Son visage, pour « Ta story » tant que rien n'est en ligne. */
  viewer?: User | null;
  onOpen: (authorId: string) => void;
  /** Les directs en cours : ils passent devant les statuts. */
  lives?: LiveWithHost[];
  /** Ouvre la feuille « Lancer un direct ». */
  onLive?: () => void;
  /** Ouvre la feuille de publication ; absent = on ne propose pas d'écrire. */
  onPublish?: () => void;
}) {
  const groups = groupStoriesByAuthor(stories);

  /**
   * Ce que cet appareil a déjà vu.
   *
   * Le serveur ne peut pas répondre à cette question : la table des vues
   * n'est lisible que par l'auteur. Le rail lit donc la mémoire locale, et
   * se met à jour quand le lecteur referme une story — sans recharger le
   * fil pour une information qui tient dans un `Set`.
   */
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const sync = () => setSeenIds(readSeenStoryIds());
    sync();
    window.addEventListener(SEEN_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SEEN_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // Sans story et sans possibilité d'en publier, le rail n'a rien à dire :
  // un titre « Dernières contributions » au-dessus du vide serait du bruit.
  if (groups.length === 0 && !onPublish) return null;

  const mine = groups.find((g) => g.authorId === me);

  const self = mine?.author ?? viewer ?? null;

  return (
    <section aria-label="Stories">
      <h2 className="sr-only">Stories des dernières 24 heures</h2>
      <div className="stories" data-overflow-ok>
        {/* Ta story passe en tête : c'est l'action. Si une story est déjà en
            ligne, le cercle l'ouvre et la pastille « + » en ajoute une. */}
        {onPublish && (
          <div className="story dn-story-me">
            <button
              type="button"
              className="story"
              onClick={() => (mine && me ? onOpen(me) : onPublish())}
            >
              <span className={`ring${mine ? "" : " me"}`}>
                <Avatar
                  handle={self?.pseudo}
                  name={self?.prenom}
                  color={self?.avatar_color}
                  src={self?.avatar_url}
                  px={59}
                />
                {mine ? null : (
                  <span className="plus" aria-hidden="true">
                    <Icon name="plus" size={13} />
                  </span>
                )}
              </span>
              <small>Ta story</small>
            </button>
            {mine && (
              <button
                type="button"
                className="dn-story-add"
                onClick={onPublish}
                aria-label="Ajouter une story"
              >
                <span className="plus" aria-hidden="true">
                  <Icon name="plus" size={13} />
                </span>
              </button>
            )}
          </div>
        )}

        {onLive ? (
          <button type="button" className="story" onClick={onLive}>
            <span className="ring dn-story-live"><FxIcon name="live" size={28} /></span>
            <small>Direct</small>
          </button>
        ) : null}

        {lives.map((live) => (
          <Link key={live.id} href={`/live/${live.id}`} className="story" aria-label={`${live.host?.prenom ?? "Quelqu'un"} est en direct : ${live.title}`}>
            <span className="ring dn-story-on">
              <Avatar handle={live.host?.pseudo} name={live.host?.prenom} color={live.host?.avatar_color} src={live.host?.avatar_url} px={59} />
              <em aria-hidden="true">Direct</em>
            </span>
            <small>{live.host?.pseudo ?? "?"}</small>
          </Link>
        ))}

        {groups
          .filter((g) => !(onPublish && g.authorId === me))
          .map((g, i) => {
            const unseen = g.items.some((story) => !seenIds.has(story.id));
            const n = g.items.length;
            return (
              <button
                key={g.authorId}
                type="button"
                onClick={() => onOpen(g.authorId)}
                aria-label={`Story de ${g.author?.prenom ?? "quelqu'un"}, ${n} statut${n > 1 ? "s" : ""}, ${unseen ? "statut non vu" : "statut déjà vu"}`}
                className={`story${unseen ? "" : " seen"}`}
                style={{ animationDelay: `${cascade(i, 40, 400)}ms` }}
              >
                <span className={`ring${unseen ? "" : " seen"}`}>
                  <Avatar
                    handle={g.author?.pseudo}
                    name={g.author?.prenom}
                    color={g.author?.avatar_color}
                    src={g.author?.avatar_url}
                    px={59}
                  />
                </span>
                <small>{g.author?.pseudo ?? "?"}</small>
              </button>
            );
          })}
      </div>
    </section>
  );
}

