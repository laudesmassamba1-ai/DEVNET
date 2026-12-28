"use client";

import { Avatar } from "@/components/Avatar";
import { PostShareButton } from "@/components/PostShareButton";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { Sticker, type StickerTone } from "@/components/flamme/Sticker";
import { badgeFor, xpOf } from "@/lib/verification";
import { timeAgo } from "@/lib/utils";
import type { PostWithAuthor } from "@/lib/types";

/** Une couleur par nature de publication. */
const KIND_TONE: Record<string, StickerTone> = { Code: 2, Projet: 1, Trouvaille: 5 };

/**
 * L'en-tête et la rangée d'actions d'une publication sous le thème
 * « flamme », sortis de `PostCard` pour qu'il reste sous 800 lignes.
 * Ils ne portent aucun état : `PostCard` garde le vote, le menu, les
 * signets et la republication.
 */

export function FxPostHead({
  post,
  name,
  pseudo,
  kindLabel,
  onOpenProfile,
  onMenu,
}: {
  post: PostWithAuthor;
  name: string;
  pseudo: string;
  kindLabel: string;
  onOpenProfile?: (pseudo: string) => void;
  onMenu: () => void;
}) {
  const author = post.author;
  return (
        <div className="fx-ph">
          <Avatar
            name={name}
            handle={pseudo}
            color={author?.avatar_color}
            src={author?.avatar_url}
            size="md"
            className="fx-ph__av"
          />
          <div className="fx-ph__who">
            {pseudo ? (
              <button
                type="button"
                onClick={() => onOpenProfile?.(pseudo)}
                className="fx-ph__name relative z-1"
              >
                {name}
                {author?.verified && (
                  <VerifiedBadge tier={badgeFor(author, xpOf(author))} size="inline" />
                )}
              </button>
            ) : (
              <b className="fx-ph__name">{name}</b>
            )}{" "}
            <span className="fx-meta">
              {pseudo ? `@${pseudo} · ` : ""}
              {timeAgo(post.created_at)}
            </span>
          </div>
          {/* « Texte » ne disait rien qu'on ne voie : seules les natures qui
              apprennent quelque chose gardent leur étiquette. */}
          {kindLabel === "Texte" ? null : <Sticker tone={KIND_TONE[kindLabel] ?? 4}>{kindLabel}</Sticker>}
          <button
            type="button"
            onClick={onMenu}
            aria-label="Plus d'actions"
            className="fx-ib relative z-1"
          >
            <FxIcon name="more" size={20} />
          </button>
        </div>
  );
}

export function FxPostActs({
  post,
  origin,
  liked,
  likes,
  comments,
  reposted,
  bookmarked,
  onVote,
  voteDirection = null,
  onVoteDirection,
  onOpenComments,
  onRepost,
  onBookmark,
}: {
  post: PostWithAuthor;
  origin: string;
  liked: boolean;
  likes: number;
  comments: number;
  reposted: boolean;
  bookmarked: boolean;
  onVote: () => void;
  /**
   * Le sens du vote du lecteur (migration 111) : 1 = haut, −1 = bas.
   * Sans `onVoteDirection` (base sans migration), le bas ne s'affiche
   * pas et la carte garde le like simple.
   */
  voteDirection?: 1 | -1 | null;
  onVoteDirection?: (direction: 1 | -1) => void;
  onOpenComments?: (id: string) => void;
  onRepost?: (id: string) => void;
  onBookmark?: (id: string) => void;
}) {
  /* Le bas de la maquette : `.vote.down` — fond cramoisi doux, score et
     geste en encre rouge, icône pleine avec le même pop que le haut. */
  const down = voteDirection === -1;
  const up = liked && !down;
  return (
        <div className="fx-acts relative">
          <div className={`fx-vote${up ? " fx-vote--up" : ""}${down ? " fx-vote--down" : ""}`}>
            <button
              type="button"
              className="fx-vote__u"
              onClick={() => {
                if (onVoteDirection) onVoteDirection(1);
                else onVote();
              }}
              aria-pressed={up}
              aria-label={up ? "Retirer mon vote" : "Voter pour"}
            >
              <FxIcon name="up" size={19} full={up} />
            </button>
            <span className="fx-vote__sc tnum">
              <Swap>{likes}</Swap>
            </span>
            {/* Le bas de la maquette : meme pastille, geste a droite du
                score, etat `.down` — fond cramois doux, encre rouge. */}
            {onVoteDirection ? (
              <button
                type="button"
                className="fx-vote__d"
                onClick={() => onVoteDirection(-1)}
                aria-pressed={down}
                aria-label={down ? "Retirer mon vote négatif" : "Voter contre"}
              >
                <FxIcon name="down" size={19} full={down} from="top" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="fx-act"
            onClick={() => onOpenComments?.(post.id)}
            aria-label={`${comments} commentaire${comments === 1 ? "" : "s"}`}
          >
            <FxIcon name="msg" size={19} />
            <Swap>{comments}</Swap>
          </button>
          <button
            type="button"
            className={`fx-act fx-act--rp${reposted ? " fx-act--on" : ""}`}
            onClick={() => onRepost?.(post.id)}
            aria-pressed={reposted}
            aria-label={reposted ? "Retirer de mon fil" : "Republier"}
            title={reposted ? "Retirer de mon fil" : "Republier dans mon fil"}
          >
            <FxIcon name="repost" size={19} />
          </button>
          <span className="fx-acts__grow" />
          <button
            type="button"
            className={`fx-act${bookmarked ? " fx-act--on" : ""}`}
            onClick={() => onBookmark?.(post.id)}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? "Retirer des signets" : "Enregistrer"}
          >
            <FxIcon name="bookmark" size={19} full={bookmarked} />
          </button>
          <PostShareButton
            flamme
            title={post.text || post.link_title || "Publication DevNet"}
            url={`${origin}/post/${post.id}`}
          />
        </div>
  );
}
