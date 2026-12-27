"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";

import { CommentsPanel } from "@/components/CommentsPanel";
import { FxIcon } from "@/components/flamme/FxIcon";

import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { useSession } from "@/hooks/useSession";
import { usePostActions } from "@/hooks/usePostActions";
import { usePostGestures } from "@/hooks/usePostGestures";
import { fetchPostById } from "@/lib/social";
import { fetchProjectForPost } from "@/lib/repo";
import type { PostWithAuthor, Project } from "@/lib/types";

/**
 * Le lien permanent d'une publication.
 *
 * `/post/p-1`. Cette page existe pour une raison précise : une
 * notification de like ou de mention doit mener **à la publication**,
 * pas au fil où elle défile peut-être trois pages plus bas. C'est la
 * seule façon, pour la notification, d'être autre chose qu'un
 * pense-bête qui donne soif d'information.
 *
 * C'est aussi l'adresse qu'on copie quand on partage — le fil n'est pas
 * une adresse de partage, il change de contenu toutes les cinq
 * minutes.
 *
 * Le reste est le fil, à l'identique : même carte, mêmes commentaires,
 * mêmes actions d'auteur. Une page qui refait sa propre version de la
 * carte de publication divergerait d'elle en trois mois — donc elle
 * n'en fait pas, elle la réutilise.
 */
export default function PostPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { profile } = useSession();

  const [post, setPost] = useState<PostWithAuthor | null>(null);
  const [missing, setMissing] = useState(false);
  const [project, setProject] = useState<Project | null>(null);

  const id = params.id;
  /* Le bouton « commenter » de la carte ne peut plus ouvrir un fil déjà
     visible : il y descend. Un id DOM suffit, pas d'état React. */
  const threadId = `thread-${id}`;
  const postActions = usePostActions({
    meId: profile?.id,
    onDeleted: () => router.push("/feed"),
  });

  const load = useCallback(async () => {
    if (!id) return;

    const found = await fetchPostById(id);
    if (!found) {
      setMissing(true);
      return;
    }

    setPost(found);
    setMissing(false);
    setProject(await fetchProjectForPost(id));
  }, [id]);

  useEffect(() => {
    // `setPost(null)` et `setMissing(false)` au corps de l'effet	sont des
    // cascades : la lecture asynchrone ci-dessous remplace naturellement
    // l'ancien état, et l'écran en attente le masque déjà par son
    // état null — pas d'état intermédiaire à poser en plus.
    (async () => {
      await load();
    })();
  }, [load]);

  const shown = useMemo(() => (post ? [post] : null), [post]);
  /* Les gestes de la carte — vote, réaction, reprise, signet — sont ceux
     de tous les écrans : un seul hook les tient. */
  const { propsFor } = usePostGestures({
    me: profile?.id,
    posts: shown,
    onScore: (postId, delta) =>
      setPost((prev) => (prev && prev.id === postId ? { ...prev, likes: (prev.likes ?? 0) + delta } : prev)),
    onReposted: (postId, now, repostId) => {
      // Retirer la reprise qui est elle-même la publication affichée la
      // supprime : rester sur une carte morte serait une impasse.
      if (!now && repostId === postId) router.push("/feed");
    },
  });

  return (
    <AppShell
      title="Publication"
      path={`~/post/${id}`}
    >
      <div>
        {post === null && !missing && (
          <p className="meta" style={{ padding: "24px 16px" }}>Ouverture de la publication…</p>
        )}

        {missing && (
          <div className="rcard" style={{ margin: "8px 16px", display: "grid", gap: 10, justifyItems: "start" }}>
            <h3 className="disp">Publication introuvable</h3>
            <p className="meta">Elle a été supprimée, ou le lien est incorrect.</p>
            <button
              type="button"
              onClick={() => router.push("/feed")}
              className="btn out"
              style={{ height: 38, padding: "0 16px", fontSize: 13 }}
            >
              Retour au fil
            </button>
          </div>
        )}

        {post && (
          <>
            <PostCard
              post={post}
              meId={profile?.id ?? null}
              {...propsFor(post.id)}
              onQuoted={() => void load()}
              onOpenComments={() =>
                document
                  .getElementById(threadId)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)}
              project={project ? { id: project.id, name: project.name, emoji: project.emoji, default_branch: project.default_branch } : null}
              onOpenProject={(projectId) => router.push(`/projects/${projectId}`)}
              isMine={postActions.isMine(post)}
              {...postActions.cardProps}
            />

            <PostOwnerTools actions={postActions} />

            <CommentsPanel
              postId={post.id}
              open
              onClose={() => {}}
              me={profile?.id ?? null}
              canModerate={post.author_id === profile?.id}
              variant="inline"
              anchorId={threadId}
            />
          </>
        )}
      </div>
    </AppShell>
  );
}