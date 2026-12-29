"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HouseEmoji } from "@/components/messages/EmojiSheet";
import { api } from "@/lib/api/client";
import { fetchMembersSnapshot, isStaff, type MemberRow } from "@/lib/groups/members";
import { fetchRoles, rightsOf, type CustomRole, type Right } from "@/lib/groups/roles";
import { fetchBoard, fetchChannels, fetchEmojis, fetchMyGroupsSnapshot, readChannel, type Board, type Category, type ChannelState, type MyGroup, type SalonChannel } from "@/lib/groups/salon";
import { invalidateCache } from "@/lib/queryCache";
import type { Group, GroupMessage, GroupRole } from "@/lib/types";

const VOICE_EVERY = 20_000;
export type Heard = { kind: "INSERT" | "UPDATE" | "DELETE"; row: GroupMessage };
export type Listener = (heard: Heard) => void;
/** Une personne du salon : son nom ici, sa couleur, ce qu'elle peut. */
export type Fellow = { id: string; name: string; prenom: string; pseudo: string; color?: string; photo?: string | null; tone: number; role: GroupRole; roleId: string | null; row: MemberRow };

const BLANK: ChannelState = { read_at: null, notify_level: "", muted_until: null, unread: 0, mentions: 0, voices: [] };

/** Un salon ouvert : ses canaux, ses gens, ce qu'il reste à lire, et tout ce qui y arrive. */
export function useSalon(id: string, me: string | null) {
  const [group, setGroup] = useState<Group | null | undefined>(undefined);
  const [channels, setChannels] = useState<SalonChannel[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [roles, setRoles] = useState<CustomRole[]>([]);
  const [emojis, setEmojis] = useState<HouseEmoji[]>([]);
  const [board, setBoard] = useState<Board>({});
  /** Vrai dès qu'on sait où j'en étais dans chaque canal. */
  const [ready, setReady] = useState(false);
  /** Mes alertes pour ce salon. */
  const [prefs, setPrefs] = useState<MyGroup | null>(null);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const alive = useRef(true);
  const listeners = useRef(new Set<Listener>());
  /** Le canal sous les yeux : ses messages ne comptent pas comme non lus. */
  const watching = useRef<string | null>(null);

  const reloadChannels = useCallback(async () => {
    const next = await fetchChannels(id);
    if (!alive.current || !next) return;
    setChannels(next.channels);
    setCategories(next.categories);
  }, [id]);
  const reloadBoard = useCallback(async () => {
    const next = await fetchBoard(id);
    if (!alive.current) return;
    setReady(true);
    setBoard((prev) => {
      const here = watching.current;
      return here && next[here] ? { ...next, [here]: { ...next[here], read_at: prev[here]?.read_at ?? next[here].read_at, unread: 0, mentions: 0 } } : next;
    });
  }, [id]);
  const reloadPeople = useCallback(async () => {
    const [people, titles] = await Promise.all([fetchMembersSnapshot(id), fetchRoles(id)]);
    if (!alive.current) return;
    setMembers(people.rows);
    setMembersError(people.error);
    setRoles(titles);
  }, [id]);
  const reloadPrefs = useCallback(async () => {
    const result = await fetchMyGroupsSnapshot();
    if (!alive.current) return;
    if (result.error) { setPrefsError(result.error); return; }
    setPrefs(result.rows.find((one) => one.id === id) ?? null);
    setPrefsError(null);
    setPrefsLoaded(true);
  }, [id]);
  const reloadEmojis = useCallback(async () => { const next = await fetchEmojis(id); if (alive.current) setEmojis(next); }, [id]);

  useEffect(() => {
    alive.current = true;
    if (!me) return;
    void api.from("groups").select("*").eq("id", id).maybeSingle().then(({ data }) => { if (alive.current) setGroup((data as Group | null) ?? null); });
    void reloadChannels();
    void reloadPeople();
    void reloadEmojis();
    void reloadBoard();
    void reloadPrefs();
    return () => { alive.current = false; };
  }, [id, me, reloadBoard, reloadChannels, reloadEmojis, reloadPeople, reloadPrefs]);

  const mine = members?.find((one) => one.user_id === me);
  // my_groups() est une lecture SECURITY DEFINER : l'accès au salon ne
  // dépend pas d'un SELECT sur toute la table utilisée pour afficher les gens.
  const role = mine?.role ?? prefs?.role ?? null;
  const inside = Boolean(mine || prefs);
  // La RPC my_groups() est la source fiable. Une liste de membres vide
  // ne suffit pas à déclarer quelqu'un dehors tant que cette RPC répond.
  const membershipLoaded = prefsLoaded || Boolean(prefsError && members !== null && !membersError);
  const membershipError = !membershipLoaded && prefsError && members !== null && membersError
    ? membersError
    : null;

  const bump = useCallback((channel: string, change: (state: ChannelState) => Partial<ChannelState>) =>
    setBoard((prev) => ({ ...prev, [channel]: { ...(prev[channel] ?? BLANK), ...change(prev[channel] ?? BLANK) } })), []);

  // Un seul suivi pour tout le salon : le mur ouvert et les pastilles s'y servent.
  useEffect(() => {
    if (!me || !inside) return;
    const tell = (kind: Heard["kind"], row: GroupMessage) => listeners.current.forEach((listen) => listen({ kind, row }));
    let timer: ReturnType<typeof setTimeout> | null = null;
    const later = () => { if (timer) return; timer = setTimeout(() => { timer = null; void reloadChannels(); void reloadBoard(); }, 250); };
    const about = { schema: "public", table: "group_messages", filter: `group_id=eq.${id}` } as const;
    const channel = api.channel(`salon-${id}`)
      .on("postgres_changes", { event: "INSERT", ...about }, ({ new: row }: { new: GroupMessage }) => {
        tell("INSERT", row);
        if (row.event === "rejoint") void reloadPeople();
        if (!row.channel_id || row.event || (row.author_id === me && !row.webhook_id)) return;
        const cited = Number(row.mentions?.includes(me) ?? false);
        if (watching.current === row.channel_id && !row.thread_id) return;
        bump(row.channel_id, (state) => ({ unread: row.thread_id ? state.unread : Math.min(100, state.unread + 1), mentions: state.mentions + cited }));
      })
      .on("postgres_changes", { event: "UPDATE", ...about }, ({ new: row }: { new: GroupMessage }) => tell("UPDATE", row))
      .on("postgres_changes", { event: "DELETE", ...about }, ({ old: row }: { old: GroupMessage }) => tell("DELETE", row))
      .on("postgres_changes", { event: "*", schema: "public", table: "channels", filter: `group_id=eq.${id}` }, later)
      .subscribe();
    const back = () => { if (document.visibilityState === "visible") later(); };
    document.addEventListener("visibilitychange", back);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
      void api.removeChannel(channel);
    };
  }, [bump, id, inside, me, reloadBoard, reloadChannels, reloadPeople]);

  // Qui parle en vocal ne passe pas par les messages : on le relit de temps en temps.
  const talks = channels?.some((one) => one.kind === "vocal") ?? false;
  useEffect(() => {
    if (!talks || !inside) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") void reloadBoard(); }, VOICE_EVERY);
    return () => clearInterval(timer);
  }, [inside, reloadBoard, talks]);

  const listen = useCallback((listener: Listener) => { listeners.current.add(listener); return () => { listeners.current.delete(listener); }; }, []);
  const watch = useCallback((channel: string | null) => { watching.current = channel; }, []);
  const read = useCallback((channel: string) => {
    if (document.visibilityState !== "visible") return;
    bump(channel, () => ({ unread: 0, mentions: 0 }));
    void readChannel(channel).then(() => window.dispatchEvent(new Event("devnet:unread-changed")));
  }, [bump]);
  const unreadIn = useRef<Board>({});
  useEffect(() => { unreadIn.current = board; }, [board]);
  /** Depuis un fil : le canal n'est lu que s'il n'y restait rien à lire. */
  const readThread = useCallback((channel: string) => { if (!unreadIn.current[channel]?.unread) read(channel); }, [read]);
  const setState = useCallback((channel: string, values: Partial<ChannelState>) => bump(channel, () => values), [bump]);
  const change = useCallback((values: Partial<Group>) => { setGroup((prev) => (prev ? { ...prev, ...values } : prev)); invalidateCache("groupsList"); }, []);

  const staff = isStaff(role);
  const rights = useMemo<Set<Right>>(() => rightsOf(staff, mine?.role_id, roles), [staff, mine?.role_id, roles]);
  const people = useMemo(() => new Map<string, Fellow>((members ?? []).flatMap((row) => {
    if (!row.user) return [];
    const { user } = row;
    return [[row.user_id, {
      id: row.user_id, name: row.nickname?.trim() || user.prenom || user.pseudo, prenom: user.prenom, pseudo: user.pseudo, color: user.avatar_color, photo: user.avatar_url,
      tone: roles.find((one) => one.id === row.role_id)?.color ?? 0, role: row.role, roleId: row.role_id ?? null, row,
    }] as const];
  })), [members, roles]);

  return {
    id, group, channels, categories, members, membersError, roles, emojis, board, ready, prefs, people, mine, role, staff, creator: Boolean(me && group?.created_by === me), inside, membershipLoaded, membershipError, rights,
    listen, watch, read, readThread, setState, change, reloadChannels, reloadBoard, reloadPeople, reloadEmojis, reloadPrefs,
  };
}
export type SalonApi = ReturnType<typeof useSalon>;
