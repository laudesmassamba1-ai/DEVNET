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
 * Les frères gardent l'ordre chronologique, ou celui que `order` donne.
 */
export function buildCommentThreads(rows: CommentWithAuthor[], order?: (rows: CommentWithAuthor[]) => CommentWithAuthor[]): CommentThreadNode[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const safeParent = new Map<string, string>();
  const chronological = [...rows].sort((a, b) =>
    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );

  /* Les nœuds qui appartiennent à un cycle de `parent_id`. On coupe les
     arêtes internes au cycle, pas celles qui descendent d'un de ses nœuds :
     un enfant d'un cycle reste attaché à sa racine visible. */
  const cyclic = new Set<string>();
  for (const row of chronological) {
    const seen = new Map<string, number>();
    const path: string[] = [];
    let cursor: string | null | undefined = row.id;
    for (let guard = 0; cursor && guard <= rows.length; guard++) {
      const at = seen.get(cursor);
      if (at !== undefined) {
        for (let index = at; index < path.length; index += 1) cyclic.add(path[index]);
        break;
      }
      seen.set(cursor, path.length);
      path.push(cursor);
      cursor = byId.get(cursor)?.parent_id;
    }
  }

  for (const row of chronological) {
    const candidate = row.parent_id;
    if (!candidate || !byId.has(candidate)) continue;
    if (cyclic.has(row.id) && cyclic.has(candidate)) continue;
    safeParent.set(row.id, candidate);
  }

  const nodes = new Map<string, CommentThreadNode>();
  for (const comment of chronological) {
    nodes.set(comment.id, { comment, children: [] });
  }

  const roots: CommentThreadNode[] = [];
  for (const comment of order ? order(chronological) : chronological) {
    const node = nodes.get(comment.id)!;
    const parentId = safeParent.get(comment.id);
    const parent = parentId ? nodes.get(parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  return roots;
}
