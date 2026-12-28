/** Ce que les autres voient de moi en privé : lecture, saisie, dernière connexion. */
import { api } from "@/lib/api/client";
import { call, plainError } from "@/lib/api/call";

export type Privacy = {
  read_receipts: boolean;
  show_typing: boolean;
  show_seen: "everyone" | "contacts" | "nobody";
  who_can_add: "contacts" | "nobody";
  who_can_call: "contacts" | "nobody";
  default_ttl_s: number;
};
export const OPEN_PRIVACY: Privacy = {
  read_receipts: true, show_typing: true, show_seen: "contacts", who_can_add: "contacts", who_can_call: "contacts", default_ttl_s: 0,
};
const COLUMNS = Object.keys(OPEN_PRIVACY).join(", ");
let last: { me: string; at: number; value: Privacy } | null = null;

export async function fetchPrivacy(me: string, fresh = false): Promise<Privacy> {
  if (!fresh && last?.me === me && Date.now() - last.at < 60_000) return last.value;
  const { data } = await api.from("user_safety_settings").select(COLUMNS).eq("user_id", me).maybeSingle();
  const value = { ...OPEN_PRIVACY, ...Object.fromEntries(Object.entries((data as Partial<Privacy> | null) ?? {}).filter(([, one]) => one !== null && one !== undefined)) } as Privacy;
  last = { me, at: Date.now(), value };
  return value;
}

export async function savePrivacy(me: string, values: Partial<Privacy>): Promise<string | null> {
  const { error } = await call("set_privacy_settings", {
    p_read_receipts: values.read_receipts, p_show_typing: values.show_typing, p_show_seen: values.show_seen,
    p_who_can_add: values.who_can_add, p_who_can_call: values.who_can_call, p_default_ttl: values.default_ttl_s,
  });
  if (error) return plainError(error, "Ton réglage n'a pas été enregistré");
  if (last?.me === me) last = { ...last, value: { ...last.value, ...values } };
  return null;
}

/** Vu il y a moins de deux minutes : en ligne. Le passage s'écrit toutes les soixante secondes. */
const ONLINE_MS = 130_000;
export type Seen = Record<string, string>;

export async function fetchSeen(people: string[]): Promise<Seen> {
  if (people.length === 0) return {};
  const { data } = await call<{ user_id: string; seen_at: string }[]>("people_seen", { p_people: people.slice(0, 200) });
  return Object.fromEntries((data ?? []).map((one) => [one.user_id, one.seen_at]));
}
export const isOnline = (at: string | undefined, now = Date.now()): boolean => Boolean(at && now - Date.parse(at) < ONLINE_MS);

/** « en ligne », « vu à 14:05 », « vu hier à 9:12 », « vu le 3 mars ». */
export function seenLabel(at: string | undefined, now = new Date()): string | null {
  if (!at) return null;
  if (isOnline(at, now.getTime())) return "en ligne";
  const then = new Date(at);
  const clock = then.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(now) - day(then)) / 86_400_000);
  if (days <= 0) return `vu à ${clock}`;
  if (days === 1) return `vu hier à ${clock}`;
  if (days < 7) return `vu ${then.toLocaleDateString("fr-FR", { weekday: "long" })} à ${clock}`;
  return `vu le ${then.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}
