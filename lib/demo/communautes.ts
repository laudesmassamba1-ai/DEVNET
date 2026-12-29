/** Les fonctions des communautés (migration 148), rejouées sur le store local. Mêmes refus, mêmes phrases. */
import { slugify } from "@/lib/groups/channels";
import { notifyDemo } from "./query";
import { banOf, communityMember, leadsCommunity, noteCommunity, readsCommunity } from "./communautes-rules";
import { loadSessionId } from "./session";
import { getStore, save, type DemoStore, type Row } from "./store";

class Refusal extends Error {}
const refuse = (text: string): never => { throw new Refusal(text); };
const now = () => new Date().toISOString();
const at = (value: unknown) => (value ? Date.parse(String(value)) : 0);
type Ctx = { store: DemoStore; me: string; args: Record<string, unknown> };

const lead = ({ store, me }: Ctx, community: unknown) => { if (!leadsCommunity(store, community, me)) refuse("réservé à l'équipe"); };
const face = (store: DemoStore, id: unknown) => {
  const user = store.users.find((one) => one.id === id);
  return user ? { id: user.id, prenom: user.prenom, pseudo: user.pseudo, avatar_color: user.avatar_color, avatar_url: user.avatar_url ?? "" } : null;
};
const not = (community: unknown, user: unknown) => (one: Row) => one.community_id !== community || one.user_id !== user;
const enter = (store: DemoStore, community: unknown, user: unknown) => {
  if (!communityMember(store, community, user)) store.community_members.push({ community_id: community, user_id: user, role: "member", joined_at: now(), flair_id: null, notify: false, can_manage_content: false, seen_at: now() });
  store.community_invites = store.community_invites.filter(not(community, user));
  store.community_requests = store.community_requests.filter(not(community, user));
};
const heat = (post: Row) => Math.sign(Number(post.likes ?? 0)) * Math.log10(Math.max(Math.abs(Number(post.likes ?? 0)) + Number(post.comments ?? 0) * 0.5, 1)) + at(post.created_at) / 1000 / 45_000;
const ORDER: Record<string, (post: Row) => number> = { nouveau: (one) => at(one.created_at), top: (one) => Number(one.likes ?? 0), discute: (one) => Number(one.comments ?? 0), chaud: heat };

const CALLS: Record<string, (ctx: Ctx) => unknown> = {
  create_community: ({ store, me, args }) => {
    const name = String(args.p_name ?? "").trim();
    if (name.length < 3 || name.length > 60) refuse("le nom fait entre 3 et 60 caractères");
    const base = slugify(name) || "communaute";
    let slug = base;
    for (let n = 2; store.communities.some((one) => one.slug === slug); n++) slug = `${base}-${n}`;
    const id = crypto.randomUUID();
    store.communities.push({
      id, slug, name, description: String(args.p_about ?? "").trim(), rules: "", icon: "grid", topic: String(args.p_topic ?? ""), visibility: args.p_visibility, created_by: me, member_count: 1, created_at: now(),
      photo_url: args.p_photo ?? "", banner_url: "", approval: "libre", flair_required: args.p_model === "entraide", welcome: "",
    });
    store.community_members.push({ community_id: id, user_id: me, role: "owner", joined_at: now(), flair_id: null, notify: false, can_manage_content: false, seen_at: now() });
    const flair = (kind: string, label: string, tone: number, position: number) => store.community_flairs.push({ id: crypto.randomUUID(), community_id: id, kind, name: label, tone, staff_only: false, position });
    const rule = (title: string, body: string, position: number) => store.community_rules.push({ id: crypto.randomUUID(), community_id: id, title, body, position });
    if (args.p_model === "entraide") {
      flair("post", "Question", 2, 1); flair("post", "Bug", 6, 2); flair("post", "Ressource", 4, 3); flair("member", "Débutant", 3, 1); flair("member", "Confirmé", 5, 2);
      rule("Donne le code et le message d'erreur", "Colle le code en bloc, pas en capture.", 1); rule("Une question par publication", "", 2); rule("On répond sans se moquer", "", 3);
    } else if (args.p_model === "projets") {
      flair("post", "Je montre", 1, 1); flair("post", "Avis demandé", 2, 2); flair("post", "Je cherche quelqu'un", 5, 3);
      rule("Montre quelque chose qu'on peut essayer", "Un lien, un dépôt ou une capture.", 1); rule("Dis ce que tu veux savoir", "Les avis seront plus utiles.", 2);
    }
    return slug;
  },
  community_card: ({ store, me, args }) => {
    const row = store.communities.find((one) => one.slug === args.p_slug);
    if (!row) return null;
    const ban = banOf(store, row.id, me);
    return {
      id: row.id, slug: row.slug, name: row.name, description: row.description, photo_url: row.photo_url, topic: row.topic, visibility: row.visibility, member_count: store.community_members.filter((one) => one.community_id === row.id).length,
      asked: store.community_requests.some((one) => one.community_id === row.id && one.user_id === me), invited: store.community_invites.some((one) => one.community_id === row.id && one.user_id === me),
      ban: ban ? { reason: ban.reason, until: ban.until } : null,
    };
  },
  my_communities: ({ store, me }) => store.community_members.filter((one) => one.user_id === me).map((one) => ({
    id: one.community_id, role: one.role, notify: Boolean(one.notify), flair_id: one.flair_id ?? null, can_manage_content: Boolean(one.can_manage_content || store.communities.find((community) => community.id === one.community_id)?.created_by === me),
    fresh: store.posts.filter((p) => p.community_id === one.community_id && !p.state && p.author_id !== me && at(p.created_at) > at(one.seen_at)).length,
    waiting: one.role === "member" ? 0 : store.posts.filter((p) => p.community_id === one.community_id && p.state === "attente").length
      + new Set(store.community_reports.filter((r) => r.community_id === one.community_id && !r.handled_at).map((r) => r.post_id ?? r.comment_id)).size
      + store.community_requests.filter((r) => r.community_id === one.community_id).length,
  })),
  see_community: ({ store, me, args }) => { const row = communityMember(store, args.p_community, me); if (row) row.seen_at = now(); save(store); return null; },
  community_feed: ({ store, me, args }) => {
    const mine = new Set(store.community_members.filter((one) => one.user_id === me).map((one) => one.community_id));
    const words = String(args.p_words ?? "").trim().toLowerCase();
    const days = Number(args.p_days ?? 0);
    const order = ORDER[String(args.p_sort ?? "chaud")] ?? heat;
    const offset = Number(args.p_offset ?? 0);
    return store.posts.filter((p) => p.community_id && !p.state && readsCommunity(store, p.community_id, me) && (args.p_community ? p.community_id === args.p_community : mine.size === 0 || mine.has(p.community_id)))
      .filter((p) => !days || at(p.created_at) > Date.now() - days * 86_400_000).filter((p) => !args.p_flair || p.flair_id === args.p_flair)
      .filter((p) => !words || `${p.title ?? ""} ${p.text ?? ""}`.toLowerCase().includes(words))
      .sort((a, b) => order(b) - order(a) || at(b.created_at) - at(a.created_at)).slice(offset, offset + Number(args.p_limit ?? 20)).map((p) => p.id);
  },
  request_community: ({ store, me, args }) => {
    if (banOf(store, args.p_community, me)) refuse("tu es exclu de cette communauté");
    if (communityMember(store, args.p_community, me)) refuse("déjà membre");
    if (!store.community_requests.some((one) => one.community_id === args.p_community && one.user_id === me)) store.community_requests.push({ community_id: args.p_community, user_id: me, note: String(args.p_note ?? "").trim(), created_at: now() });
    return null;
  },
  answer_community_request: (ctx) => {
    const { store, me, args } = ctx;
    lead(ctx, args.p_community);
    if (args.p_accept) enter(store, args.p_community, args.p_user);
    store.community_requests = store.community_requests.filter(not(args.p_community, args.p_user));
    noteCommunity(store, args.p_community, me, args.p_accept ? "accepte" : "refuse", args.p_user);
    return null;
  },
  invite_to_community: (ctx) => {
    const { store, me, args } = ctx;
    const place = store.communities.find((one) => one.id === args.p_community);
    if (place?.visibility === "private") lead(ctx, args.p_community);
    else if (!communityMember(store, args.p_community, me)) refuse("réservé aux membres");
    if (communityMember(store, args.p_community, args.p_user)) refuse("déjà membre");
    if (banOf(store, args.p_community, args.p_user)) refuse("cette personne est exclue");
    if (!store.community_invites.some((one) => one.community_id === args.p_community && one.user_id === args.p_user)) store.community_invites.push({ community_id: args.p_community, user_id: args.p_user, by_id: me, created_at: now() });
    return null;
  },
  ban_community_member: (ctx) => {
    const { store, me, args } = ctx;
    lead(ctx, args.p_community);
    const role = communityMember(store, args.p_community, args.p_user)?.role;
    if (role === "owner" || (role === "moderator" && communityMember(store, args.p_community, me)?.role !== "owner")) refuse("réservé au créateur");
    const away = not(args.p_community, args.p_user);
    store.community_bans = store.community_bans.filter(away);
    store.community_bans.push({ community_id: args.p_community, user_id: args.p_user, by_id: me, reason: String(args.p_reason ?? ""), until: args.p_days ? new Date(Date.now() + Number(args.p_days) * 86_400_000).toISOString() : null, created_at: now() });
    store.community_members = store.community_members.filter(away);
    store.community_requests = store.community_requests.filter(away);
    noteCommunity(store, args.p_community, me, "exclu", args.p_user, String(args.p_reason ?? ""));
    return null;
  },
  unban_community_member: (ctx) => {
    lead(ctx, ctx.args.p_community);
    ctx.store.community_bans = ctx.store.community_bans.filter(not(ctx.args.p_community, ctx.args.p_user));
    noteCommunity(ctx.store, ctx.args.p_community, ctx.me, "revient", ctx.args.p_user);
    return null;
  },
  give_community: ({ store, me, args }) => {
    const mine = communityMember(store, args.p_community, me);
    const next = communityMember(store, args.p_community, args.p_user);
    if (mine?.role !== "owner") refuse("réservé au créateur");
    if (!mine || !next || next === mine) return refuse("choisis un autre membre");
    mine.role = "moderator"; next.role = "owner";
    const place = store.communities.find((one) => one.id === args.p_community);
    if (place) place.created_by = args.p_user;
    return null;
  },
  moderate_community: (ctx) => {
    const { store, me, args } = ctx;
    const comment = args.p_type === "comment" ? store.comments.find((one) => one.id === args.p_id) : undefined;
    const post = store.posts.find((one) => one.id === (comment ? comment.post_id : args.p_id));
    if (!post?.community_id) return refuse("réservé à l'équipe");
    lead(ctx, post.community_id);
    const target = comment ?? post;
    const reason = String(args.p_reason ?? "").trim();
    const action = String(args.p_action);
    if (action === "retirer") { Object.assign(target, { state: "retire", state_note: reason, pinned: false }); if (!comment) store.community_pinned_posts = store.community_pinned_posts.filter((one) => one.post_id !== post.id); }
    else if (action === "remettre") Object.assign(target, { state: "", state_note: "" });
    else if (action === "fermer" || action === "rouvrir") post.locked = action === "fermer";
    else if (action === "epingler" || action === "detacher") for (const one of store.comments) { if (one.post_id === post.id) one.pinned = one.id === comment?.id && action === "epingler"; }
    else if (action === "etiqueter") post.flair_id = store.community_flairs.find((one) => one.id === reason && one.community_id === post.community_id && one.kind === "post")?.id ?? null;
    else if (action !== "classer") refuse("geste inconnu");
    if (["retirer", "remettre", "classer"].includes(action)) for (const one of store.community_reports) if ((one.post_id ?? one.comment_id) === args.p_id && !one.handled_at) Object.assign(one, { handled_at: now(), handled_by: me });
    const what = String((comment ? comment.text : post.title) || post.text).slice(0, 90);
    noteCommunity(store, post.community_id, me, action + (comment ? "_commentaire" : ""), target.author_id, what + (reason && action !== "etiqueter" ? ` (${reason})` : ""));
    save(store);
    notifyDemo("posts", "UPDATE", post);
    return null;
  },
  keep_answer: ({ store, me, args }) => {
    const post = store.posts.find((one) => one.id === args.p_post);
    if (!post || !(post.author_id === me || leadsCommunity(store, post.community_id, me))) return refuse("réservé à l'auteur de la publication");
    post.answer_id = args.p_comment ?? null;
    return null;
  },
  report_to_community: ({ store, me, args }) => {
    const comment = args.p_type === "comment" ? store.comments.find((one) => one.id === args.p_id) : undefined;
    const post = store.posts.find((one) => one.id === (comment ? comment.post_id : args.p_id));
    if (!post?.community_id) return refuse("publication introuvable");
    if (store.community_reports.some((one) => !one.handled_at && one.reporter_id === me && (one.post_id ?? one.comment_id) === args.p_id)) return null;
    store.community_reports.push({ id: crypto.randomUUID(), community_id: post.community_id, post_id: comment ? null : post.id, comment_id: comment?.id ?? null, reporter_id: me, rule: args.p_rule, note: args.p_note ?? "", created_at: now(), handled_at: null, handled_by: null });
    return null;
  },
  community_queue: ({ store, me, args }) => {
    if (!leadsCommunity(store, args.p_community, me)) return null;
    const open = store.community_reports.filter((one) => one.community_id === args.p_community && !one.handled_at);
    return {
      waiting: store.posts.filter((p) => p.community_id === args.p_community && p.state === "attente").map((p) => ({ id: p.id, title: p.title ?? "", text: p.text, media_url: p.media_url ?? "", media_type: p.media_type ?? "", link_url: p.link_url ?? "", code: p.code ?? "", created_at: p.created_at, author: face(store, p.author_id) })),
      reported: [...new Set(open.map((one) => one.post_id ?? one.comment_id))].map((id) => {
        const why = open.filter((one) => (one.post_id ?? one.comment_id) === id);
        const comment = store.comments.find((one) => one.id === id);
        const target = comment ?? store.posts.find((one) => one.id === id);
        return { type: comment ? "comment" : "post", id, post_id: comment ? comment.post_id : id, title: comment ? "" : target?.title ?? "", text: target?.text ?? "", state: target?.state ?? "", count: why.length, why: why.map((one) => ({ rule: one.rule, note: one.note })), since: why[0].created_at, author: face(store, target?.author_id) };
      }).sort((a, b) => b.count - a.count),
      requests: store.community_requests.filter((one) => one.community_id === args.p_community).map((one) => ({ note: one.note, created_at: one.created_at, user: face(store, one.user_id) })),
    };
  },
  community_stats: ({ store, me, args }) => {
    if (!readsCommunity(store, args.p_community, me)) return null;
    const recent = (one: Row) => at(one.created_at) > Date.now() - 30 * 86_400_000;
    const posts = store.posts.filter((p) => p.community_id === args.p_community && !p.state && recent(p));
    const comments = store.comments.filter((c) => recent(c) && !c.state && store.posts.some((p) => p.id === c.post_id && p.community_id === args.p_community));
    const members = store.community_members.filter((one) => one.community_id === args.p_community);
    const points = new Map<string, number>();
    for (const one of posts) points.set(String(one.author_id), (points.get(String(one.author_id)) ?? 0) + 2 + Math.max(0, Number(one.likes ?? 0)));
    for (const one of comments) points.set(String(one.author_id), (points.get(String(one.author_id)) ?? 0) + 1 + Math.max(0, Number(one.score ?? 0)));
    return {
      members: members.length, joined: members.filter((one) => at(one.joined_at) > Date.now() - 30 * 86_400_000).length, posts: posts.length, comments: comments.length,
      days: Array.from({ length: 30 }, (_, i) => posts.filter((one) => Math.floor((Date.now() - at(one.created_at)) / 86_400_000) === 29 - i).length),
      top: [...points].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ ...face(store, id), points: n })),
    };
  },
};

export const knowsCommunityCall = (name: string): boolean => Object.hasOwn(CALLS, name);
export async function communityCall<T>(name: string, args: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const me = loadSessionId();
  if (!me) return { data: null, error: "session requise" };
  const store = getStore();
  try {
    const data = (CALLS[name]({ store, me, args }) ?? null) as T | null;
    save(store);
    return { data, error: null };
  } catch (error) {
    if (error instanceof Refusal) return { data: null, error: error.message };
    throw error;
  }
}
