/** Les listes de membres (migration 126) : un fil à part, choisi à la main. */
import { api, usingDemoData } from "@/lib/api/client";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import { withQuotedPosts } from "@/lib/quoted-posts";
import type { PostWithAuthor, UserLite } from "@/lib/types";

export type UserList = { id: string; owner_id: string; name: string; description: string; is_public: boolean; created_at: string; members: string[] };
const COLUMNS = "id, owner_id, name, description, is_public, created_at";

async function withMembers(rows: Omit<UserList, "members">[]): Promise<UserList[]> {
  if (rows.length === 0) return [];
  const { data } = await api.from("user_list_members").select("list_id, user_id").in("list_id", rows.map((one) => one.id));
  const links = (data as { list_id: string; user_id: string }[] | null) ?? [];
  return rows.map((one) => ({ ...one, members: links.filter((link) => link.list_id === one.id).map((link) => link.user_id) }));
}

export async function fetchLists(owner: string): Promise<{ lists: UserList[]; error: string | null }> {
  if (usingDemoData()) return { lists: [], error: null };
  const { data, error } = await api.from("user_lists").select(COLUMNS).eq("owner_id", owner).order("created_at", { ascending: false });
  return { lists: await withMembers((data as Omit<UserList, "members">[] | null) ?? []), error: error?.message ?? null };
}

export async function fetchList(id: string): Promise<{ list: UserList; people: UserLite[]; posts: PostWithAuthor[] } | null> {
  const { data } = await api.from("user_lists").select(COLUMNS).eq("id", id).maybeSingle();
  if (!data) return null;
  const [list] = await withMembers([data as Omit<UserList, "members">]);
  if (list.members.length === 0) return { list, people: [], posts: [] };
  const [people, posts] = await Promise.all([
    api.from("users").select(AUTHOR_COLUMNS).in("id", list.members),
    api.from("posts").select(`*, author:users!posts_author_id_fkey(${AUTHOR_COLUMNS})`).in("author_id", list.members).order("created_at", { ascending: false }).limit(40),
  ]);
  return { list, people: (people.data as UserLite[] | null) ?? [], posts: await withQuotedPosts((posts.data as PostWithAuthor[] | null) ?? []) };
}

export async function saveList(owner: string, id: string | null, values: { name: string; description: string; is_public: boolean }): Promise<string | null> {
  const row = { ...values, name: values.name.trim(), description: values.description.trim() };
  const { error } = id ? await api.from("user_lists").update(row).eq("id", id) : await api.from("user_lists").insert({ ...row, owner_id: owner });
  return error?.message ?? null;
}
export async function dropList(id: string): Promise<string | null> {
  const { error } = await api.from("user_lists").delete().eq("id", id);
  return error?.message ?? null;
}
export async function setInList(list: string, user: string, inside: boolean): Promise<string | null> {
  const { error } = inside
    ? await api.from("user_list_members").insert({ list_id: list, user_id: user })
    : await api.from("user_list_members").delete().eq("list_id", list).eq("user_id", user);
  return error && !/duplicate|23505/i.test(error.message) ? error.message : null;
}
