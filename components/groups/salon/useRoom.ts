"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Listener, SalonApi } from "@/components/groups/salon/useSalon";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { plainError } from "@/lib/api/call";
import { fetchSharedGroupPinnedIds, toggleSharedGroupPin } from "@/lib/group-pins";
import { deleteGroupMessage } from "@/lib/groups/members";
import { slowLeft } from "@/lib/groups/roles";
import { salonColumns, unreadChannel, type RoomRow } from "@/lib/groups/salon";
import { closePoll, fetchVotes, vote as sendVote, withVote, type VotesByMessage } from "@/lib/message-poll";
import { fetchMessageReactions, fetchPinnedMessageIds, toggleMessagePin, toggleMessageReaction, type ReactionsByMessage, type ReactionSummary } from "@/lib/messages";
import type { GroupMessage } from "@/lib/types";

const PAGE = 60;
const TARGET = "group_message" as const;

/** Ce qui part et n'est pas confirmé, gardé quand on change de canal. */
const outbox = new Map<string, Map<string, RoomRow>>();
const outgoingOf = (key: string) => outbox.get(key) ?? outbox.set(key, new Map()).get(key)!;

const sorted = (rows: RoomRow[]): RoomRow[] => [...rows].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
const merged = (rows: RoomRow[], row: RoomRow): RoomRow[] => sorted(rows.some((one) => one.id === row.id) ? rows.map((one) => (one.id === row.id ? row : one)) : [...rows, row]);

export type Posted = { ok: boolean; wait?: number };
/** Envoie un message de salon. `wait` : le mode lent demande encore tant de secondes. */
export async function deliverRow(row: RoomRow): Promise<{ row?: GroupMessage; said?: string; wait?: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { said: "Pas de réseau : ton message n'est pas parti." };
  try {
    const { data, error } = await api.from("group_messages").insert(salonColumns(row)).select("*").single();
    if (data && !error) return { row: data as GroupMessage };
    const wait = slowLeft(error?.message);
    if (wait !== null) return { wait };
    // La réponse a pu se perdre alors que le message est arrivé.
    const { data: there } = await api.from("group_messages").select("*").eq("id", row.id).maybeSingle();
    if (there) return { row: there as GroupMessage };
    return { said: /policy|row-level|42501/i.test(error?.message ?? "") ? "Tu ne peux pas écrire ici" : plainError(error?.message, "Ton message n'est pas parti. Touche « Réessayer ».") };
  } catch {
    return { said: "Ton message n'est pas parti. Touche « Réessayer »." };
  }
}

/** Le mur d'un canal, ou celui d'un fil quand `thread` est donné. */
export function useRoom({ salon, channel, thread, me, readAt }: {
  salon: Pick<SalonApi, "id" | "listen" | "watch" | "read">;
  channel: string;
  thread: string | null;
  me: string;
  /** Jusqu'où j'avais lu en ouvrant : la ligne « nouveaux » se pose là. */
  readAt: string | null;
}) {
  const { id: group, listen, watch, read: markRead } = salon;
  const toast = useToast();
  const place = `${channel}|${thread ?? ""}`;
  const [messages, setMessages] = useState<RoomRow[] | null>(null);
  /** Le message qui a ouvert le fil. */
  const [root, setRoot] = useState<GroupMessage | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [reactions, setReactions] = useState<ReactionsByMessage>({});
  const [votes, setVotes] = useState<VotesByMessage>({});
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [pins, setPins] = useState<string[]>([]);
  const [unread, setUnread] = useState<{ id: string; count: number } | null>(null);
  const alive = useRef(true);
  const rows = useRef<RoomRow[]>([]);
  const early = useRef<GroupMessage[] | null>([]);
  const loadingOlder = useRef(false);
  const firstRead = useRef(readAt);
  useEffect(() => { rows.current = messages ?? []; }, [messages]);

  const extras = useCallback(async (list: GroupMessage[]) => {
    const written = list.filter((one) => !one.event);
    if (written.length === 0) return;
    const [rx, polls] = await Promise.all([
      fetchMessageReactions(TARGET, written.map((one) => one.id), me),
      fetchVotes(TARGET, written.filter((one) => one.poll).map((one) => one.id)),
    ]);
    if (!alive.current) return;
    setReactions((prev) => ({ ...prev, ...Object.fromEntries(written.map((one) => [one.id, rx[one.id] ?? []])) }));
    setVotes((prev) => ({ ...prev, ...polls }));
  }, [me]);

  const page = useCallback(async (before: string | null, size = PAGE) => {
    let query = api.from("group_messages").select("*").eq("channel_id", channel);
    query = thread ? query.eq("thread_id", thread) : query.is("thread_id", null);
    if (before) query = query.lt("created_at", before);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(size);
    return error ? null : ((data as GroupMessage[] | null) ?? []).reverse();
  }, [channel, thread]);
  const readPins = useCallback(async () => {
    const next = await fetchSharedGroupPinnedIds(group, channel);
    if (alive.current) setPins([...next]);
  }, [channel, group]);

  const open = useCallback(async () => {
    const [first, start] = await Promise.all([page(null), thread ? api.from("group_messages").select("*").eq("id", thread).maybeSingle() : null]);
    if (!alive.current) return;
    if (!first) return setFailed(true);
    setFailed(false);
    const outgoing = outgoingOf(place);
    const came = early.current ?? [];
    early.current = null;
    for (const one of [...first, ...came]) outgoing.delete(one.id);
    setRoot((start?.data as GroupMessage | null) ?? null);
    setMessages([...outgoing.values(), ...came].reduce<RoomRow[]>((list, one) => merged(list, one), first));
    setMore(first.length === PAGE);
    const since = firstRead.current ? Date.parse(firstRead.current) : 0;
    const fresh = since && !thread ? first.filter((one) => (one.author_id !== me || one.webhook_id) && !one.event && Date.parse(one.created_at) > since) : [];
    setUnread(fresh.length > 0 ? { id: fresh[0].id, count: fresh.length } : null);
    void extras(start?.data ? [start.data as GroupMessage, ...first] : first);
    void readPins();
    const stars = await fetchPinnedMessageIds(TARGET, me);
    if (alive.current) setStarred(stars);
    markRead(channel);
  }, [channel, extras, markRead, me, page, place, readPins, thread]);

  const touched = useRef(new Set<string>());
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    alive.current = true;
    early.current = [];
    if (!thread) watch(channel);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture à l'ouverture, l'état change à la réponse
    void open();
    const heard: Listener = ({ kind, row }) => {
      if (kind === "DELETE") return setMessages((prev) => prev?.filter((one) => one.id !== row.id) ?? prev);
      if (row.channel_id !== channel) return;
      if (row.id === thread) setRoot(row);
      else if ((row.thread_id ?? null) !== thread) return;
      if (kind === "INSERT") {
        if (early.current) return void early.current.push(row);
        outgoingOf(place).delete(row.id);
        setMessages((prev) => (prev ? merged(prev, row) : prev));
        if (row.event === "epingle") void readPins();
        if (row.author_id !== me || row.webhook_id) markRead(channel);
        return;
      }
      setMessages((prev) => (prev?.some((one) => one.id === row.id) ? merged(prev, row) : prev));
      // Une réaction ou un vote passe par le message : on relit les siens.
      touched.current.add(row.id);
      if (touchTimer.current) return;
      touchTimer.current = setTimeout(() => {
        touchTimer.current = null;
        const ids = [...touched.current];
        touched.current = new Set();
        const known = rows.current.filter((one) => ids.includes(one.id));
        void extras(thread && ids.includes(thread) ? [{ ...row, id: thread }, ...known] : known);
      }, 160);
    };
    const stop = listen(heard);
    const pinned = api.channel(`salon-pins-${place}`)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "group_message_pins", filter: `channel_id=eq.${channel}` }, () => void readPins())
      .subscribe();
    const back = () => {
      const last = rows.current[rows.current.length - 1];
      if (document.visibilityState === "visible" && last && last.author_id !== me) markRead(channel);
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      alive.current = false;
      if (!thread) watch(null);
      stop();
      document.removeEventListener("visibilitychange", back);
      if (touchTimer.current) { clearTimeout(touchTimer.current); touchTimer.current = null; }
      void api.removeChannel(pinned);
    };
  }, [channel, extras, listen, markRead, me, open, place, readPins, thread, watch]);

  const older = useCallback(async (size = PAGE): Promise<boolean> => {
    const first = rows.current.find((one) => !one.deliveryStatus);
    if (loadingOlder.current || !first) return false;
    loadingOlder.current = true;
    const next = await page(first.created_at, size);
    loadingOlder.current = false;
    if (!alive.current || !next) return false;
    setMore(next.length === size);
    if (next.length === 0) return false;
    rows.current = sorted([...next, ...rows.current]);
    setMessages((prev) => sorted([...next.filter((one) => !prev?.some((two) => two.id === one.id)), ...(prev ?? [])]));
    void extras(next);
    return next.length === size;
  }, [extras, page]);
  /** Remonte jusqu'à un message ancien ; vrai s'il est là. */
  const reach = useCallback(async (messageId: string): Promise<boolean> => {
    for (let turn = 0; turn < 12; turn += 1) {
      if (rows.current.some((one) => one.id === messageId)) return true;
      if (!(await older(200))) break;
    }
    return rows.current.some((one) => one.id === messageId);
  }, [older]);

  const post = useCallback(async (message: RoomRow): Promise<Posted> => {
    const outgoing = outgoingOf(place);
    outgoing.set(message.id, message);
    setMessages((prev) => merged(prev ?? [], message));
    const { row, said, wait } = await deliverRow(message);
    if (row || wait !== undefined) outgoing.delete(message.id);
    else outgoing.set(message.id, { ...message, deliveryStatus: "failed" });
    if (said) toast(said, "err");
    if (alive.current) {
      setMessages((prev) => {
        if (!prev) return prev;
        // Retenu par le mode lent : le texte revient dans le champ, pas ici.
        if (wait !== undefined) return prev.filter((one) => one.id !== message.id);
        return merged(prev, row ?? { ...message, deliveryStatus: "failed" });
      });
    }
    return { ok: Boolean(row), wait };
  }, [place, toast]);
  const retry = useCallback((messageId: string) => {
    const message = outgoingOf(place).get(messageId);
    if (message?.deliveryStatus === "failed") void post({ ...message, deliveryStatus: "sending" });
  }, [place, post]);

  const patch = useCallback((messageId: string, values: Partial<RoomRow>) => {
    setMessages((prev) => prev?.map((one) => (one.id === messageId ? { ...one, ...values } : one)) ?? prev);
    setRoot((prev) => (prev?.id === messageId ? { ...prev, ...values } as GroupMessage : prev));
  }, []);
  const edit = useCallback(async (target: RoomRow, text: string, isCode: boolean, mentions: string[]) => {
    if (text === target.text && isCode === Boolean(target.is_code)) return;
    const values = { text, is_code: isCode, mentions, edited_at: new Date().toISOString() };
    patch(target.id, values);
    const { error } = await api.from("group_messages").update(values).eq("id", target.id);
    if (!error) return;
    patch(target.id, { text: target.text, is_code: target.is_code, mentions: target.mentions, edited_at: target.edited_at });
    toast("Ta correction n'est pas passée, réessaie", "err");
  }, [patch, toast]);

  const react = useCallback(async (messageId: string, emoji: string) => {
    let before: ReactionSummary[] = [];
    setReactions((prev) => {
      before = prev[messageId] ?? [];
      const had = before.find((one) => one.emoji === emoji);
      const next = had?.mine
        ? before.flatMap((one) => (one.emoji !== emoji ? [one] : one.count <= 1 ? [] : [{ ...one, count: one.count - 1, mine: false, people: one.people?.filter((who) => who !== me) }]))
        : had
          ? before.map((one) => (one.emoji === emoji ? { ...one, count: one.count + 1, mine: true, people: [...(one.people ?? []), me] } : one))
          : [...before, { emoji, count: 1, mine: true, people: [me] }];
      return { ...prev, [messageId]: next };
    });
    const { error } = await toggleMessageReaction(TARGET, messageId, me, emoji);
    if (!error) return;
    setReactions((prev) => ({ ...prev, [messageId]: before }));
    toast("Ta réaction n'est pas passée", "err");
  }, [me, toast]);

  const vote = useCallback(async (message: RoomRow, choice: number, on: boolean) => {
    let before = votes[message.id] ?? [];
    setVotes((prev) => {
      before = prev[message.id] ?? [];
      return { ...prev, [message.id]: withVote(before, me, choice, on, message.poll === "plusieurs") };
    });
    const error = await sendVote(TARGET, message.id, choice, on);
    if (!error) return;
    setVotes((prev) => ({ ...prev, [message.id]: before }));
    toast(error, "err");
  }, [me, toast, votes]);
  const endPoll = useCallback(async (messageId: string) => {
    const error = await closePoll(TARGET, messageId);
    if (error) return toast(error, "err");
    patch(messageId, { poll_closed_at: new Date().toISOString() });
  }, [patch, toast]);

  const star = useCallback(async (messageId: string) => {
    const flip = () => setStarred((prev) => {
      const next = new Set(prev);
      if (!next.delete(messageId)) next.add(messageId);
      return next;
    });
    flip();
    const { error } = await toggleMessagePin(TARGET, messageId, me);
    if (error) { flip(); toast("Ça n'a pas marché, réessaie", "err"); }
  }, [me, toast]);
  const pin = useCallback(async (messageId: string) => {
    const on = !pins.includes(messageId);
    setPins((prev) => (on ? [messageId, ...prev] : prev.filter((one) => one !== messageId)));
    const { error } = await toggleSharedGroupPin(group, channel, messageId, me);
    if (!error) return;
    toast("L'épingle n'est pas passée, réessaie", "err");
    void readPins();
  }, [channel, group, me, pins, readPins, toast]);

  const remove = useCallback(async (messageId: string): Promise<boolean> => {
    if (outgoingOf(place).delete(messageId)) { setMessages((prev) => prev?.filter((one) => one.id !== messageId) ?? prev); return true; }
    const { error } = await deleteGroupMessage(messageId);
    if (error) { toast("Suppression refusée", "err"); return false; }
    setMessages((prev) => prev?.filter((one) => one.id !== messageId) ?? prev);
    setPins((prev) => prev.filter((one) => one !== messageId));
    return true;
  }, [place, toast]);
  const readLater = useCallback(async (messageId: string) => {
    const { error } = await unreadChannel(channel, messageId);
    toast(error ? "Ça n'a pas marché, réessaie" : "Marqué comme non lu", error ? "err" : "ok");
    return !error;
  }, [channel, toast]);

  const forgetUnread = useCallback(() => setUnread(null), []);
  return useMemo(() => ({ messages, root, failed, reload: open, more, older, reach, reactions, votes, starred, pins, unread, forgetUnread, post, retry, edit, react, vote, endPoll, star, pin, remove, readLater }),
    [messages, root, failed, open, more, older, reach, reactions, votes, starred, pins, unread, forgetUnread, post, retry, edit, react, vote, endPoll, star, pin, remove, readLater]);
}
export type RoomApi = ReturnType<typeof useRoom>;
