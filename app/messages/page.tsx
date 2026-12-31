"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell, IconButton } from "@/components/AppShell";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Inbox } from "@/components/messages/Inbox";
import { WelcomeArt } from "@/components/messages/InboxParts";
import { NewTalk } from "@/components/messages/NewTalk";
import { FirstMessage, RequestsRow, RequestsSheet } from "@/components/messages/Requests";
import { Thread } from "@/components/messages/Thread";
import { useInbox } from "@/components/messages/useInbox";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api/client";
import { convKey, isGroup, titleOf, type Peer, type Person } from "@/lib/conversations";
import { acceptFriendRequest, declineFriendRequest, fetchFriendship, fetchIncomingFriendRequests, type IncomingFriendRequest } from "@/lib/friends";
import { fetchPeople, toPeer } from "@/lib/inbox";
import { answerMessageRequest, fetchMessageRequests, fetchStanding, type MessageRequest } from "@/lib/message-requests";
import { onNews } from "@/lib/news";
import { fetchSeen, type Seen } from "@/lib/privacy";
import { fetchStickers, type StickerRowView } from "@/lib/stickers";
import type { Conversation, UserLite } from "@/lib/types";
import { OPEN_NEW_MESSAGE_EVENT } from "@/lib/ui-events";

const asked = () => new URLSearchParams(window.location.search);
const addressOf = (id: string) => `/messages?c=${encodeURIComponent(id)}`;
const SEEN_EVERY = 60_000;

/** L'adresse dit quelle conversation est ouverte : elle ne se lit que dans le navigateur. */
export default function MessagesPage() {
  return <Suspense fallback={null}><Messages /></Suspense>;
}

function Messages() {
  const { profile } = useSession();
  const toast = useToast();
  const me = profile?.id ?? null;
  const inbox = useInbox(me);
  const { peers, standing, refresh, arrangeOne, seen: read } = inbox;

  /** La conversation ouverte suit l'adresse : « retour » revient à la liste, et un lien la rouvre. */
  const openId = useSearchParams().get("c");
  const [jumpTo, setJumpTo] = useState<string | null>(null);
  /** Une conversation tout juste créée, avant que la liste la connaisse. */
  const [newborn, setNewborn] = useState<Peer | null>(null);
  const [starting, setStarting] = useState<{ with: UserLite[] } | null>(null);
  const [askTo, setAskTo] = useState<UserLite | null>(null);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [friendRequests, setFriendRequests] = useState<IncomingFriendRequest[]>([]);
  const [messageRequests, setMessageRequests] = useState<MessageRequest[]>([]);
  const [stickers, setStickers] = useState<Map<string, StickerRowView>>(new Map());
  const [seen, setSeen] = useState<Seen>({});
  const pushed = useRef(false);

  const active = peers?.find((one) => one.conv.id === openId) ?? (newborn?.conv.id === openId ? newborn : null);
  const mine = useMemo<Person | null>(() => profile && ({ ...profile, id: profile.id } as unknown as Person), [profile]);

  const go = useCallback((id: string, message: string | null = null) => {
    setJumpTo(message);
    const before = asked().get("c");
    if (before === id) return;
    // Une seule marche dans l'historique : passer d'une conversation à l'autre la remplace.
    if (before) return window.history.replaceState(null, "", addressOf(id));
    window.history.pushState(null, "", addressOf(id));
    pushed.current = true;
  }, []);
  const back = useCallback(() => {
    setJumpTo(null);
    if (pushed.current) { pushed.current = false; return window.history.back(); }
    window.history.replaceState(null, "", "/messages");
  }, []);

  useEffect(() => {
    const params = asked();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'adresse n'existe que dans le navigateur
    if (params.get("new") === "1") setStarting({ with: [] });
    if (params.has("demandes")) setRequestsOpen(true);
    if (params.get("new") === "1" || params.has("demandes")) window.history.replaceState(null, "", "/messages");
    const onPop = () => { pushed.current = false; };
    const onNew = () => setStarting({ with: [] });
    window.addEventListener("popstate", onPop);
    window.addEventListener(OPEN_NEW_MESSAGE_EVENT, onNew);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener(OPEN_NEW_MESSAGE_EVENT, onNew); };
  }, []);

  useEffect(() => { void fetchStickers().then((rows) => setStickers(new Map(rows.map((one) => [one.id, one])))); }, []);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    const load = () => {
      void fetchIncomingFriendRequests(me).then((rows) => { if (alive) setFriendRequests(rows); });
      void fetchMessageRequests().then((rows) => { if (alive) setMessageRequests(rows); });
    };
    load();
    const stop = onNews("bell", load);
    return () => { alive = false; stop(); };
  }, [me]);

  // Qui est en ligne : relu chaque minute, et jamais écran éteint.
  const crowd = useMemo(() => [...new Set((peers ?? []).slice(0, 40).flatMap((one) => one.people.map((two) => two.id)).concat(active?.people.map((one) => one.id) ?? []))].slice(0, 200).join(","), [peers, active]);
  useEffect(() => {
    if (!crowd) return;
    let alive = true;
    const load = () => { if (document.visibilityState === "visible") void fetchSeen(crowd.split(",")).then((next) => { if (alive) setSeen(next); }); };
    load();
    const timer = setInterval(load, SEEN_EVERY);
    return () => { alive = false; clearInterval(timer); };
  }, [crowd]);

  /** Ouvre la conversation avec quelqu'un, ou la crée. */
  const openWith = useCallback(async (other: UserLite) => {
    if (!me) return;
    const id = convKey(me, other.id);
    if (peers?.some((one) => one.conv.id === id)) return go(id);
    /* Une conversation s'ouvre entre personnes qui se suivent, ou qui ont déjà
       dit oui. Sinon, le premier message part comme une demande. */
    const friendship = await fetchFriendship(me, other.id);
    const state = friendship.state === "friends" ? "ouvert" : await fetchStanding(other.id);
    if (state === "aucune") return setAskTo(other);
    if (state === "recue") return setRequestsOpen(true);
    if (state === "envoyee") return toast(`Ton message attend la réponse de ${other.prenom}.`);
    if (state !== "ouvert") return toast("Cette conversation ne peut pas s'ouvrir pour l'instant.", "err");
    const known = await api.from("conversations").select("*").eq("id", id).maybeSingle();
    let conv = known.data as Conversation | null;
    if (!conv) {
      const row = { id, participants: [me, other.id].sort(), last_message: "", last_message_at: new Date().toISOString() };
      const { error } = await api.from("conversations").insert(row);
      if (error && error.code !== "23505") return toast("La conversation n'a pas pu s'ouvrir, réessaie", "err");
      conv = { ...row, kind: "duo" } as Conversation;
    }
    const people = await fetchPeople([other.id]);
    setNewborn(toPeer(conv, me, people));
    go(id);
    void refresh();
  }, [me, peers, go, refresh, toast]);

  // Arrivée depuis un profil : `/messages?to=koffi`.
  const toOnce = useRef(false);
  useEffect(() => {
    const target = me && peers && !toOnce.current ? asked().get("to") : null;
    if (!target || !me) return;
    toOnce.current = true;
    window.history.replaceState(null, "", "/messages");
    void api.from("users").select("id, prenom, pseudo, avatar_color, avatar_url, account_type, verified").ilike("pseudo", target).neq("id", me).maybeSingle()
      .then(({ data }) => (data ? openWith(data as UserLite) : toast("Ce compte n'existe plus", "err")));
  }, [me, peers, openWith, toast]);

  // Une adresse vers une conversation qui n'est pas, ou plus, la mienne.
  useEffect(() => {
    if (!openId || !peers || active) return;
    const timer = setTimeout(() => { toast("Cette conversation n'est plus dans ta liste", "err"); window.history.replaceState(null, "", "/messages"); }, 2500);
    return () => clearTimeout(timer);
  }, [openId, peers, active, toast]);

  async function onFriend(request: IncomingFriendRequest, action: "accept" | "decline") {
    if (!me) return;
    const error = action === "accept" ? await acceptFriendRequest(me, request.sender_id, request.id) : await declineFriendRequest(me, request.id);
    if (error) return toast(error, "err");
    setFriendRequests((prev) => prev.filter((row) => row.id !== request.id));
    toast(action === "accept" ? "Demande d'ami acceptée" : "Demande refusée");
  }
  async function onAnswer(request: MessageRequest, accept: boolean) {
    const { data, error } = await answerMessageRequest(request.id, accept);
    if (error) return toast(error, "err");
    setMessageRequests((prev) => prev.filter((row) => row.id !== request.id));
    if (!accept || !data?.conversation) return toast("Demande refusée");
    setRequestsOpen(false);
    await refresh();
    go(data.conversation);
  }
  const onOpen = useCallback((peer: Peer, message?: string) => go(peer.conv.id, message ?? null), [go]);
  const left = useCallback(() => { back(); setNewborn(null); void refresh(); }, [back, refresh]);
  const recent = peers?.find((one) => !standing[one.conv.id]?.hidden);

  return (
    <AppShell title="Messages" path="~/messages" wide immersive action={<IconButton label="Nouvelle conversation" name="edit" dataTour="messages-new" onClick={() => setStarting({ with: [] })} />}>
      <div className="msgs" data-tour="messages-list">
        {me ? (
          <Inbox me={me} peers={peers} standing={standing} seen={seen} openId={active ? openId : null} failed={inbox.failed} onOpen={onOpen} onNew={() => setStarting({ with: [] })} onReload={() => void refresh()}
            onArrange={arrangeOne} onSeen={read} onGone={(id) => { if (openId === id) back(); void refresh(); }}
            requests={<RequestsRow messages={messageRequests} friends={friendRequests} onOpen={() => setRequestsOpen(true)} />} />
        ) : <div className="list" />}
        <div className={`pane${active ? " open" : ""}`}>
          {active && mine ? (
            <Thread key={active.conv.id + (jumpTo ?? "")} peer={active} me={mine} peers={peers ?? []} standing={standing[active.conv.id]} seen={seen} stickers={stickers} onStickerAdded={(one) => setStickers((prev) => new Map(prev).set(one.id, one))} jumpTo={jumpTo}
              onBack={back} onRead={read} onArrange={arrangeOne} onPerson={(person) => void openWith(person)} onGroupWith={(person) => setStarting({ with: [person] })} onChanged={() => void refresh()} onLeft={left} />
          ) : (
            <div className="dn-welcome dm-wall">
              <WelcomeArt />
              <h2 className="disp">Choisis une conversation</h2>
              <div className="dn-welcome-cta">
                <button type="button" className="btn pri" onClick={() => setStarting({ with: [] })}><FxIcon name="edit" size={17} />Nouvelle conversation</button>
                {recent ? <button type="button" className="btn soft" onClick={() => onOpen(recent)}>{isGroup(recent.conv) ? "Reprendre" : "Reprendre avec"} {titleOf(recent)}</button> : null}
              </div>
            </div>
          )}
        </div>
      </div>
      <RequestsSheet open={requestsOpen} onClose={() => setRequestsOpen(false)} messages={messageRequests} friends={friendRequests} onAnswer={onAnswer} onFriend={onFriend} />
      <FirstMessage key={askTo?.id ?? "personne"} person={askTo} onClose={() => setAskTo(null)} />
      {me && starting ? <NewTalk me={me} open start={starting.with} onClose={() => setStarting(null)} onPerson={(person) => void openWith(person)} onGroup={(id) => { void refresh().then(() => go(id)); }} /> : null}
    </AppShell>
  );
}
