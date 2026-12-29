/**
 * Les fonctions des salons (migrations 127 à 147), rejouées sur le store
 * local. Mêmes refus que la base, mêmes phrases.
 */
import { slugify } from "@/lib/groups/channels";
import { notifyDemo } from "./query";
import { memberCan, memberOf, readUpTo, seesChannel, afterSalonRows } from "./salons-rules";
import { loadSessionId } from "./session";
import { getStore, save, type DemoStore, type Row } from "./store";

class Refusal extends Error {}
const refuse = (text: string): never => { throw new Refusal(text); };
const STAFF = "réservé à l'équipe du salon";
const list = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
const now = () => new Date().toISOString();
const at = (value: unknown) => (value ? Date.parse(String(value)) : 0);

type Ctx = { store: DemoStore; me: string; args: Record<string, unknown> };
const tell = (table: string, event: "INSERT" | "UPDATE", row: Row) => notifyDemo(table, event, row);
const mine = ({ store, me }: Ctx, channel: unknown): Row | undefined => store.channel_members.find((one) => one.channel_id === channel && one.user_id === me);
const channelOf = (ctx: Ctx): Row => {
  const row = ctx.store.channels.find((one) => one.id === ctx.args.p_channel);
  return row && seesChannel(ctx.store, ctx.me, row.id) ? row : refuse("canal introuvable");
};
const allow = (ctx: Ctx, group: unknown, right: string) => { if (!memberCan(ctx.store, ctx.me, group, right)) refuse(STAFF); };
const note = (ctx: Ctx, action: string, target: unknown = null, detail = "") =>
  ctx.store.group_log.push({ id: crypto.randomUUID(), group_id: ctx.args.p_group, actor_id: ctx.me, target_id: target, action, detail, created_at: now() });
/** Une liste de canaux qui change se relit chez tout le monde. */
const reload = (ctx: Ctx, group: unknown) => { save(ctx.store); const one = ctx.store.channels.find((row) => row.group_id === group); if (one) tell("channels", "UPDATE", one); };
const enter = (ctx: Ctx, group: unknown, user: string) => {
  if (memberOf(ctx.store, group, user)) return;
  const row: Row = { group_id: group, user_id: user, role: "member", role_id: null, joined_at: now() };
  ctx.store.group_members.push(row);
  afterSalonRows("group_members", [row], ctx.store, tell);
};

/** Ce qu'il reste à lire dans un canal. */
function toRead(ctx: Ctx, channel: Row, joined: unknown) {
  const state = mine(ctx, channel.id);
  const since = at(state?.last_read_at ?? joined);
  const fresh = ctx.store.group_messages.filter((one) => one.channel_id === channel.id && !one.event && one.author_id !== ctx.me && at(one.created_at) > since);
  return {
    id: channel.id, read_at: (state?.last_read_at ?? joined ?? null), notify_level: state?.notify_level ?? "", muted_until: state?.muted_until ?? null,
    unread: Math.min(100, fresh.filter((one) => !one.thread_id).length), mentions: fresh.filter((one) => list(one.mentions).includes(ctx.me)).length,
  };
}
/** Qui parle : les salles vocales de la démonstration vivent avec les appels. */
function voices(channel: unknown): string[] {
  try {
    const { calls = [] } = JSON.parse(window.localStorage.getItem("devnet.calls.v19") ?? "{}") as { calls?: { scope: string; contextId: string; status: string; participants: { userId: string; state: string }[] }[] };
    return calls.filter((one) => one.scope === "vocal" && one.contextId === channel && one.status === "active").flatMap((one) => one.participants.filter((p) => p.state === "joined").map((p) => p.userId));
  } catch { return []; }
}

const MODELS: Record<string, [string, [string, string, string][]][]> = {
  simple: [["", [["général", "texte", "La discussion principale."]]]],
  classe: [["Infos", [["annonces", "annonces", "Dates et consignes."], ["général", "texte", "Pour se présenter et parler de tout."]]], ["Travail", [["entraide", "forum", "Une question par sujet."], ["ressources", "texte", "Liens, fiches et corrigés."]]], ["Vocal", [["salle d'étude", "vocal", ""]]]],
  projet: [["Projet", [["général", "texte", "Ce qui se passe cette semaine."], ["décisions", "annonces", "Ce qui est tranché."]]], ["Technique", [["code", "texte", "Revues et questions de code."], ["bugs", "forum", "Un sujet par bug."]]], ["Vocal", [["point du jour", "vocal", ""]]]],
  communaute: [["Accueil", [["règles et annonces", "annonces", "À lire en arrivant."], ["présentations", "texte", "Dis qui tu es et ce que tu apprends."]]], ["Discussions", [["général", "texte", "Parler de tout."], ["entraide", "forum", "Pose ta question."], ["projets", "texte", "Montre ce que tu construis."]]], ["Vocal", [["le comptoir", "vocal", ""]]]],
};

const CALLS: Record<string, (ctx: Ctx) => unknown> = {
  join_public_group: (ctx) => {
    const group = ctx.store.groups.find((one) => one.id === ctx.args.p_group);
    if (!group) refuse("salon introuvable");
    if (group.visibility !== "public") refuse("ce salon n'est pas ouvert");
    if (ctx.store.group_bans.some((one) => one.group_id === group.id && one.user_id === ctx.me)) {
      refuse("ce salon t'a exclu");
    }
    enter(ctx, group.id, ctx.me);
    save(ctx.store);
    return true;
  },
  set_group_rules: (ctx) => {
    const group = ctx.store.groups.find((one) => one.id === ctx.args.p_group);
    if (!group) refuse("salon introuvable");
    const membership = memberOf(ctx.store, group.id, ctx.me);
    const assigned = membership?.role_id
      ? ctx.store.group_roles.find((one) => one.id === membership.role_id && one.group_id === group.id)
      : null;
    const delegated = Boolean(assigned && list(assigned.rights).includes("regles"));
    if (group.created_by !== ctx.me && !delegated) {
      refuse("réservé au créateur ou à un rôle explicitement autorisé");
    }
    const rules = String(ctx.args.p_rules ?? "");
    if (rules.length > 2000) refuse("les règles ne peuvent pas dépasser 2000 caractères");
    group.rules = rules;
    save(ctx.store);
    tell("groups", "UPDATE", group);
    return null;
  },
  my_groups: (ctx) => ctx.store.group_members.filter((one) => one.user_id === ctx.me).map((one) => {
    const seen = ctx.store.channels.filter((c) => c.group_id === one.group_id && seesChannel(ctx.store, ctx.me, c.id));
    const states = seen.map((c) => toRead(ctx, c, one.joined_at));
    return {
      id: one.group_id, role: one.role, muted_until: one.muted_until ?? null, notify_level: one.notify_level ?? "",
      last_at: seen.map((c) => String(c.last_at ?? "")).sort().at(-1) || null, unread: states.some((s) => s.unread > 0 && at(s.muted_until) < Date.now()), mentions: states.reduce((n, s) => n + s.mentions, 0),
    };
  }),
  group_board: (ctx) => {
    const row = memberOf(ctx.store, ctx.args.p_group, ctx.me);
    return row ? ctx.store.channels.filter((c) => c.group_id === row.group_id && seesChannel(ctx.store, ctx.me, c.id)).map((c) => ({ ...toRead(ctx, c, row.joined_at), voices: c.kind === "vocal" ? voices(c.id) : [] })) : [];
  },
  read_channel: (ctx) => {
    if (!seesChannel(ctx.store, ctx.me, ctx.args.p_channel)) return null;
    readUpTo(ctx.store, ctx.args.p_channel, ctx.me, now());
    save(ctx.store);
    return null;
  },
  unread_channel: (ctx) => {
    const message = ctx.store.group_messages.find((one) => one.id === ctx.args.p_message && one.channel_id === ctx.args.p_channel);
    if (message) readUpTo(ctx.store, ctx.args.p_channel, ctx.me, new Date(at(message.created_at) - 1).toISOString());
    save(ctx.store);
    return null;
  },
  read_group: (ctx) => {
    for (const one of ctx.store.channels) if (one.group_id === ctx.args.p_group && seesChannel(ctx.store, ctx.me, one.id)) readUpTo(ctx.store, one.id, ctx.me, now());
    save(ctx.store);
    return null;
  },
  channel_reads: (ctx) => (seesChannel(ctx.store, ctx.me, ctx.args.p_channel) ? ctx.store.channel_members.filter((one) => one.channel_id === ctx.args.p_channel && one.last_read_at).map((one) => ({ user_id: one.user_id, at: one.last_read_at })) : []),
  set_group_notify: (ctx) => {
    const row = memberOf(ctx.store, ctx.args.p_group, ctx.me);
    if (row) Object.assign(row, { notify_level: ctx.args.p_level, muted_until: ctx.args.p_until ?? null });
    save(ctx.store);
    return null;
  },
  set_channel_notify: (ctx) => {
    channelOf(ctx);
    const row = mine(ctx, ctx.args.p_channel);
    readUpTo(ctx.store, ctx.args.p_channel, ctx.me, String(row?.last_read_at ?? now()), { notify_level: ctx.args.p_level, muted_until: ctx.args.p_until ?? null });
    save(ctx.store);
    return null;
  },
  create_group: (ctx) => {
    const { store, me, args } = ctx;
    const name = String(args.p_name ?? "").trim();
    if (name.length < 2 || name.length > 60) refuse("le nom fait entre 2 et 60 caractères");
    const id = crypto.randomUUID();
    const group: Row = {
      id, name, description: String(args.p_about ?? "").trim().slice(0, 200), category: args.p_category || "Groupe", emoji: "users", visibility: args.p_visibility, rules: "", created_by: me, members: [me], member_count: 1,
      photo_url: args.p_photo ?? "", banner_url: "", welcome_channel: null, default_notify: "mentions", created_at: now(),
    };
    store.groups.push(group);
    store.group_members.push({ group_id: id, user_id: me, role: "owner", role_id: null, joined_at: now() });
    let position = 0;
    (MODELS[String(args.p_model)] ?? MODELS.simple).forEach(([title, channels], index) => {
      const category = title ? crypto.randomUUID() : null;
      if (category) store.channel_categories.push({ id: category, group_id: id, name: title, position: index });
      for (const [label, kind, topic] of channels) {
        store.channels.push({ id: crypto.randomUUID(), group_id: id, slug: slugify(label), name: label, topic, kind, position: position++, category_id: category, allowed_roles: [], slow_s: 0, is_private: false, last_at: null, created_by: me, created_at: now() });
      }
    });
    group.welcome_channel = store.channels.find((one) => one.group_id === id && one.kind === "texte")?.id ?? null;
    save(store);
    return id;
  },
  save_channel_access: (ctx) => {
    const row = ctx.store.channels.find((one) => one.id === ctx.args.p_channel) ?? refuse("canal introuvable");
    allow(ctx, row.group_id, "canaux");
    Object.assign(row, { is_private: ctx.args.p_private, allowed_roles: list(ctx.args.p_roles) });
    ctx.store.channel_access = [...ctx.store.channel_access.filter((one) => one.channel_id !== row.id), ...list(ctx.args.p_people).map((user_id) => ({ channel_id: row.id, user_id }))];
    reload(ctx, row.group_id);
    return null;
  },
  arrange_channels: (ctx) => {
    allow(ctx, ctx.args.p_group, "canaux");
    const order = ctx.args.p_order as { categories: { id: string; position: number }[]; channels: { id: string; position: number; category_id: string | null }[] };
    for (const one of order.categories) { const row = ctx.store.channel_categories.find((c) => c.id === one.id); if (row) row.position = one.position; }
    for (const one of order.channels) { const row = ctx.store.channels.find((c) => c.id === one.id); if (row) Object.assign(row, { position: one.position, category_id: one.category_id }); }
    reload(ctx, ctx.args.p_group);
    return null;
  },
  set_group_nickname: (ctx) => {
    const { p_group: group, p_user: user, p_name: name } = ctx.args;
    if (user !== ctx.me && !["owner", "moderator"].includes(String(memberOf(ctx.store, group, ctx.me)?.role))) refuse(STAFF);
    const row = memberOf(ctx.store, group, String(user));
    if (row) row.nickname = String(name ?? "").trim().slice(0, 32);
    if (user !== ctx.me) note(ctx, "surnom", user, String(name ?? "").trim());
    save(ctx.store);
    return null;
  },
  silence_group_member: (ctx) => {
    const { p_group: group, p_user: user, p_minutes: minutes } = ctx.args;
    if (!memberCan(ctx.store, ctx.me, group, "exclure") || user === ctx.me || memberCan(ctx.store, String(user), group, "exclure")) refuse("refusé");
    const row = memberOf(ctx.store, group, String(user));
    if (row) row.quiet_until = Number(minutes) > 0 ? new Date(Date.now() + Number(minutes) * 60_000).toISOString() : null;
    note(ctx, Number(minutes) > 0 ? "silence" : "parole", user, Number(minutes) > 0 ? String(minutes) : "");
    save(ctx.store);
    return null;
  },
  give_group: (ctx) => {
    const group = ctx.store.groups.find((one) => one.id === ctx.args.p_group && one.created_by === ctx.me) ?? refuse("réservé au propriétaire");
    const next = memberOf(ctx.store, group.id, String(ctx.args.p_user)) ?? refuse("cette personne n'est pas dans le salon");
    group.created_by = next.user_id;
    const old = memberOf(ctx.store, group.id, ctx.me);
    if (old) old.role = "moderator";
    Object.assign(next, { role: "owner", role_id: null });
    note(ctx, "cede", next.user_id);
    save(ctx.store);
    return null;
  },
  create_channel_webhook: (ctx) => {
    const row = channelOf(ctx);
    allow(ctx, row.group_id, "canaux");
    const id = crypto.randomUUID();
    ctx.store.group_webhooks.push({ id, group_id: row.group_id, channel_id: row.id, name: String(ctx.args.p_name).trim().slice(0, 32), created_by: ctx.me, created_at: now(), last_used_at: null });
    save(ctx.store);
    return { id, token: crypto.randomUUID().replace(/-/g, "") };
  },
  request_group: (ctx) => {
    ctx.store.group_join_requests.push({ group_id: ctx.args.p_group, user_id: ctx.me, note: String(ctx.args.p_note ?? ""), created_at: now() });
    save(ctx.store);
    return null;
  },
  answer_group_request: (ctx) => {
    const { p_group: group, p_user: user, p_accept: accept } = ctx.args;
    allow(ctx, group, "inviter");
    ctx.store.group_join_requests = ctx.store.group_join_requests.filter((one) => !(one.group_id === group && one.user_id === user));
    if (accept) enter(ctx, group, String(user));
    note(ctx, accept ? "accepte" : "refuse", user);
    save(ctx.store);
    return null;
  },
  invite_to_group: (ctx) => { allow(ctx, ctx.args.p_group, "inviter"); return null; },
  group_invite_preview: ({ store, me, args }) => {
    const group = store.groups.find((one) => one.id === store.group_invites.find((i) => i.code === args.p_code)?.group_id);
    return group ? { id: group.id, name: group.name, description: group.description, emoji: group.emoji, member_count: group.member_count, rules: group.rules ?? "", member: Boolean(memberOf(store, group.id, me)) } : null;
  },
  join_group_by_code: (ctx) => {
    const invite = ctx.store.group_invites.find((one) => one.code === ctx.args.p_code) ?? refuse("invitation périmée");
    invite.uses = Number(invite.uses ?? 0) + 1;
    enter(ctx, invite.group_id, ctx.me);
    save(ctx.store);
    return invite.group_id;
  },
  ban_group_member: (ctx) => {
    const { p_group: group, p_user: user, p_reason: reason } = ctx.args;
    if (!memberCan(ctx.store, ctx.me, group, "exclure") || memberCan(ctx.store, String(user), group, "exclure")) refuse("refusé");
    ctx.store.group_members = ctx.store.group_members.filter((one) => !(one.group_id === group && one.user_id === user));
    ctx.store.group_bans.push({ group_id: group, user_id: user, reason: String(reason ?? ""), created_at: now() });
    note(ctx, "banni", user);
    save(ctx.store);
    return null;
  },
  unban_group_member: (ctx) => {
    allow(ctx, ctx.args.p_group, "exclure");
    ctx.store.group_bans = ctx.store.group_bans.filter((one) => !(one.group_id === ctx.args.p_group && one.user_id === ctx.args.p_user));
    note(ctx, "debanni", ctx.args.p_user);
    save(ctx.store);
    return null;
  },
  group_stats: ({ store, args }) => {
    const people = store.group_members.filter((one) => one.group_id === args.p_group);
    const said = store.group_messages.filter((one) => one.group_id === args.p_group && !one.event && at(one.created_at) > Date.now() - 30 * 86_400_000);
    const count = (key: "author_id" | "channel_id") => [...said.reduce((map, one) => map.set(String(one[key]), (map.get(String(one[key])) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      members: people.length, joined: people.filter((one) => at(one.joined_at) > Date.now() - 30 * 86_400_000).length, messages: said.length, writers: new Set(said.map((one) => one.author_id)).size,
      days: Array.from({ length: 30 }, (_, i) => said.filter((one) => Math.floor((Date.now() - at(one.created_at)) / 86_400_000) === 29 - i).length),
      channels: count("channel_id").map(([id, messages]) => ({ name: store.channels.find((one) => one.id === id)?.name ?? "", messages })),
      top: count("author_id").map(([id, messages]) => ({ ...store.users.find((one) => one.id === id), messages })),
    };
  },
};

export const knowsSalonCall = (name: string): boolean => Object.hasOwn(CALLS, name);

export function salonCall<T>(name: string, args: Record<string, unknown>): { data: T | null; error: string | null } {
  const me = loadSessionId();
  if (!me) return { data: null, error: "session requise" };
  try {
    return { data: (CALLS[name]({ store: getStore(), me, args }) ?? null) as T | null, error: null };
  } catch (error) {
    if (error instanceof Refusal) return { data: null, error: error.message };
    throw error;
  }
}
