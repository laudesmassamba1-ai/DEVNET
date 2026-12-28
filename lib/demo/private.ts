/**
 * Les fonctions des messages privés (migration 146), rejouées sur le store
 * local : groupes, lecture, votes. Mêmes refus que la base, mêmes phrases.
 */
import { notifyDemo } from "./query";
import { loadSessionId } from "./session";
import { getStore, save, type DemoStore, type Row } from "./store";

class Refusal extends Error {}
const refuse = (text: string): never => { throw new Refusal(text); };
const ADMINS = "réservé aux administrateurs du groupe";
const list = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
const now = () => new Date().toISOString();

type Ctx = { store: DemoStore; me: string; args: Record<string, unknown> };
const conv = (ctx: Ctx): Row => ctx.store.conversations.find((one) => one.id === ctx.args.p_conversation && list(one.participants).includes(ctx.me)) ?? refuse("groupe introuvable");
const isAdmin = (row: Row, me: string) => list(row.admins).includes(me);
const member = (store: DemoStore, id: unknown, me: string) => store.conversation_members.find((one) => one.conversation_id === id && one.user_id === me);
const nameOf = (store: DemoStore, id: string) => String(store.users.find((one) => one.id === id)?.prenom ?? "");

function say(ctx: Ctx, row: Row, event: string, targets: string[] = [], note = "") {
  const message: Row = {
    id: crypto.randomUUID(), conversation_id: row.id, author_id: ctx.me, author_name: nameOf(ctx.store, ctx.me), text: "",
    event, event_targets: targets, event_note: note, created_at: now(),
  };
  ctx.store.direct_messages.push(message);
  Object.assign(row, { last_message: "", last_message_at: message.created_at, last_author: ctx.me, last_event: event, last_id: message.id });
  save(ctx.store);
  notifyDemo("direct_messages", "INSERT", message);
  notifyDemo("conversations", "UPDATE", row);
}

function friends(store: DemoStore, a: string, b: string): boolean {
  const follows = (x: string, y: string) => store.follows.some((one) => one.follower_id === x && one.followee_id === y);
  return (follows(a, b) && follows(b, a)) || store.conversations.some((one) => one.kind !== "groupe" && list(one.participants).includes(a) && list(one.participants).includes(b));
}

function bring(ctx: Ctx, row: Row, people: string[]) {
  const fresh = [...new Set(people)].filter((id) => id !== ctx.me && !list(row.participants).includes(id));
  const added = fresh.filter((id) => friends(ctx.store, ctx.me, id));
  row.participants = [...list(row.participants), ...added];
  if (added.length) say(ctx, row, "ajoute", added);
  return { id: row.id, added, invited: fresh.filter((id) => !added.includes(id)) };
}

const touch = (table: "direct_messages" | "group_messages", id: unknown, store: DemoStore) => {
  const row = store[table].find((one) => one.id === id);
  save(store);
  if (row) notifyDemo(table, "UPDATE", row);
};
const polled = (ctx: Ctx) => {
  const table = ctx.args.p_type === "group_message" ? "group_messages" as const : "direct_messages" as const;
  return { table, row: ctx.store[table].find((one) => one.id === ctx.args.p_message && one.poll) ?? refuse("sondage introuvable") };
};

const CALLS: Record<string, (ctx: Ctx) => unknown> = {
  private_inbox: ({ store, me }) => store.conversation_members.filter((one) => one.user_id === me).map((one) => {
    const since = [one.last_read_at, one.sees_from].map((at) => (at ? Date.parse(String(at)) : 0));
    const fresh = store.direct_messages.filter((d) => d.conversation_id === one.conversation_id && d.author_id !== me && !d.event && !d.deleted_at
      && Date.parse(String(d.created_at)) > Math.max(...since));
    return {
      id: one.conversation_id, archived_at: one.archived_at ?? null, muted_until: one.muted_until ?? null, pinned_at: one.pinned_at ?? null,
      marked_unread: one.marked_unread ?? false, notify_level: one.notify_level ?? "tout", hidden: Boolean(one.hidden_at),
      unread: fresh.length, mentions: fresh.filter((d) => list(d.mentions).includes(me)).length, read_at: one.last_read_at ?? null,
    };
  }),
  conversation_reads: (ctx) => ctx.store.conversation_members.filter((one) => one.conversation_id === ctx.args.p_conversation)
    .map((one) => ({ user_id: one.user_id, at: one.last_read_at ?? null })),
  people_seen: ({ args }) => list(args.p_people).map((user_id, i) => ({ user_id, seen_at: new Date(Date.now() - (i % 3 === 0 ? 20_000 : i * 47 * 60_000)).toISOString() })),
  set_privacy_settings: ({ store, me, args }) => {
    const row = store.user_safety_settings.find((one) => one.user_id === me) ?? (store.user_safety_settings.push({ user_id: me }), store.user_safety_settings.at(-1)!);
    for (const [key, column] of [["p_read_receipts", "read_receipts"], ["p_show_typing", "show_typing"], ["p_show_seen", "show_seen"],
      ["p_who_can_add", "who_can_add"], ["p_who_can_call", "who_can_call"], ["p_default_ttl", "default_ttl_s"]]) {
      if (args[key] !== undefined && args[key] !== null) row[column] = args[key];
    }
    save(store);
    return null;
  },
  create_conversation_group: (ctx) => {
    const title = String(ctx.args.p_title ?? "").trim();
    if (!title || title.length > 60) refuse("donne un nom au groupe, soixante caractères au plus");
    if (list(ctx.args.p_people).length === 0) refuse("choisis au moins une personne");
    const row: Row = {
      id: crypto.randomUUID(), kind: "groupe", title, about: "", photo_url: String(ctx.args.p_photo ?? ""), participants: [ctx.me], admins: [ctx.me], created_by: ctx.me,
      created_at: now(), only_admins_write: false, only_admins_edit: false, only_admins_add: false, ttl_s: 0, last_message: "", last_message_at: now(),
    };
    ctx.store.conversations.push(row);
    say(ctx, row, "cree", [], title);
    return bring(ctx, row, list(ctx.args.p_people));
  },
  add_to_conversation: (ctx) => {
    const row = conv(ctx);
    if (row.only_admins_add && !isAdmin(row, ctx.me)) refuse(ADMINS);
    return bring(ctx, row, list(ctx.args.p_people));
  },
  remove_from_conversation: (ctx) => {
    const row = conv(ctx);
    const user = String(ctx.args.p_user);
    if (user !== ctx.me && !isAdmin(row, ctx.me)) refuse(ADMINS);
    if (user !== ctx.me && user === row.created_by) refuse("on ne retire pas la personne qui a créé le groupe");
    say(ctx, row, user === ctx.me ? "parti" : "retire", user === ctx.me ? [] : [user]);
    row.participants = list(row.participants).filter((id) => id !== user);
    row.admins = list(row.admins).filter((id) => id !== user);
    if (list(row.admins).length === 0) row.admins = list(row.participants).slice(0, 1);
    save(ctx.store);
    notifyDemo("conversations", "UPDATE", row);
    return null;
  },
  set_conversation_admin: (ctx) => {
    const row = conv(ctx);
    const user = String(ctx.args.p_user);
    if (!isAdmin(row, ctx.me)) refuse(ADMINS);
    if (!ctx.args.p_admin && list(row.admins).length === 1) refuse("un groupe garde au moins un administrateur");
    row.admins = ctx.args.p_admin ? [...new Set([...list(row.admins), user])] : list(row.admins).filter((id) => id !== user);
    say(ctx, row, ctx.args.p_admin ? "admin" : "plus_admin", [user]);
    return null;
  },
  save_conversation_group: (ctx) => {
    const row = conv(ctx);
    if (row.only_admins_edit && !isAdmin(row, ctx.me)) refuse(ADMINS);
    const { p_title: title, p_about: about, p_photo: photo } = ctx.args;
    if (typeof title === "string" && title.trim() && title.trim() !== row.title) { row.title = title.trim(); say(ctx, row, "titre", [], title.trim()); }
    if (typeof about === "string" && about.trim() !== (row.about ?? "")) { row.about = about.trim(); say(ctx, row, "description"); }
    if (typeof photo === "string" && photo !== (row.photo_url ?? "")) { row.photo_url = photo; say(ctx, row, "photo"); }
    return null;
  },
  set_conversation_rules: (ctx) => {
    const row = conv(ctx);
    if (!isAdmin(row, ctx.me)) refuse(ADMINS);
    for (const [key, column] of [["p_write", "only_admins_write"], ["p_edit", "only_admins_edit"], ["p_add", "only_admins_add"]]) {
      if (typeof ctx.args[key] === "boolean") row[column] = ctx.args[key];
    }
    if (typeof ctx.args.p_write === "boolean") say(ctx, row, "regles", [], ctx.args.p_write ? "admins" : "tous");
    else { save(ctx.store); notifyDemo("conversations", "UPDATE", row); }
    return null;
  },
  set_conversation_duration: (ctx) => {
    const row = conv(ctx);
    if (Number(row.ttl_s ?? 0) !== Number(ctx.args.p_seconds)) { row.ttl_s = Number(ctx.args.p_seconds); say(ctx, row, "duree", [], String(ctx.args.p_seconds)); }
    return null;
  },
  conversation_invite: (ctx) => {
    const row = conv(ctx);
    if (!row.invite_code || ctx.args.p_new) { row.invite_code = crypto.randomUUID().replace(/-/g, "").slice(0, 22); save(ctx.store); }
    return row.invite_code;
  },
  conversation_preview: ({ store, me, args }) => {
    const row = store.conversations.find((one) => one.invite_code && one.invite_code === args.p_code);
    return row ? { id: row.id, title: row.title, about: row.about ?? "", photo_url: row.photo_url ?? "", members: list(row.participants).length,
      inside: list(row.participants).includes(me), full: false, known: list(row.participants).filter((id) => id !== me).slice(0, 3).map((id) => nameOf(store, id)) } : null;
  },
  join_conversation: (ctx) => {
    const row = ctx.store.conversations.find((one) => one.invite_code && one.invite_code === ctx.args.p_code) ?? refuse("ce lien ne marche plus");
    if (!list(row.participants).includes(ctx.me)) { row.participants = [...list(row.participants), ctx.me]; say(ctx, row, "rejoint"); }
    return row.id;
  },
  delete_private_message: ({ store, me, args }) => {
    const row = store.direct_messages.find((one) => one.id === args.p_message && !one.event) ?? refuse("suppression refusée");
    const place = store.conversations.find((one) => one.id === row.conversation_id);
    if (row.author_id !== me && !(place && isAdmin(place, me))) refuse("suppression refusée");
    Object.assign(row, { deleted_at: now(), text: "", is_code: false, gif_url: "", sticker_id: null, media_url: "", media_type: "", media_name: "", poll: "", reply_to_id: null, mentions: [], edited_at: null });
    store.message_reactions = store.message_reactions.filter((one) => one.target_id !== row.id);
    store.conversation_pins = store.conversation_pins.filter((one) => one.message_id !== row.id);
    if (place?.last_id === row.id) place!.last_message = "Message supprimé";
    touch("direct_messages", row.id, store);
    return null;
  },
  clear_conversation: ({ store, me, args }) => {
    const row = member(store, args.p_conversation, me);
    if (row) Object.assign(row, { sees_from: now(), last_read_at: now(), marked_unread: false, hidden_at: args.p_hide ? now() : null });
    save(store);
    return null;
  },
  vote_message: (ctx) => {
    const { table, row } = polled(ctx);
    const { p_message: id, p_choice: choice, p_on: on } = ctx.args;
    if (row.poll_closed_at) refuse("ce sondage est terminé");
    ctx.store.message_votes = ctx.store.message_votes.filter((one) => !(one.target_id === id && one.user_id === ctx.me && (row.poll === "un" || one.choice === choice)));
    if (on) ctx.store.message_votes.push({ target_type: ctx.args.p_type, target_id: id, user_id: ctx.me, choice });
    touch(table, id, ctx.store);
    return null;
  },
  close_message_poll: (ctx) => {
    const { table, row } = polled(ctx);
    if (row.author_id !== ctx.me) refuse("sondage introuvable");
    row.poll_closed_at = now();
    touch(table, row.id, ctx.store);
    return null;
  },
};

export const knowsPrivateCall = (name: string): boolean => Object.hasOwn(CALLS, name);

export function privateCall<T>(name: string, args: Record<string, unknown>): { data: T | null; error: string | null } {
  const me = loadSessionId();
  if (!me) return { data: null, error: "session requise" };
  try {
    return { data: (CALLS[name]({ store: getStore(), me, args }) ?? null) as T | null, error: null };
  } catch (error) {
    if (error instanceof Refusal) return { data: null, error: error.message };
    throw error;
  }
}
