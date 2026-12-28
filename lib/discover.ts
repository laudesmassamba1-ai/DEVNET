import { api, usingDemoData } from "@/lib/api/client";
import { AUTHOR_COLUMNS } from "@/lib/social";
import { fetchCommunities, fetchMyCommunityIds } from "@/lib/communities";
import { fetchDiscoverProjects } from "@/lib/repo";
import type { Community, PostWithAuthor, Project, User } from "@/lib/types";

const PROOF_COLUMNS = `id, text, title, lang, code, diff, output, has_code, likes, comments, created_at, author:users!posts_author_id_fkey(${AUTHOR_COLUMNS})`;

export interface Discover {
  proofs: PostWithAuthor[];
  ateliers: Project[];
  cercles: Community[];
  joined: Set<string>;
}

/** Les dernières publications qui portent du code. */
async function fetchProofs(): Promise<PostWithAuthor[]> {
  const { data } = await api
    .from("posts")
    .select(PROOF_COLUMNS)
    .eq("has_code", true)
    .order("created_at", { ascending: false })
    .limit(18);
  let rows = (data as PostWithAuthor[] | null) ?? [];
  /* La démonstration ne remplit pas `has_code` : on trie sur place. */
  if (rows.length === 0 && usingDemoData()) {
    const latest = await api.from("posts").select(PROOF_COLUMNS).order("created_at", { ascending: false }).limit(24);
    rows = ((latest.data as PostWithAuthor[] | null) ?? []).filter((post) => post.has_code || Boolean(post.code));
  }
  return rows.filter((post) => post.author).slice(0, 8);
}

/** Tout ce qu'affiche Explorer, et rien d'autre : quatre lectures en parallèle. */
export async function fetchDiscover(me: User | null): Promise<Discover> {
  const [proofs, projects, communities, joined] = await Promise.all([
    fetchProofs(),
    fetchDiscoverProjects(),
    fetchCommunities(),
    me ? fetchMyCommunityIds(me.id) : Promise.resolve(new Set<string>()),
  ]);
  const weight = (project: Project) => project.demand_languages.length * 2 + project.demand_roles.length;
  return {
    proofs,
    ateliers: projects
      .filter((project) => project.seeking)
      .sort((a, b) => weight(b) - weight(a) || b.created_at.localeCompare(a.created_at))
      .slice(0, 4),
    cercles: communities.slice(0, 4),
    joined,
  };
}
