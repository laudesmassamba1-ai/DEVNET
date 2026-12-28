"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api/client";
import { plainError } from "@/lib/api/call";
import { insertColumns, mergeMessage, sortMessages, type MessageDeliveryStatus, type MessageRow } from "@/lib/message-delivery";
import { fetchVotes, vote as sendVote, withVote, closePoll, type VotesByMessage } from "@/lib/message-poll";
import { fetchMessageReactions, fetchPinnedMessageIds, toggleMessagePin, toggleMessageReaction, type ReactionsByMessage, type ReactionSummary } from "@/lib/messages";
import { enqueueOfflineMessage, isRetryableOfflineError, OFFLINE_MUTATION_SENT_EVENT } from "@/lib/offline-queue";
import { deleteForAll, fetchPins, hideMessage, setPin } from "@/lib/private-groups";
import { fetchConversationReadMarks, markConversationRead } from "@/lib/reads";
import type { Conversation, DirectMessage } from "@/lib/types";

const PAGE = 60;
const TARGET = "direct_message" as const;

/** Ce qui part et n'est pas confirmé, gardé quand on change de conversation. */
const outbox = new Map<string, Map<string, MessageRow>>();
const outgoingOf = (id: string) => outbox.get(id) ?? outbox.set(id, new Map()).get(id)!;

/** Envoie un message, où que soit l'écran. Rend l'état à montrer, ou la ligne arrivée. */
export async function deliver(message: MessageRow): Promise<{ row?: DirectMessage; status?: MessageDeliveryStatus; said?: string }> {
  const waiting = async () => {
    const queued = await enqueueOfflineMessage(message);
    return queued
      ? { status: "queued" as const, said: "Ton message partira quand le réseau reviendra." }
      : { status: "failed" as const, said: "Pas de réseau : ton message n'est pas parti." };
  };
  if (typeof navigator !== "undefined" && !navigator.onLine) return waiting();
  try {
    const { data, error } = await api.from("direct_messages").insert(insertColumns(message)).select("*").single();
    if (data && !error) return { row: data as DirectMessage };
    // La réponse a pu se perdre alors que le message est arrivé.
    const { data: there } = await api.from("direct_messages").select("*").eq("id", message.id).maybeSingle();
    if (there) return { row: there as DirectMessage };
    if (error && isRetryableOfflineError(error)) return waiting();
    return { status: "failed", said: plainError(error?.message, "Ton message n'est pas parti. Touche « Réessayer ».") };
  } catch (error) {
    return isRetryableOfflineError(error) ? waiting() : { status: "failed", said: "Ton message n'est pas parti. Touche « Réessayer »." };
  }
}

export function useThread({ conv, me, readAt, onRead }: {
  conv: Conversation;
  me: { id: string; prenom: string };
  /** Jusqu'où j'avais lu en ouvrant : la ligne « non lus » se pose là. */
  readAt: string | null;
  onRead: (id: string) => void;
}) {
  const id = conv.id;
  const toast = useToast();
  const [messages, setMessages] = useState<MessageRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [reactions, setReactions] = useState<ReactionsByMessage>({});
  const [votes, setVotes] = useState<VotesByMessage>({});
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [pins, setPins] = useState<string[]>([]);
  const [marks, setMarks] = useState<Record<string, string | null>>({});
  const [unread, setUnread] = useState<{ id: string; count: number } | null>(null);
  const alive = useRef(true);
  const rows = useRef<MessageRow[]>([]);
  const loadingOlder = useRef(false);
  const early = useRef<DirectMessage[] | null>([]);
  const firstRead = useRef(readAt);
  const mine = me.id;

  useEffect(() => { rows.current = messages ?? []; }, [messages]);

  const extras = useCallback(async (list: DirectMessage[]) => {
    const written = list.filter((one) => !one.event && !one.deleted_at);
    if (written.length === 0) return;
    const [rx, polls] = await Promise.all([
      fetchMessageReactions(TARGET, written.map((one) => one.id), mine),
      fetchVotes(TARGET, written.filter((one) => one.poll).map((one) => one.id)),
    ]);
    if (!alive.current) return;
    setReactions((prev) => ({ ...prev, ...Object.fromEntries(written.map((one) => [one.id, rx[one.id] ?? []])) }));
    setVotes((prev) => ({ ...prev, ...polls }));
  }, [mine]);

  const read = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    onRead(id);
    void markConversationRead(id, mine);
  }, [id, mine, onRead]);

  const page = useCallback(async (before: string | null, size = PAGE) => {
    let query = api.from("direct_messages").select("*").eq("conversation_id", id);
    if (before) query = query.lt("created_at", before);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(size);
    return error ? null : ((data as DirectMessage[] | null) ?? []).reverse();
  }, [id]);

  const open = useCallback(async () => {
    const first = await page(null);
    if (!alive.current) return;
    if (!first) return setFailed(true);
    setFailed(false);
    const outgoing = outgoingOf(id);
    const came = early.current ?? [];
    early.current = null;
    for (const one of [...first, ...came]) outgoing.delete(one.id);
    const all = [...outgoing.values(), ...came].reduce<MessageRow[]>((list, one) => mergeMessage(list, one), first);
    setMessages(sortMessages(all));
    setMore(first.length === PAGE);
    const since = firstRead.current ? Date.parse(firstRead.current) : 0;
    const fresh = first.filter((one) => one.author_id !== mine && !one.event && !one.deleted_at && Date.parse(one.created_at) > since);
    setUnread(fresh.length > 0 && (since > 0 || first.some((one) => one.author_id === mine)) ? { id: fresh[0].id, count: fresh.length } : null);
    void extras(first);
    const [stars, pinned, reads] = await Promise.all([fetchPinnedMessageIds(TARGET, mine), fetchPins(id), fetchConversationReadMarks(id)]);
    if (!alive.current) return;
    setStarred(stars);
    setPins(pinned);
    setMarks(reads);
    read();
  }, [extras, id, mine, page, read]);

  const touched = useRef(new Set<string>());
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    alive.current = true;
    early.current = [];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture à l'ouverture, l'état change à la réponse
    void open();
    const about = { schema: "public", table: "direct_messages", filter: `conversation_id=eq.${id}` } as const;
    const channel = api
      .channel(`dm-${id}`)
      .on("postgres_changes", { event: "INSERT", ...about }, ({ new: row }: { new: DirectMessage }) => {
        if (early.current) return void early.current.push(row);
        outgoingOf(id).delete(row.id);
        setMessages((prev) => (prev ? mergeMessage(prev, row) : prev));
        if (row.author_id !== mine) read();
      })
      .on("postgres_changes", { event: "UPDATE", ...about }, ({ new: row }: { new: DirectMessage }) => {
        setMessages((prev) => (prev?.some((one) => one.id === row.id) ? mergeMessage(prev, row) : prev));
        // Une réaction ou un vote passe par le message : on relit les siens.
        touched.current.add(row.id);
        if (touchTimer.current) return;
        touchTimer.current = setTimeout(() => {
          touchTimer.current = null;
          const ids = touched.current;
          touched.current = new Set();
          void extras(rows.current.filter((one) => ids.has(one.id)));
        }, 160);
      })
      .on("postgres_changes", { event: "DELETE", ...about }, ({ old: row }: { old: { id?: string } }) => {
        if (row?.id) setMessages((prev) => prev?.filter((one) => one.id !== row.id) ?? prev);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${id}` }, () => {
        if (readsTimer.current) return;
        readsTimer.current = setTimeout(() => {
          readsTimer.current = null;
          void fetchConversationReadMarks(id).then((next) => { if (alive.current) setMarks(next); });
        }, 300);
      })
      .subscribe();
    const back = () => {
      const last = rows.current[rows.current.length - 1];
      if (document.visibilityState === "visible" && last && last.author_id !== mine) read();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", back);
      for (const timer of [touchTimer, readsTimer]) if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      void api.removeChannel(channel);
    };
  }, [extras, id, mine, open, read]);

  /* Les épingles n'ont pas de message à elles quand on les retire : le
     changement arrive par la conversation. */
  const lastConv = useRef(conv);
  useEffect(() => {
    const before = lastConv.current;
    lastConv.current = conv;
    if (before === conv || (before.last_id !== conv.last_id && conv.last_event !== "epingle")) return;
    void fetchPins(id).then((next) => { if (alive.current) setPins(next); });
  }, [conv, id]);

  // Un message éphémère s'en va à son heure, sans attendre un rechargement.
  const [clock, setClock] = useState(() => Date.now());
  const fading = messages?.some((one) => one.expires_at) ?? false;
  useEffect(() => {
    if (!fading) return;
    const timer = setInterval(() => setClock(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, [fading]);
  const shown = useMemo(() => messages?.filter((one) => !one.expires_at || Date.parse(one.expires_at) > clock) ?? null, [messages, clock]);

  const older = useCallback(async (size = PAGE): Promise<boolean> => {
    const first = rows.current.find((one) => !one.deliveryStatus);
    if (loadingOlder.current || !first) return false;
    loadingOlder.current = true;
    const next = await page(first.created_at, size);
    loadingOlder.current = false;
    if (!alive.current || !next) return false;
    setMore(next.length === size);
    if (next.length === 0) return false;
    rows.current = sortMessages([...next, ...rows.current]);
    setMessages((prev) => sortMessages([...next.filter((one) => !prev?.some((two) => two.id === one.id)), ...(prev ?? [])]));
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

  const post = useCallback(async (message: MessageRow) => {
    const outgoing = outgoingOf(message.conversation_id);
    outgoing.set(message.id, message);
    const here = message.conversation_id === id;
    if (here) setMessages((prev) => mergeMessage(prev ?? [], message));
    const { row, status, said } = await deliver(message);
    if (row) outgoing.delete(message.id);
    else if (status) outgoing.set(message.id, { ...message, deliveryStatus: status });
    if (said) toast(said, status === "failed" ? "err" : "ok");
    if (here && alive.current) setMessages((prev) => (prev ? mergeMessage(prev, row ?? { ...message, deliveryStatus: status } as MessageRow) : prev));
    return Boolean(row) || status === "queued";
  }, [id, toast]);

  const retry = useCallback((messageId: string) => {
    const message = outgoingOf(id).get(messageId);
    if (message?.deliveryStatus === "failed") void post({ ...message, deliveryStatus: "sending" });
  }, [id, post]);

  /** Un message gardé hors ligne vient d'arriver : la vraie ligne remplace l'attente. */
  useEffect(() => {
    const onSent = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: string; id?: string; conversationId?: string }>).detail;
      if (detail?.kind !== "message" || !detail.id || detail.conversationId !== id) return;
      void api.from("direct_messages").select("*").eq("id", detail.id).maybeSingle().then(({ data }) => {
        if (!data || !alive.current) return;
        outgoingOf(id).delete(detail.id!);
        setMessages((prev) => (prev ? mergeMessage(prev, data as DirectMessage) : prev));
      });
    };
    window.addEventListener(OFFLINE_MUTATION_SENT_EVENT, onSent);
    return () => window.removeEventListener(OFFLINE_MUTATION_SENT_EVENT, onSent);
  }, [id]);

  const patch = useCallback((messageId: string, values: Partial<MessageRow>) => {
    setMessages((prev) => prev?.map((one) => (one.id === messageId ? { ...one, ...values } : one)) ?? prev);
  }, []);

  const edit = useCallback(async (target: MessageRow, text: string, isCode: boolean) => {
    if (text === target.text && isCode === Boolean(target.is_code)) return;
    const values = { text, is_code: isCode, edited_at: new Date().toISOString() };
    patch(target.id, values);
    const { error } = await api.from("direct_messages").update(values).eq("id", target.id);
    if (!error) return;
    patch(target.id, { text: target.text, is_code: target.is_code, edited_at: target.edited_at });
    toast("Ta correction n'est pas passée, réessaie", "err");
  }, [patch, toast]);

  const react = useCallback(async (messageId: string, emoji: string) => {
    let before: ReactionSummary[] = [];
    setReactions((prev) => {
      before = prev[messageId] ?? [];
      const had = before.find((one) => one.emoji === emoji);
      const next = had?.mine
        ? before.flatMap((one) => (one.emoji !== emoji ? [one] : one.count <= 1 ? [] : [{ ...one, count: one.count - 1, mine: false, people: one.people?.filter((who) => who !== mine) }]))
        : had
          ? before.map((one) => (one.emoji === emoji ? { ...one, count: one.count + 1, mine: true, people: [...(one.people ?? []), mine] } : one))
          : [...before, { emoji, count: 1, mine: true, people: [mine] }];
      return { ...prev, [messageId]: next };
    });
    const { error } = await toggleMessageReaction(TARGET, messageId, mine, emoji);
    if (!error) return;
    setReactions((prev) => ({ ...prev, [messageId]: before }));
    toast("Ta réaction n'est pas passée", "err");
  }, [mine, toast]);

  const vote = useCallback(async (message: MessageRow, choice: number, on: boolean) => {
    let before = votes[message.id] ?? [];
    setVotes((prev) => {
      before = prev[message.id] ?? [];
      return { ...prev, [message.id]: withVote(before, mine, choice, on, message.poll === "plusieurs") };
    });
    const error = await sendVote(TARGET, message.id, choice, on);
    if (!error) return;
    setVotes((prev) => ({ ...prev, [message.id]: before }));
    toast(error, "err");
  }, [mine, toast, votes]);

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
    const { error } = await toggleMessagePin(TARGET, messageId, mine);
    if (error) { flip(); toast("Ça n'a pas marché, réessaie", "err"); }
  }, [mine, toast]);

  const pin = useCallback(async (messageId: string, on: boolean) => {
    const before = pins;
    setPins((prev) => (on ? [messageId, ...prev.filter((one) => one !== messageId)].slice(0, 3) : prev.filter((one) => one !== messageId)));
    const error = await setPin(id, messageId, mine, on);
    if (error) { setPins(before); toast(error, "err"); }
  }, [id, mine, pins, toast]);

  /** Retire des messages : pour tout le monde, ou seulement chez moi. */
  const remove = useCallback(async (ids: string[], everyone: boolean) => {
    const gone = new Set(ids);
    if (!everyone) setMessages((prev) => prev?.filter((one) => !gone.has(one.id)) ?? prev);
    const errors = await Promise.all(ids.map(async (one) => {
      if (outgoingOf(id).delete(one)) { setMessages((prev) => prev?.filter((row) => row.id !== one) ?? prev); return null; }
      const error = everyone ? await deleteForAll(one) : await hideMessage(mine, one);
      if (!error && everyone) patch(one, { deleted_at: new Date().toISOString(), text: "", media_url: "", media_type: "", sticker_id: null, gif_url: "", poll: "", reply_to_id: null, story_id: null });
      return error;
    }));
    const error = errors.find(Boolean);
    if (!error) return;
    toast(error, "err");
    if (!everyone) void open();
  }, [id, mine, open, patch, toast]);

  const forgetUnread = useCallback(() => setUnread(null), []);
  const emptied = useCallback(() => { setMessages([]); setMore(false); setUnread(null); }, []);

  return { messages: shown, failed, reload: open, more, older, reach, reactions, votes, starred, pins, marks, unread, forgetUnread, emptied, post, retry, edit, react, vote, endPoll, star, pin, remove };
}
export type ThreadApi = ReturnType<typeof useThread>;
