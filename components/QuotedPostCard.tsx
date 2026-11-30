"use client";

import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { domainOf } from "@/lib/link-preview";
import { timeAgo } from "@/lib/utils";
import type { QuotedPost } from "@/lib/types";

/**
 * Aperçu d'une publication citée.
 *
 * Une citation n'est pas un embed : on ne rejoue pas la carte entière
 * (actions, compteurs, commentaires) dans une carte. On montre ce qui
 * permet de reconnaître le propos — l'auteur, le texte, un aperçu de
 * code ou de lien — et le parent porte le clic vers l'original.
 *
 * Le bloc est volontairement **non interactif** : utilisé dans le
 * compositeur, il ne doit pas naviguer pendant qu'on écrit. C'est le
 * parent qui décide du geste.
 */
export function QuotedPostCard({ post }: { post: QuotedPost }) {
  const author = post.author;
  const name = author?.prenom ?? "Publication supprimée";
  const pseudo = author?.pseudo ?? "";
  const color = author?.avatar_color ?? "av-sage";

  return (
    <div
      className="rounded-(--radius-input) border border-line-2 bg-surface/70
        px-3 py-2.5 transition-colors duration-(--d-fast)"
    >
      <div className="flex items-center gap-2">
        <Avatar
          name={name}
          color={color}
          src={author?.avatar_url}
          className="size-7"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-13 font-semibold text-chalk">
            {name}
            {pseudo ? (
              <span className="ml-1.5 font-mono text-11 font-normal text-chalk-4">
                @{pseudo}
              </span>
            ) : null}
          </p>
          <p className="font-mono text-11 text-chalk-4">
            {timeAgo(post.created_at)}
          </p>
        </div>
        <Icon name="reply" size={12} className="text-chalk-4" />
      </div>

      {post.text ? (
        <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words text-13
          leading-normal text-chalk-2">
          {post.text}
        </p>
      ) : null}

      {post.has_code && post.code ? (
        <pre className="mt-2 line-clamp-3 overflow-hidden whitespace-pre-wrap
          break-words rounded-(--radius-chip) border border-line/70
          bg-void/40 px-2 py-1.5 font-mono text-11 leading-normal text-chalk-3">
          {post.code}
        </pre>
      ) : null}

      {post.link_url ? (
        <span className="mt-2 flex items-center gap-1.5 font-mono text-11 text-chalk-4">
          <Icon name="link" size={9} strokeWidth={2} />
          <span className="truncate">
            {post.link_site || domainOf(post.link_url)}
            {post.link_title ? ` · ${post.link_title}` : ""}
          </span>
        </span>
      ) : null}

      {post.media_url && post.media_type === "image" ? (
        <div
          aria-hidden="true"
          className="mt-2 h-24 w-full rounded-(--radius-chip) border
            border-line/70 bg-surface-2 bg-cover bg-center"
          style={{ backgroundImage: `url("${post.media_url}")` }}
        />
      ) : null}

      {post.gif_url ? (
        <div
          aria-hidden="true"
          className="mt-2 h-24 w-full rounded-(--radius-chip) border
            border-line/70 bg-surface-2 bg-contain bg-center bg-no-repeat"
          style={{ backgroundImage: `url("${post.gif_url}")` }}
        />
      ) : null}
    </div>
  );
}
