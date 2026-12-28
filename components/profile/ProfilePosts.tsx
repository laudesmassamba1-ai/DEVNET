"use client";

import { PostsSkeleton } from "@/components/Skeleton";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CommentsPanel } from "@/components/CommentsPanel";
import { PostCard } from "@/components/PostCard";
import { PostOwnerTools } from "@/components/PostOwnerTools";
import { usePostActions } from "@/hooks/usePostActions";
import { movePostScore, usePostGestures } from "@/hooks/usePostGestures";
import { fetchProjectsForPosts } from "@/lib/repo";
import type { PostWithAuthor } from "@/lib/types";

type Rows = PostWithAuthor[] | null;

/** Les publications d'un profil : les mêmes cartes et gestes que le fil. */
export function ProfilePosts({
  me,
  posts,
  onChange,
  onReload,
  mine,
  empty,
}: {
  me: string | null;
  posts: Rows;
  onChange: (edit: (rows: Rows) => Rows) => void;
  onReload: () => void | Promise<void>;
  mine: boolean;
  empty: React.ReactNode;
}) {
  const router = useRouter();
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [projects, setProjects] = useState<Map<string, { id: string; name: string; emoji: string }>>(new Map());
  const ids = (posts ?? []).map((post) => post.id).join(",");

  useEffect(() => {
    if (!ids) return;
    let alive = true;
    void fetchProjectsForPosts(ids.split(",")).then((rows) => {
      if (alive) setProjects(new Map([...rows].map(([id, p]) => [id, { id: p.id, name: p.name, emoji: p.emoji }])));
    });
    return () => {
      alive = false;
    };
  }, [ids]);

  const { propsFor } = usePostGestures({
    me: me ?? undefined,
    posts,
    onScore: (id, delta) => onChange((rows) => (rows ? movePostScore(rows, id, delta) : rows)),
  });
  const actions = usePostActions({
    meId: me ?? undefined,
    onDeleted: onReload,
    onUpdated: (id, text) =>
      onChange((rows) => rows?.map((post) => (post.id === id ? { ...post, text } : post)) ?? rows),
  });

  return (
    <div className="pfh-posts">
      {posts === null ? <PostsSkeleton /> : null}
      {posts?.length === 0 ? empty : null}
      {posts?.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          meId={me}
          {...propsFor(post.id)}
          onQuoted={() => void onReload()}
          onOpenComments={setCommentsFor}
          onOpenProfile={(pseudo) => router.push(`/u/${pseudo}`)}
          project={projects.get(post.id) ?? null}
          onOpenProject={(id) => router.push(`/projects/${id}`)}
          isMine={actions.isMine(post)}
          {...actions.cardProps}
        />
      ))}
      <PostOwnerTools actions={actions} />
      <CommentsPanel
        postId={commentsFor}
        open={commentsFor !== null}
        onClose={() => setCommentsFor(null)}
        me={me}
        canModerate={mine}
      />
    </div>
  );
}
