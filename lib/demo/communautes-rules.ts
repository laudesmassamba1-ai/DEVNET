/**
 * Les règles des communautés (migration 148) sur le store local : qui lit, qui
 * écrit, et ce que la base ajoute ou refuse autour d'une ligne.
 */
import type { DemoStore, Row } from "./store";

const now = () => new Date().toISOString();
export const communityMember = (store: DemoStore, community: unknown, user: unknown): Row | undefined =>
  store.community_members.find((one) => one.community_id === community && one.user_id === user);
export const leadsCommunity = (store: DemoStore, community: unknown, user: unknown): boolean =>
  ["owner", "moderator"].includes(String(communityMember(store, community, user)?.role));
export const managesCommunityContent = (store: DemoStore, community: unknown, user: unknown): boolean =>
  Boolean(
    store.communities.find((one) => one.id === community && one.created_by === user)
    || communityMember(store, community, user)?.can_manage_content === true
  );
export const readsCommunity = (store: DemoStore, community: unknown, user: unknown): boolean => {
  const row = store.communities.find((one) => one.id === community);
  return Boolean(row) && (row?.visibility !== "private" || row.created_by === user || Boolean(communityMember(store, community, user)));
};
export const banOf = (store: DemoStore, community: unknown, user: unknown): Row | undefined =>
  store.community_bans.find((one) => one.community_id === community && one.user_id === user && (!one.until || Date.parse(String(one.until)) > Date.now()));
export const noteCommunity = (store: DemoStore, community: unknown, actor: unknown, action: string, target: unknown = null, detail = "") =>
  store.community_log.push({ id: crypto.randomUUID(), community_id: community, actor_id: actor, target_id: target, action, detail: detail.slice(0, 300), created_at: now() });

type Rules = Record<string, (row: Row, me: string, store: DemoStore) => boolean>;
const staff = (row: Row, me: string, store: DemoStore) => leadsCommunity(store, row.community_id, me);
const reader = (row: Row, me: string, store: DemoStore) => readsCommunity(store, row.community_id, me);
const postOf = (store: DemoStore, id: unknown) => store.posts.find((one) => one.id === id);
const seesPost = (row: Row | undefined, me: string, store: DemoStore) =>
  Boolean(row) && (!row?.community_id || (readsCommunity(store, row.community_id, me) && (!row.state || row.author_id === me || leadsCommunity(store, row.community_id, me))));

export const COMMUNITY_READ: Rules = {
  posts: (row, me, store) => seesPost(row, me, store),
  comments: (row, me, store) => {
    const post = postOf(store, row.post_id);
    return (!post || seesPost(post, me, store)) && (!row.state || row.author_id === me || leadsCommunity(store, post?.community_id, me));
  },
  community_rules: reader, community_flairs: reader, community_pages: reader,
  community_bans: staff, community_reports: staff, community_log: staff,
  community_requests: (row, me, store) => row.user_id === me || staff(row, me, store),
  community_invites: (row, me, store) => row.user_id === me || staff(row, me, store),
  comment_votes: (row, me) => row.user_id === me,
};
export const COMMUNITY_UPDATE: Rules = {
  comments: (row, me) => row.author_id === me && !row.state,
  community_members: (row, me, store) => row.user_id === me || staff(row, me, store),
  community_rules: (row, me, store) => managesCommunityContent(store, row.community_id, me), community_flairs: (row, me, store) => managesCommunityContent(store, row.community_id, me), community_pages: (row, me, store) => managesCommunityContent(store, row.community_id, me),
  comment_votes: (row, me) => row.user_id === me,
};
export const COMMUNITY_DELETE: Rules = {
  community_rules: (row, me, store) => managesCommunityContent(store, row.community_id, me), community_flairs: (row, me, store) => managesCommunityContent(store, row.community_id, me), community_pages: (row, me, store) => managesCommunityContent(store, row.community_id, me),
  community_requests: (row, me, store) => row.user_id === me || staff(row, me, store),
  community_invites: (row, me, store) => row.user_id === me || staff(row, me, store),
  comment_votes: (row, me) => row.user_id === me,
};
export const COMMUNITY_DEFAULTS: Record<string, (row: Row) => void> = {
  comments: (row) => { Object.assign(row, { score: 0, state: "", state_note: "", pinned: false, edited_at: null }); row.parent_id ??= null; row.gif_url ??= ""; row.sticker_id ??= null; },
  community_members: (row) => { Object.assign(row, { flair_id: null, notify: false, can_manage_content: false, seen_at: now() }); },
  community_rules: (row) => { row.body ??= ""; row.position ??= 0; },
  community_flairs: (row) => { row.tone ??= 0; row.staff_only ??= false; row.position ??= 0; },
  community_pages: (row) => { row.body ??= ""; row.position ??= 0; row.updated_at = now(); },
};

const CAPS: Record<string, number> = { community_rules: 15, community_flairs: 40, community_pages: 30 };
const WORD: Record<string, string> = { community_rules: "regle", community_flairs: "etiquette", community_pages: "guide" };
const TEAM_FLAIR = "cette étiquette est réservée à l'équipe";

function flairProblem(store: DemoStore, community: unknown, me: string, row: Row): string | null {
  const flair = store.community_flairs.find((one) => one.id === row.flair_id && one.community_id === community && one.kind === "post");
  if (row.flair_id && !flair) row.flair_id = null;
  const team = leadsCommunity(store, community, me);
  if (flair?.staff_only && !team) return TEAM_FLAIR;
  const needed = store.communities.find((one) => one.id === community)?.flair_required && store.community_flairs.some((one) => one.community_id === community && one.kind === "post" && !one.staff_only);
  return !row.flair_id && needed && !team ? "choisis une étiquette" : null;
}

/** Pourquoi la base refuserait cette ligne, ou `null`. Complète aussi la ligne, comme elle le fait. */
export function refuseCommunityRow(table: string, row: Row, me: string, store: DemoStore): string | null {
  if (CAPS[table]) {
    if (!managesCommunityContent(store, row.community_id, me)) return "réservé au créateur ou aux personnes autorisées";
    return (store[table as "community_rules"]).filter((one) => one.community_id === row.community_id).length >= CAPS[table] ? `${CAPS[table]} au plus` : null;
  }
  if (table === "community_members") {
    if (row.user_id !== me || row.role !== "member") return "refusé";
    if (banOf(store, row.community_id, me)) return "tu es exclu de cette communauté";
    const place = store.communities.find((one) => one.id === row.community_id);
    return place?.visibility === "private" && !store.community_invites.some((one) => one.community_id === row.community_id && one.user_id === me) ? "refusé" : null;
  }
  if (table === "posts") {
    Object.assign(row, { state: "", state_note: "", locked: false, answer_id: null });
    row.flair_id ??= null;
    const copied = row.reposted_post_id ? store.communities.find((one) => one.id === postOf(store, row.reposted_post_id)?.community_id) : null;
    if (copied?.visibility === "private") return "une publication privée ne se republie pas";
    if (!row.community_id) return null;
    const place = store.communities.find((one) => one.id === row.community_id);
    const mine = communityMember(store, row.community_id, me);
    if (!place || banOf(store, row.community_id, me) || (place.visibility !== "public" && !mine)) return "refusé";
    const kept = store.posts.filter((one) => one.community_id === place.id && one.author_id === me && !one.state).length;
    if (!leadsCommunity(store, place.id, me) && (place.approval === "tous" || (place.approval === "nouveaux" && kept < 3))) row.state = "attente";
    return flairProblem(store, place.id, me, row);
  }
  if (table === "comments") {
    const post = postOf(store, row.post_id);
    if (!post?.community_id) return null;
    if (banOf(store, post.community_id, me)) return "tu es exclu de cette communauté";
    if (leadsCommunity(store, post.community_id, me)) return null;
    return post.locked ? "les commentaires sont fermés" : post.state && post.author_id !== me ? "cette publication n'est plus ouverte" : null;
  }
  return table === "comment_votes" && row.user_id !== me ? "refusé" : null;
}

/** Une modification : ce qui se garde, ce qui se refuse. `next` est corrigé sur place. */
export function keepCommunityRow(table: string, was: Row, next: Row, me: string, store: DemoStore): string | null {
  if (table === "comments") {
    for (const key of ["post_id", "author_id", "parent_id", "created_at", "score", "state", "state_note", "pinned"]) next[key] = was[key];
    next.edited_at = next.text !== was.text ? now() : was.edited_at ?? null;
  } else if (table === "comment_votes") {
    const row = store.comments.find((one) => one.id === was.comment_id);
    if (row) row.score = Number(row.score ?? 0) + Number(next.vote) - Number(was.vote);
  } else if (table === "posts") {
    if (was.community_id && next.flair_id !== was.flair_id) return flairProblem(store, was.community_id, me, next);
  } else if (table === "community_members") {
    const owner = store.communities.find((one) => one.id === was.community_id)?.created_by === me;
    if (next.can_manage_content !== was.can_manage_content && !owner) return "seul le créateur peut déléguer cette permission";
    const role = communityMember(store, was.community_id, me)?.role;
    if (next.role !== was.role) {
      if (role !== "owner" || was.role === "owner" || !["moderator", "member"].includes(String(next.role))) return "réservé au créateur";
      noteCommunity(store, was.community_id, me, "role", was.user_id, String(next.role));
    }
    if (next.flair_id && next.flair_id !== was.flair_id) {
      const flair = store.community_flairs.find((one) => one.id === next.flair_id && one.community_id === was.community_id && one.kind === "member");
      if (!flair) next.flair_id = null;
      else if (flair.staff_only && !leadsCommunity(store, was.community_id, me)) return TEAM_FLAIR;
    }
  } else if (table === "communities") noteCommunity(store, was.id, me, "reglages");
  else if (WORD[table]) {
    if (table === "community_pages") next.updated_at = now();
    if (Object.keys(next).some((key) => !["position", "updated_at"].includes(key) && next[key] !== was[key])) noteCommunity(store, was.community_id, me, WORD[table], null, String(next.title ?? next.name));
  }
  return null;
}

/** Ce que la base refuse de laisser partir. */
export function refuseCommunityDrop(table: string, rows: Row[], me: string | null, store: DemoStore): string | null {
  if (table !== "community_members") return null;
  for (const row of rows) {
    if (row.user_id === me) { if (row.role === "owner") return "donne d'abord la communauté à quelqu'un"; }
    else if (row.role === "owner" || (row.role === "moderator" && communityMember(store, row.community_id, me)?.role !== "owner")) return "réservé au créateur";
  }
  return null;
}
export function afterCommunityDrop(table: string, rows: Row[], store: DemoStore): void {
  for (const row of rows) {
    if (table === "comment_votes") {
      const said = store.comments.find((one) => one.id === row.comment_id);
      if (said) said.score = Number(said.score ?? 0) - Number(row.vote);
    } else if (table === "communities") {
      for (const post of store.posts) if (post.community_id === row.id && (row.visibility === "private" || post.state)) post.visibility = "prive";
    } else if (table === "community_flairs") {
      for (const one of [...store.posts, ...store.community_members]) if (one.flair_id === row.id) one.flair_id = null;
    }
  }
}
export function afterCommunityRows(table: string, rows: Row[], store: DemoStore): void {
  for (const row of rows) {
    if (table === "comment_votes") {
      const said = store.comments.find((one) => one.id === row.comment_id);
      if (said) said.score = Number(said.score ?? 0) + Number(row.vote);
    } else if (table === "community_members") {
      const other = (one: Row) => one.community_id !== row.community_id || one.user_id !== row.user_id;
      store.community_invites = store.community_invites.filter(other);
      store.community_requests = store.community_requests.filter(other);
    } else if (WORD[table]) noteCommunity(store, row.community_id, null, `${WORD[table]}_plus`, null, String(row.title ?? row.name));
  }
}
