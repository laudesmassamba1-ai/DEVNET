import type { CommentWithAuthor } from "@/lib/types";

export interface CommentThreadNode {
  comment: CommentWithAuthor;
  children: CommentThreadNode[];
}

/**
 * Reconstitue une arborescence à partir des lignes comments.parent_id.
 *
 * Les parents absents deviennent des racines visibles. Une relation qui
 * créerait un cycle est ignorée plutôt que de faire planter le rendu.
 * Les frères gardent l'ordre chronologique pour conserver la lecture.
 */
export function buildCommentThreads(rows: CommentWithAuthor[]): CommentThreadNode[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const safeParent = new Map<string, string>();
  const chronological = [...rows].sort((a, b) =>
    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );

  for (const row of chronological) {
    const candidate = row.parent_id;
    if (!candidate || !byId.has(candidate)) continue;

    const visited = new Set<string>([row.id]);
    let cursor: string | null | undefined = candidate;
    let cyclic = false;
    for (let guard = 0; cursor && guard <= rows.length; guard++) {
      if (visited.has(cursor)) {
        cyclic = true;
        break;
      }
      visited.add(cursor);
      cursor = byId.get(cursor)?.parent_id;
    }
    if (!cyclic) safeParent.set(row.id, candidate);
  }

  const nodes = new Map<string, CommentThreadNode>();
  for (const comment of chronological) {
    nodes.set(comment.id, { comment, children: [] });
  }

  const roots: CommentThreadNode[] = [];
  for (const comment of chronological) {
    const node = nodes.get(comment.id)!;
    const parentId = safeParent.get(comment.id);
    const parent = parentId ? nodes.get(parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  return roots;
}
