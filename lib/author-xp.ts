import { api } from "@/lib/api/client";
import { xpByAuthor, type XpActivityRow } from "@/lib/xp-by-author";
import type { AuthorWithBadge } from "@/lib/types";

export { xpByAuthor };
export type { XpActivityRow };

/** Nombre de lignes d'activité lues au plus par auteur et par source. */
export const AUTHOR_ACTIVITY_LIMIT = 5000;

type AuthorRow = { author_id: string | null; author: AuthorWithBadge | null };

export async function loadAuthorXp(
  ids: readonly (string | null | undefined)[],
): Promise<Map<string, number>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();

  const [posts, messages] = await Promise.all([
    api
      .from("posts")
      .select("id, author_id, has_code, likes, created_at")
      .in("author_id", unique)
      .order("created_at", { ascending: false })
      .limit(AUTHOR_ACTIVITY_LIMIT),
    api
      .from("group_messages")
      .select("id, author_id, is_code, created_at, event, webhook_id")
      .in("author_id", unique)
      .order("created_at", { ascending: false })
      .limit(AUTHOR_ACTIVITY_LIMIT),
  ]);

  // Une lecture partielle produirait un palier inférieur au vrai : on
  // préfère ne rien savoir, et l'écran retombe sur le cachet de base.
  if (posts.error || messages.error) return new Map();

  return xpByAuthor(
    (posts.data ?? []) as XpActivityRow[],
    // Une arrivée ou un robot n'est pas un message que quelqu'un a écrit.
    ((messages.data ?? []) as (XpActivityRow & { event?: string | null; webhook_id?: string | null })[]).filter((one) => !one.event && !one.webhook_id),
  );
}

export async function withAuthorXp<T extends AuthorRow>(rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  /* Le score ne sert qu'au palier du cachet, et seuls les comptes vérifiés en
     portent un : lire toute l'activité des autres retardait le fil pour rien. */
  const xp = await loadAuthorXp(rows.map((r) => (r.author?.verified ? r.author_id : null)));
  if (xp.size === 0) return rows;
  return rows.map((row) => {
    const value = row.author_id ? xp.get(row.author_id) : undefined;
    if (!row.author || value === undefined) return row;
    return { ...row, author: { ...row.author, xp: value } };
  });
}
