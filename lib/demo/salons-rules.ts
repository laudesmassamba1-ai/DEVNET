/**
 * Les règles des salons (migration 147) sur le store local : qui voit un canal,
 * qui y écrit, et ce que la base ajoute après chaque écriture.
 */
import type { DemoStore, Row } from "./store";

const list = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
const STAFF = "réservé à l'équipe du salon";
const later = (value: unknown) => Boolean(value) && Date.parse(String(value)) > Date.now();

export const memberOf = (store: DemoStore, group: unknown, user: string): Row | undefined => store.group_members.find((one) => one.group_id === group && one.user_id === user);
export function memberCan(store: DemoStore, user: string, group: unknown, right: string): boolean {
  const creator = store.groups.some((one) => one.id === group && one.created_by === user);
  if (right === "regles") {
    if (creator) return true;
    const row = memberOf(store, group, user);
    return Boolean(row && list(store.group_roles.find((one) => one.id === row.role_id)?.rights).includes(right));
  }
  if (creator) return true;
  const row = memberOf(store, group, user);
  if (!row) return false;
  return row.role === "owner" || row.role === "moderator" || list(store.group_roles.find((one) => one.id === row.role_id)?.rights).includes(right);
}
export function seesChannel(store: DemoStore, user: string, id: unknown): boolean {
  const channel = store.channels.find((one) => one.id === id);
  const row = channel && memberOf(store, channel.group_id, user);
  if (!channel || !row) return false;
  return !channel.is_private || list(channel.allowed_roles).includes(String(row.role_id)) || store.channel_access.some((one) => one.channel_id === id && one.user_id === user)
    || memberCan(store, user, channel.group_id, "canaux");
}
function mayWrite(store: DemoStore, user: string, channel: Row): boolean {
  const row = memberOf(store, channel.group_id, user);
  if (!row || !seesChannel(store, user, channel.id)) return false;
  if (channel.kind === "annonces" && !memberCan(store, user, channel.group_id, "annoncer")) return false;
  return !later(row.quiet_until) || row.role === "owner" || row.role === "moderator";
}
const open = (store: DemoStore, group: unknown) => (store.groups.find((one) => one.id === group)?.visibility ?? "public") === "public";
const can = (right: string) => (row: Row, me: string, store: DemoStore): boolean => memberCan(store, me, row.group_id, right);
type Rules = Record<string, (row: Row, me: string, store: DemoStore) => boolean>;

export const SALON_READ: Rules = {
  groups: (row, me, store) => (row.visibility ?? "public") !== "secret" || row.created_by === me || Boolean(memberOf(store, row.id, me)),
  channels: (row, me, store) => seesChannel(store, me, row.id) || (!row.is_private && open(store, row.group_id)),
  channel_members: (row, me) => row.user_id === me,
  channel_access: (row, me, store) => row.user_id === me || memberCan(store, me, store.channels.find((one) => one.id === row.channel_id)?.group_id, "canaux"),
  group_messages: (row, me, store) => (row.channel_id ? seesChannel(store, me, row.channel_id) : Boolean(memberOf(store, row.group_id, me))),
  group_threads: (row, me, store) => seesChannel(store, me, row.channel_id),
  group_webhooks: can("canaux"),
  group_join_requests: (row, me, store) => row.user_id === me || memberCan(store, me, row.group_id, "inviter"),
  group_invites: can("inviter"),
  group_bans: can("exclure"),
  group_log: (row, me, store) => ["owner", "moderator"].includes(String(memberOf(store, row.group_id, me)?.role)),
};
export const SALON_UPDATE: Rules = {
  groups: (row, me) => row.created_by === me,
  channels: can("canaux"),
  channel_categories: can("canaux"),
  group_threads: (row, me, store) => row.created_by === me || memberCan(store, me, row.group_id, "effacer"),
  group_roles: (row, me, store) => store.groups.some((one) => one.id === row.group_id && one.created_by === me),
};
export const SALON_DELETE: Rules = {
  channels: can("canaux"),
  channel_categories: can("canaux"),
  group_emojis: (row, me, store) => row.created_by === me || memberCan(store, me, row.group_id, "emojis"),
  group_webhooks: can("canaux"),
  group_threads: can("effacer"),
  group_roles: (row, me, store) => store.groups.some((one) => one.id === row.group_id && one.created_by === me),
  group_message_pins: can("epingler"),
  group_join_requests: (row, me) => row.user_id === me,
  group_invites: can("inviter"),
};

const CAPS: Record<string, number> = { channel_categories: 30, group_emojis: 100, group_roles: 10 };
const RIGHT: Record<string, string> = { channels: "canaux", channel_categories: "canaux", group_emojis: "emojis", group_invites: "inviter", group_message_pins: "epingler" };

/** Pourquoi la base refuserait cette ligne, ou `null`. */
export function refuseSalonRow(table: string, row: Row, me: string, store: DemoStore): string | null {
  const need = RIGHT[table];
  if (need && !memberCan(store, me, row.group_id, need)) return STAFF;
  if (table === "group_roles" && !store.groups.some((one) => one.id === row.group_id && one.created_by === me)) return "réservé au propriétaire";
  if (CAPS[table] && (store[table as "group_emojis"]).filter((one) => one.group_id === row.group_id).length >= CAPS[table]) return `${CAPS[table]} au plus`;
  if (table === "group_threads") {
    const channel = store.channels.find((one) => one.id === row.channel_id);
    return channel && mayWrite(store, me, channel) ? null : "refusé";
  }
  if (table !== "group_messages" || !row.channel_id) return null;
  const channel = store.channels.find((one) => one.id === row.channel_id);
  if (!channel) return "canal introuvable";
  if (row.author_id !== me || !mayWrite(store, me, channel)) return "new row violates row-level security (42501)";
  const thread = row.thread_id ? store.group_threads.find((one) => one.id === row.thread_id) : null;
  if (row.thread_id && !thread) return "ce fil n'existe plus";
  if (thread?.closed && !memberCan(store, me, channel.group_id, "effacer")) return "ce fil est fermé";
  const slow = Number(channel.slow_s ?? 0);
  if (slow > 0 && !memberCan(store, me, channel.group_id, "effacer")) {
    const last = Math.max(0, ...store.group_messages.filter((one) => one.channel_id === channel.id && one.author_id === me && !one.event && !one.webhook_id).map((one) => Date.parse(String(one.created_at))));
    const left = Math.ceil((last + slow * 1000 - Date.now()) / 1000);
    if (left > 0) return `mode lent : encore ${left} s`;
  }
  return null;
}
export const refuseSalonDrop = (table: string, rows: Row[], store: DemoStore): string | null =>
  table === "channels" && rows.some((row) => !store.channels.some((one) => one.group_id === row.group_id && !rows.includes(one) && (one.kind ?? "texte") === "texte")) ? "un salon garde au moins un canal de texte" : null;

export const SALON_DEFAULTS: Record<string, (row: Row) => void> = {
  channels: (row) => { row.topic ??= ""; row.kind ??= "texte"; row.category_id ??= null; row.allowed_roles ??= []; row.slow_s ??= 0; row.is_private ??= false; row.last_at ??= null; },
  group_messages: (row) => {
    row.edited_at ??= null; row.is_code ??= false; row.event ??= ""; row.mentions ??= []; row.thread_id ??= null; row.webhook_id ??= null; row.reply_to_id ??= null;
    row.forwarded ??= false; row.poll ??= ""; row.poll_closed_at ??= null;
  },
  group_threads: (row) => { Object.assign(row, { created_at: new Date().toISOString(), last_at: new Date().toISOString(), replies: 0, closed: false, pinned: false }); },
  group_roles: (row) => { row.color ??= 0; row.position ??= 0; row.shown ??= false; row.rights ??= []; },
  group_invites: (row) => { row.code ??= crypto.randomUUID().replace(/-/g, "").slice(0, 16); row.uses ??= 0; row.max_uses ??= null; row.expires_at ??= null; },
};

type Tell = (table: string, event: "INSERT" | "UPDATE", row: Row) => void;
/** Ce que la base fait après une insertion : dates, compteurs, nom porté, annonces. */
export function afterSalonRows(table: string, rows: Row[], store: DemoStore, tell: Tell): void {
  const speak = (row: Row) => { store.group_messages.push(row); tell("group_messages", "INSERT", row); };
  const event = (group: unknown, channel: unknown, author: unknown, kind: string, reply: unknown = null) => {
    const user = store.users.find((one) => one.id === author);
    speak({ id: crypto.randomUUID(), group_id: group, channel_id: channel, author_id: author, author_name: user?.prenom ?? "", author_color: user?.avatar_color, text: "", is_code: false, event: kind, reply_to_id: reply, mentions: [], thread_id: null, created_at: new Date().toISOString() });
  };
  for (const row of rows) {
    if (table === "group_messages") {
      const named = memberOf(store, row.group_id, String(row.author_id))?.nickname;
      if (named) row.author_name = named;
      const thread = store.group_threads.find((one) => one.id === row.thread_id);
      const channel = store.channels.find((one) => one.id === row.channel_id);
      if (thread) { thread.replies = Number(thread.replies ?? 0) + 1; thread.last_at = row.created_at; tell("group_threads", "UPDATE", thread); }
      else if (channel) channel.last_at = row.created_at;
      readUpTo(store, row.channel_id, String(row.author_id), String(row.created_at));
    } else if (table === "group_message_pins") event(row.group_id, row.channel_id, row.pinned_by, "epingle", row.message_id);
    else if (table === "group_members") {
      const welcome = store.groups.find((one) => one.id === row.group_id)?.welcome_channel;
      if (welcome && row.role !== "owner") event(row.group_id, welcome, row.user_id, "rejoint");
    } else if (table === "channels" || table === "channel_categories") tell("channels", "UPDATE", row);
  }
}
export function readUpTo(store: DemoStore, channel: unknown, user: string, at: string, more: Row = {}): void {
  const row = store.channel_members.find((one) => one.channel_id === channel && one.user_id === user);
  if (row) Object.assign(row, { last_read_at: at, ...more });
  else store.channel_members.push({ channel_id: channel, user_id: user, role: "member", last_read_at: at, joined_at: at, ...more });
}
