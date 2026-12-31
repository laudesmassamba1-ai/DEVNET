"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell, IconButton } from "@/components/AppShell";
import { CallButtons, participantsFromUsers } from "@/components/calls/CallButtons";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { Icon } from "@/components/Icon";
import { TypingLine } from "@/components/TypingDots";
import { DmActions, DmMessage } from "@/components/messages/DmMessage";
import { MessageAttachmentButtons } from "@/components/MessageAttachments";
import { ChatComposer } from "@/components/ChatComposer";
import { messagePreview } from "@/lib/message-preview";
import { FxIcon } from "@/components/flamme/FxIcon";
import { plainError } from "@/lib/api/call";
import { FirstMessage, RequestsRow, RequestsSheet } from "@/components/messages/Requests";
import { answerMessageRequest, fetchMessageRequests, fetchStanding, type MessageRequest } from "@/lib/message-requests";
import { onNews } from "@/lib/news";
import { useToast } from "@/components/Toast";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { badgeFor, xpOf } from "@/lib/verification";
import { loadAuthorXp } from "@/lib/author-xp";
import { api } from "@/lib/api/client";
import { uploadMedia } from "@/lib/media";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sounds";
import { useSession } from "@/hooks/useSession";
import { useTyping } from "@/hooks/useTyping";
import { listTime } from "@/lib/utils";
import {
  createForwardedMessage,
  mergeMessage,
  setMessageDeliveryStatus,
  sortMessages,
  type MessageDeliveryStatus,
  type MessageRow,
} from "@/lib/message-delivery";
import {
  fetchUnreadConversations,
  markConversationRead,
} from "@/lib/notifications";
import {
  fetchConversationReadMarks,
  markConversationRead as markRead,
  receiptFor,
} from "@/lib/reads";
import {
  deleteMessage,
  fetchMessageReactions,
  fetchPinnedMessageIds,
  toggleMessagePin,
  toggleMessageReaction,
  type ReactionsByMessage,
  type ReactionSummary,
} from "@/lib/messages";
import type { Conversation, DirectMessage, UserLite } from "@/lib/types";
import { canSendMessage, attachmentColumns, type MessageAttachment } from "@/lib/message-media";
import { noteFields, type RecordedNote } from "@/lib/voice/note";
import {
  acceptFriendRequest,
  declineFriendRequest,
  fetchFriendship,
  fetchIncomingFriendRequests,
  type IncomingFriendRequest,
} from "@/lib/friends";
import { fetchStickers, type StickerRowView } from "@/lib/stickers";
import { convKey, filterConversations, type Peer } from "@/lib/conversations";
import { focusOnMount } from "@/lib/focus-on-mount";
import { OPEN_NEW_MESSAGE_EVENT } from "@/lib/ui-events";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";
import {
  enqueueOfflineMessage,
  isRetryableOfflineError,
  OFFLINE_MUTATION_SENT_EVENT,
} from "@/lib/offline-queue";
import { SlideMark } from "@/components/flamme/SlideMark";
import Link from "next/link";
import { ConversationTools } from "@/components/messages/QuietSheet";
import { fetchQuiet, isArchived, isMuted, type Quiet } from "@/lib/quiet";
import { ConversationSkeleton, InboxEmpty, ThreadSkeleton, WelcomeArt } from "@/components/messages/InboxParts";
import { HOUSE_STICKERS, stickerById } from "@/lib/sticker-catalog";

/**
 * Pastille non-lue d'une conversation.
 *
 * Même règle que la cloche : le compteur apparaît sans animation, et ne
 * rebondit (`mo-pop`) que quand le nombre **augmente** — un message
 * nouveau est un événement ; une lecture n'est pas une surprise. Le
 * composant local encapsule la comparaison, la ligne de liste reste
 * simple.
 */
function UnreadBadge({ count }: { count: number }) {
  const prev = useRef(count);
  const [popKey, setPopKey] = useState(0);
  useEffect(() => {
    if (count > prev.current) setPopKey((k) => k + 1);
    prev.current = count;
  }, [count]);

  if (count <= 0) return null;
  return (
    <span
      key={popKey}
      className={`flex size-4.5 items-center justify-center
        rounded-[var(--radius-pill)] bg-signal font-mono text-12 font-bold leading-none text-void
        ${popKey > 0 ? "mo-pop" : ""}`}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Le sticker maison qui part avec « Dire bonjour ». */
const HELLO_STICKER = HOUSE_STICKERS.find((sticker) => sticker.builtin === "coucou")?.id ?? HOUSE_STICKERS[0].id;

/** Deux messages du même auteur, à moins de cinq minutes : une seule suite. */
function follows(a: MessageRow, b: MessageRow): boolean {
  return (
    a.author_id === b.author_id &&
    dayStamp(a.created_at) === dayStamp(b.created_at) &&
    Date.parse(b.created_at) - Date.parse(a.created_at) < 300_000
  );
}

/** Clé du carnet de conversations suivies (local à l'appareil). */
const FAVORITES_KEY = "devnet:messaging:favorites";

/** Jour calendaire d'un message, dans le fuseau de l'appareil. */
function dayStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Le libellé d'un séparateur de jour, à la WhatsApp : « Aujourd'hui »,
 * « Hier », puis la date complète. Il ne sert qu'au fil, jamais à la
 * liste : la liste montre l'heure, le fil montre le jour.
 */
function dayHeading(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((today.getTime() - target.getTime()) / 86_400_000);
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  const label = d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Aperçu court d'un message pour la conversation épinglée. */
function previewOf(text: string, max = 66): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Ajoute un message reçu à la liste affichée, sans doublon. */
export default function MessagesPage() {
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();

  const [convs, setConvs] = useState<Peer[] | null>(() => {
    if (typeof window === "undefined") return null;
    return peekCachedQuery<Peer[]>("conversations");
  });
  const [active, setActive] = useState<Peer | null>(null);
  const [messages, setMessages] = useState<MessageRow[] | null>(null);
  // Le texte du champ vit dans le composeur ; l’écran ne garde qu’un
  // miroir pour l’envoi et la correction. Faire remonter chaque touche
  // re-rendait toute la conversation et rendait la frappe pâteuse sur
  // téléphone. `composerReset` vide le brouillon après un envoi.
  const [text, setText] = useState("");
  const textRef = useRef("");
  const [composerReset, setComposerReset] = useState(0);

  const clearDraft = useCallback(() => {
    textRef.current = "";
    setText("");
    setComposerReset((value) => value + 1);
  }, []);
  const [openNew, setOpenNew] = useState(false);
  /** Recherche dans la **liste** des conversations : filtre d'affichage. */
  const [search, setSearch] = useState("");
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread" | "favorites" | "archived">("all");
  /** Conversations archivées ou en sourdine : ton rangement, invisible pour l'autre. */
  const [quiet, setQuiet] = useState<Quiet["conversations"]>([]);
  const loadQuiet = useCallback(() => void fetchQuiet(true).then((next) => setQuiet(next.conversations)), []);
  useEffect(() => { if (profile?.id) loadQuiet(); }, [profile?.id, loadQuiet]);
  /** Conversations suivies : rangées en tête de liste, filtre « Favoris ». */
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  /** Recherche de contacts dans la feuille « nouvelle conversation ». */
  const [userSearch, setUserSearch] = useState("");
  const [users, setUsers] = useState<UserLite[]>([]);
  const [friendRequests, setFriendRequests] = useState<IncomingFriendRequest[]>([]);
  const [messageRequests, setMessageRequests] = useState<MessageRequest[]>([]);
  const [requestsOpen, setRequestsOpen] = useState(false);
  /** Une personne qu'on ne suit pas mutuellement : son premier message est une demande. */
  const [askTo, setAskTo] = useState<UserLite | null>(null);

  /* La palette de commandes peut demander « nouvelle conversation ».
     Depuis un autre écran, le drapeau passe par l'adresse ; depuis
     Messages, l'événement suffit. Dans les deux cas la feuille s'ouvre
     une seule fois, puis l'adresse est nettoyée. */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setOpenNew(true);
      params.delete("new");
      const rest = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${rest ? `?${rest}` : ""}`,
      );
    }
    const open = () => setOpenNew(true);
    window.addEventListener(OPEN_NEW_MESSAGE_EVENT, open);
    return () => window.removeEventListener(OPEN_NEW_MESSAGE_EVENT, open);
  }, []);

  // Les demandes reçues se lisent au chargement : elles doivent être
  // visibles sans ouvrir le sélecteur, sinon personne ne les accepte.
  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    const read = () => {
      void fetchIncomingFriendRequests(profile.id).then((rows) => {
        if (alive) setFriendRequests(rows);
      });
      void fetchMessageRequests().then((rows) => {
        if (alive) setMessageRequests(rows);
      });
    };
    read();
    const stop = onNews("bell", read);
    if (new URLSearchParams(window.location.search).has("demandes")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ouverture demandée par la notification
      setRequestsOpen(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
    return () => {
      alive = false;
      stop();
    };
  }, [profile?.id]);
  /** Messages non lus par conversation, avec leur quantité. */
  const [unreadConvs, setUnreadConvs] = useState<Record<string, number>>({});
  /* Deux lectures de la liste, pour le volet de droite : combien de
     messages attendent, et qui a écrit en dernier. */
  const waiting = useMemo(
    () => (convs ?? []).reduce((n, c) => n + (unreadConvs[c.conv.id] ?? 0), 0),
    [convs, unreadConvs],
  );
  const mostRecent = useMemo(() => {
    const list = convs ?? [];
    if (list.length === 0) return null;
    return list.reduce((best, c) =>
      new Date(c.conv.last_message_at) > new Date(best.conv.last_message_at) ? c : best,
    );
  }, [convs]);

  /**
   * Instants de lecture par personne, dans la conversation ouverte.
   *
   * Ce n'est pas une notification : c'est l'**état** de lecture, relu à
   * l'ouverture puis recalculé à chaque message reçu. Un `✓✓` posé au
   * clic ne survivrait pas au changement d'appareil ; celui-ci, si.
   */
  const [readMarks, setReadMarks] = useState<Record<string, string | null>>({});
  /** Prénoms des pairs dont le signal de frappe est actif. */
  const [typingNames, setTypingNames] = useState<string[]>([]);
  /** Réactions agrégées par message, pour la conversation ouverte. */
  const [reactions, setReactions] = useState<ReactionsByMessage>({});
  /** Messages épinglés par **moi** — les épingles sont privées. */
  const [pins, setPins] = useState<Set<string>>(new Set());
  /** Le message auquel la prochaine envoi répondra. */
  const [replyTo, setReplyTo] = useState<DirectMessage | null>(null);
  /** Le message en cours de correction — `null` quand on écrit du neuf. */
  const [editing, setEditing] = useState<DirectMessage | null>(null);
  /** Le prochain message part comme bloc de code (migration 041). */
  const [asCode, setAsCode] = useState(false);
  /**
   * Catalogue des stickers, indexé par identifiant : un message ne
   * stocke que `sticker_id`, et la bulle a besoin du glyphe. Une seule
   * requête pour tout l'écran, refaite jamais — le catalogue change
   * rarement, et un sticker retiré laisse simplement une bulle sans
   * image plutôt qu'un écran en erreur.
   */
  const [stickerCatalog, setStickerCatalog] = useState<Map<string, StickerRowView>>(new Map());

  /** Le message dont la feuille d'actions est ouverte. */
  const [actingOn, setActingOn] = useState<MessageRow | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<DirectMessage | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const openedRef = useRef<string | null>(null);
  const openId = active?.conv.id ?? null;
  /** Le fil est-il collé au bas ? Sinon, on propose d'y revenir. */
  const wallRef = useRef<HTMLDivElement>(null);
  const [wallAtBottom, setWallAtBottom] = useState(true);
  /** Conversation dont le chargement est terminé — le canal peut livrer en direct. */
  const loadStateRef = useRef<{ cid: string; ready: boolean } | null>(null);
  /** Messages reçus pendant le chargement, rejoués quand il se termine. */
  const pendingRef = useRef<DirectMessage[]>([]);
  /** Messages locaux gardés jusqu'à confirmation du serveur, par conversation. */
  const pendingOutgoingRef = useRef(new Map<string, Map<string, MessageRow>>());

  const sending = messages?.some((message) => message.deliveryStatus === "sending") ?? false;
  /** Un fichier est en cours de téléversement : le composeur reste bloqué. */
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Les favoris restent sur l'appareil : c'est un classement de lecture,
  // pas une donnée du compte. Une conversation favorite remonte en tête
  // sans toucher à l'ordre des messages.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (raw) setFavorites(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* stockage indisponible : la fonctionnalité reste locale et silencieuse */
    }
  }, []);

  const toggleFavorite = useCallback((conversationId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(conversationId)) next.delete(conversationId);
      else next.add(conversationId);
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      } catch {
        /* rien à faire : le classement reste valable pour la session */
      }
      return next;
    });
  }, []);

  const profileId = profile?.id;

  /*
   * La frappe (« X écrit… ») passe par un canal `broadcast` **distinct**
   * de celui des messages : `api.channel()` réutilise l'instance
   * d'un topic déjà existant, et ajouter une liaison à un canal déjà
   * abonné lève « cannot add `postgres_changes` callbacks after
   * `subscribe()` ». Deux topics, donc deux canaux — un pour la donnée
   * (`dm-<conv>`), un pour le signal volatil (`dm-typing-<conv>`).
   */
  const { peers: typingPeers, notifyTyping, stopTyping } = useTyping(
    active ? `dm-typing-${active.conv.id}` : null,
    profile?.id ?? null,
    active?.conv.participants,
  );

  /**
   * Lecture des conversations — fonction pure.
   *
   * Elle était écrite deux fois dans cette page : une version mémorisée pour
   * l'envoi d'un message, une version recopiée dans l'effet de montage. Les
   * deux tournaient, donc chaque ouverture de page déclenchait deux fois la
   * cascade requêtes/conversations + N requêtes/users. Une seule version,
   * dont l'effet ne fait que lire le résultat.
   */
  const fetchConvs = useCallback(async (): Promise<Peer[]> => {
    if (!profileId) return [];

    return cachedQuery("conversations", [profileId], async () => {
      const { data } = await api
        .from("conversations")
        .select("*")
        .contains("participants", [profileId])
        .order("last_message_at", { ascending: false });

      const rows = (data as Conversation[]) ?? [];
      const peers = await Promise.all(rows.map(async (conv) => {
        const otherId = conv.participants.find((p) => p !== profileId);
        if (!otherId) return { conv, other: null };
        const { data: u } = await api
          .from("users")
          .select("id, prenom, pseudo, avatar_color, avatar_url, account_type, verified, dm_media")
          .eq("id", otherId)
          .single();
        return { conv, other: (u as UserLite) ?? null };
      }));

      const xp = await loadAuthorXp(peers.map((p) => p.other?.id));
      if (xp.size === 0) return peers;
      return peers.map((p) => {
        const value = p.other ? xp.get(p.other.id) : undefined;
        if (!p.other || value === undefined) return p;
        return { ...p, other: { ...p.other, xp: value } };
      });
    });
  }, [profileId]);

  /**
   * Recharge et remplace l'état — pour les actions utilisateur.
   *
   * `isAlive` n'est passé que par l'effet de montage, qui doit ignorer
   * la réponse si le composant a été démonté entre la requête et son
   * retour. Les actions utilisateur l'appellent sans argument : elles
   * sont déclenchées depuis un composant vivant, donc le test serait
   * toujours vrai et ne coûterait rien.
   *
   * Ce chemin est unique : avant, l'effet de montage et ce callback
   * listaient les conversations chacun de leur côté, et il fallait
   * maintenir les deux en phase.
   */
  const refresh = useCallback(async (isAlive?: () => boolean) => {
    // Une action vient de changer la conversation : la version mémorisée
    // ne doit pas repeindre l'ancien dernier message avant la nouvelle.
    invalidateCache("conversations");
    const [peers, unread] = await Promise.all([
      fetchConvs(),
      profileId ? fetchUnreadConversations(profileId) : Promise.resolve<Record<string, number>>({}),
    ]);
    if (isAlive && !isAlive()) return;
    setConvs(peers);
    setUnreadConvs(unread);
  }, [fetchConvs, profileId]);

  useEffect(() => {
    // Le corps du loader est inliné ici plutôt qu'appelé : la règle
    // `set-state-in-effect` suit l'appel d'un `useCallback` du même
    // composant, mais accepte la forme IIFE locale avec garde de montage.
    let alive = true;
    void (async () => {
      const [peers, unread] = await Promise.all([
        fetchConvs(),
        profileId
          ? fetchUnreadConversations(profileId)
          : Promise.resolve<Record<string, number>>({}),
      ]);
      if (!alive) return;
      setConvs(peers);
      setUnreadConvs(unread);
    })();
    return () => {
      alive = false;
    };
  }, [refresh, fetchConvs, profileId]);

  // Le volet de gauche suit aussi les conversations non ouvertes. Sans
  // ce canal par utilisateur, un message reçu dans un autre fil n'actualise
  // pas son aperçu tant qu'on ne change pas d'écran.
  useEffect(() => {
    if (!profileId) return;
    const channel = api
      .channel(`dm-inbox-${profileId}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "conversations",
        filter: `participants=cs.{${profileId}}`,
      }, () => {
        void refresh();
      })
      .subscribe();
    return () => {
      void api.removeChannel(channel);
    };
  }, [profileId, refresh]);

  // Temps réel sur la conversation ouverte
  useEffect(() => {
    if (!active) {
      loadStateRef.current = null;
      return;
    }

    const cid = active.conv.id;
    const opened = loadStateRef.current?.cid !== cid;
    let alive = true;
    // Le chargement repart de zéro : tant qu'il n'est pas fini, les
    // messages reçus vont dans le buffer au lieu de se perdre dans une
    // liste encore vide ou déjà parti consulter la précédente
    // conversation.
    loadStateRef.current = { cid, ready: false };
    pendingRef.current = [];

    // Un texte ou une correction commencés dans le fil qu'on quitte ne
    // doivent pas partir dans celui-ci. On vide **à l'ouverture**, pas
    // après le chargement : sur un réseau lent, ce qu'on tape en
    // attendant l'historique disparaissait.
    if (opened) {
      setReplyTo(null);
      setEditing(null);
      setAsCode(false);
      clearDraft();
    }

    (async () => {
      // Du plus récent au plus ancien, puis retourné : on charge les
      // **derniers** 100 messages, jamais les 100 premiers d'une
      // conversation qui en a mille.
      const { data } = await api
        .from("direct_messages").select("*").eq("conversation_id", cid)
        .order("created_at", { ascending: false }).limit(100);
      const rows = ((data as DirectMessage[]) ?? []).reverse();
      // Qui a changé de conversation pendant la lecture ? La réponse
      // n'a plus sa place — elle parlerait d'un autre fil.
      if (!alive || active?.conv.id !== cid) return;

      // Les messages qui sont tombés pendant la lecture sont rejoués par
      //-dessus, dédupliqués, et l'ensemble est trié.
      const pending = pendingRef.current;
      pendingRef.current = [];
      const outgoing = pendingOutgoingRef.current.get(cid);
      for (const message of [...rows, ...pending]) outgoing?.delete(message.id);
      const merged = [...(outgoing?.values() ?? []), ...rows, ...pending]
        .reduce<MessageRow[]>((result, message) => mergeMessage(result, message), []);
      if (outgoing) {
        for (const [id, message] of outgoing) {
          if (!message.deliveryStatus) outgoing.delete(id);
        }
      }
      if (outgoing?.size === 0) pendingOutgoingRef.current.delete(cid);
      setMessages(sortMessages(merged));
      loadStateRef.current = { cid, ready: true };

      // Réactions et épingles en **deux requêtes** pour toute la
      // conversation : une par bulle rendrait l'ouverture de l'écran
      // proportionnelle à la longueur de l'historique.
      if (profileId && rows.length > 0) {
        const [rx, pinned] = await Promise.all([
          fetchMessageReactions("direct_message", rows.map((r) => r.id), profileId),
          fetchPinnedMessageIds("direct_message", profileId),
        ]);
        if (!alive || active?.conv.id !== cid) return;
        setReactions(rx);
        setPins(pinned);
      } else {
        setReactions({});
        setPins(new Set());
      }

      // L'état de lecture est relu **à l'ouverture**, puis on marque
      // lu : l'ordre compte. Marquer avant de lire ferait clignoter un `✓✓`
      // sur un message qui n'était pas encore affiché — c'est-à-dire
      // annoncer une lecture qui n'a pas eu lieu.
      if (profileId) {
        const marks = await fetchConversationReadMarks(cid);
        if (!alive || active?.conv.id !== cid) return;
        setReadMarks(marks);

        const dernier = rows[rows.length - 1] ?? pending[pending.length - 1];
        if (dernier) {
          await markRead(cid, profileId);
          if (!alive || active?.conv.id !== cid) return;
          setReadMarks((prev) => ({ ...prev, [profileId]: new Date().toISOString() }));
        }
      }
    })();

    const channel = api
      .channel(`dm-${cid}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "direct_messages",
          filter: `conversation_id=eq.${cid}` },
        ({ new: m }: { new: DirectMessage }) => {
          const msg = m;
          const st = loadStateRef.current;
          if (st?.cid !== cid || !st.ready) {
            if (st?.cid === cid) pendingRef.current.push(msg);
            return;
          }
          const outgoing = pendingOutgoingRef.current.get(cid);
          outgoing?.delete(msg.id);
          if (outgoing?.size === 0) pendingOutgoingRef.current.delete(cid);
          setMessages((prev) => (prev === null ? prev : mergeMessage(prev, msg)));

          if (profileId && msg.author_id !== profileId) {
            void markRead(cid, profileId);
            void markConversationRead(profileId, cid);
            setReadMarks((prev) => ({ ...prev, [profileId]: new Date().toISOString() }));
            void refresh();
          }
        })
      // Une correction arrive comme un **UPDATE**, pas comme un INSERT :
      // sans cette liaison, le texte corrigé ne s'afficherait qu'au
      // rechargement — et deux personnes dans la conversation liraient
      // deux versions différentes du même message.
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "direct_messages",
          filter: `conversation_id=eq.${cid}` },
        ({ new: m }: { new: DirectMessage }) => {
          const st = loadStateRef.current;
          if (st?.cid !== cid || !st.ready) return;
          setMessages((prev) => (prev === null ? prev : mergeMessage(prev, m)));
        })
      .subscribe();

    return () => {
      alive = false;
      // `removeChannel` ferme **et** retire le canal du client : sans le
      // retrait, rouvrir la même conversation retrouverait l'ancienne
      // instance, déjà abonnée, et `.on()` lèverait à nouveau.
      void api.removeChannel(channel);
    };
  }, [active, profileId, refresh, clearDraft]);

  // Les prénoms des pairs qui tapent : on résout les identifiants
  // reçus par le canal en noms affichables, sinon la ligne dirait «
  // u-thabo écrit ».
  useEffect(() => {
    if (typingPeers.length === 0) {
      // La dérivation passe par le rendu, pas par un effet : on filtre
      // à l'affichage plutôt que de maintenir un second état en
      // synchronisation — l'effet n'existe plus pour le cas vide.
      return;
    }

    let alive = true;
    (async () => {
      const { data } = await api
        .from("users")
        .select("id, prenom")
        .in("id", typingPeers.map((p) => p.userId));

      if (!alive) return;
      const noms = (data as { id: string; prenom: string }[] | null) ?? [];
      setTypingNames(noms.map((n) => n.prenom));
    })();

    return () => {
      alive = false;
    };
  }, [typingPeers]);

  useEffect(() => {
    // On défile le **conteneur** de messages, jamais la fenêtre. Un
    // `scrollIntoView` remonte tous les ancêtres défilants : quand la
    // conversation tenait dans la vue, il faisait glisser toute la page
    // — la coque remontait sous le bandeau et le composeur se retrouvait
    // hors écran.
    const wall = endRef.current?.parentElement;
    if (!wall || !messages?.length) return;
    // À l'ouverture, on est déjà en bas ; seul un message neuf défile.
    const known = openedRef.current === openId;
    openedRef.current = openId;
    wall.scrollTo({ top: wall.scrollHeight, behavior: known ? "smooth" : "auto" });
    // Le champ qui grandit ou le clavier qui s'ouvre ne cachent pas la fin.
    let pinned = true;
    const follow = () => {
      pinned = wall.scrollHeight - wall.scrollTop - wall.clientHeight < 80;
    };
    const watch = new ResizeObserver(() => {
      if (pinned) wall.scrollTop = wall.scrollHeight;
    });
    watch.observe(wall);
    for (const child of wall.children) watch.observe(child);
    wall.addEventListener("scroll", follow, { passive: true });
    return () => {
      watch.disconnect();
      wall.removeEventListener("scroll", follow);
    };
  }, [messages, openId]);

  useEffect(() => {
    if (!openNew || !profileId) return;
    let alive = true;

    (async () => {
      const q = userSearch.trim();
      let query = api
        .from("users")
        .select("id, prenom, pseudo, avatar_color, avatar_url, account_type, verified")
        .neq("id", profileId!)
        .limit(20);

      if (q) query = query.ilike("pseudo", `%${q}%`);
      const { data } = await query;
      if (alive) setUsers((data as UserLite[]) ?? []);
    })();

    return () => {
      alive = false;
    };
  }, [openNew, userSearch, profileId]);

  /**
   * Ouvre (ou crée) la conversation avec `other`.
   *
   * Une seule fonction pour deux points d'entrée : le sélecteur de
   * contacts, et le lien `?to=pseudo` envoyé par un profil public. Si
   * chaque chemin calculait son propre identifiant de conversation, il
   * y aurait deux endroits où se tromper — et « ça marche quand on
   * clique dans la liste mais pas quand on arrive depuis un profil »
   * serait exactement le genre de bug qu'on ne voit qu'en production.
   */
  async function respondFriendRequest(
    request: IncomingFriendRequest,
    action: "accept" | "decline",
  ) {
    if (!profile) return;
    const error =
      action === "accept"
        ? await acceptFriendRequest(profile.id, request.sender_id, request.id)
        : await declineFriendRequest(profile.id, request.id);
    if (error) {
      toast(error, "err");
      return;
    }
    setFriendRequests((prev) => prev.filter((row) => row.id !== request.id));
    toast(action === "accept" ? "Demande d'ami acceptée" : "Demande refusée");
  }

  async function answerRequest(request: MessageRequest, accept: boolean) {
    const { data, error } = await answerMessageRequest(request.id, accept);
    if (error) return toast(error, "err");
    setMessageRequests((prev) => prev.filter((row) => row.id !== request.id));
    if (!accept || !data?.conversation) return toast("Demande refusée");
    setRequestsOpen(false);
    await startConversation(request.person);
    void refresh();
  }

  async function startConversation(other: UserLite) {
    if (!profile) return;

    /*
     * Une conversation s'ouvre entre personnes qui se suivent, ou qui ont
     * déjà dit oui. Sinon, le premier message part comme une demande. Le
     * contrôle est ici, au seul endroit qui crée une conversation, donc
     * aussi pour l'arrivée par `?to=pseudo`.
     */
    const friendship = await fetchFriendship(profile.id, other.id);
    const standing = friendship.state === "friends" ? "ouvert" : await fetchStanding(other.id);
    if (standing !== "ouvert") {
      setOpenNew(false);
      if (standing === "aucune") return setAskTo(other);
      if (standing === "recue") return setRequestsOpen(true);
      if (standing === "envoyee") return toast(`Ton message attend la réponse de ${other.prenom}.`);
      toast(
        friendship.state === "outgoing"
          ? `Ta demande à @${other.pseudo} attend une réponse.`
          : `Demande @${other.pseudo} en ami pour ouvrir la conversation.`,
        "err",
      );
      return;
    }

    const id = convKey(profile.id, other.id);

    const { data } = await api
      .from("conversations").select("*").eq("id", id).maybeSingle();

    let conv = data as Conversation | null;

    if (!conv) {
      const row = {
        id,
        participants: [profile.id, other.id].sort(),
        last_message: "",
        last_message_at: new Date().toISOString(),
      };
      const { data: ins } = await api
        .from("conversations").insert(row).select().single();
      conv = (ins as Conversation) ?? row;
    }

    setActive({ conv, other });
    setOpenNew(false);
    setUserSearch("");
    // Ouvrir une conversation, c'est la lire : on marque ses
    // notifications comme lues ici aussi, comme dans `openConversation`.
    // Sans cela, une conversation ouverte par « ?to=pseudo » resterait
    // « non lue » malgré la lecture, et la pastille de la liste
    // refuserait de disparaître.
    await markConversationRead(profile.id, id);
    setUnreadConvs((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  /**
   * Ouvrir une conversation, c'est la lire.
   *
   * On marque donc ses notifications comme lues au moment de
   * l'ouvrir, et pas à un bouton « tout lu » du centre. Sans cela, un
   * message resterait « non lu » après avoir été lu, et la cloche
   * compterait des messages que la personne a déjà vus — un
   * compteur qui ne revient jamais à zéro, donc qu'on finit par
   * ignorer.
   *
   * La lecture vit dans `notifications.read_at` : une seule source de
   * vérité pour la cloche et pour cette liste, donc pas de table
   * `conversation_reads` qui finirait par diverger de la première.
   */
  async function openConversation(peer: Peer) {
    setActive(peer);
    if (!profile) return;

    await markConversationRead(profile.id, peer.conv.id);
    setUnreadConvs((prev) => {
      const next = { ...prev };
      delete next[peer.conv.id];
      return next;
    });
  }

  const openWith = startConversation;

  /**
   * Arrivée depuis un profil public : `/messages?to=koffi`.
   *
   * On lit le pseudo, on résout l'utilisateur, puis on ouvre la même
   * conversation que si l'on avait cliqué dans la liste. Le paramètre est
   * retiré de l'URL ensuite : sans cela, revenir en arrière rouvrirait
   * cette conversation au lieu de revenir à la liste — un effet
   * secondaire que le visiteur n'a pas demandé.
   */
  /* `?c=` : une notification ou une bannière ouvre la conversation elle-même. */
  const askedConv = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (askedConv.current === undefined) askedConv.current = new URLSearchParams(window.location.search).get("c");
    const peer = askedConv.current && convs?.find((one) => one.conv.id === askedConv.current);
    if (!peer) return;
    askedConv.current = null;
    void openConversation(peer);
    window.history.replaceState({}, "", window.location.pathname);
  });

  useEffect(() => {
    if (!profile) return;
    const target = new URLSearchParams(window.location.search).get("to");
    if (!target) return;

    let alive = true;
    (async () => {
      const { data } = await api
        .from("users")
        .select("id, prenom, pseudo, avatar_color, avatar_url, account_type, verified")
        .ilike("pseudo", target)
        .neq("id", profile.id)
        .maybeSingle();

      if (!alive || !data) return;
      await startConversation(data as UserLite);

      const clean = new URL(window.location.href);
      clean.searchParams.delete("to");
      window.history.replaceState({}, "", clean.toString());
    })();

    return () => {
      alive = false;
    };
    // `startConversation` est recréé à chaque rendu ; on ne veut pas
    // relancer la résolution du pseudo à chaque frappe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  /**
   * Pose ou retire une réaction, en **optimiste**.
   *
   * La pastille change tout de suite ; si l'écriture échoue, on remet
   * l'état d'avant. Un aller-retour réseau de plusieurs centaines de
   * millisecondes sur un pouce qui vient d'appuyer donne l'impression
   * que le clic n'a pas pris — c'est le défaut qu'on corrige ici.
   */
  async function toggleReaction(messageId: string, emoji: string) {
    if (!profile) return;
    const before = reactions;

    setReactions((prev) => {
      const list = prev[messageId] ?? [];
      const existing = list.find((r) => r.emoji === emoji);
      let next: ReactionSummary[];

      if (existing?.mine) {
        next =
          existing.count <= 1
            ? list.filter((r) => r.emoji !== emoji)
            : list.map((r) =>
                r.emoji === emoji ? { ...r, count: r.count - 1, mine: false } : r,
              );
      } else if (existing) {
        next = list.map((r) =>
          r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r,
        );
      } else {
        next = [...list, { emoji, count: 1, mine: true }];
      }

      return { ...prev, [messageId]: next };
    });

    const { error } = await toggleMessageReaction(
      "direct_message",
      messageId,
      profile.id,
      emoji,
    );

    if (error) {
      setReactions(before);
      toast("Réaction impossible", "err");
    }
  }

  async function copyText(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast("Message copié");
    } catch {
      toast("Le presse-papiers est indisponible ici", "err");
    }
  }

  async function togglePin(messageId: string) {
    if (!profile) return;
    const wasPinned = pins.has(messageId);

    setPins((prev) => {
      const next = new Set(prev);
      if (wasPinned) next.delete(messageId);
      else next.add(messageId);
      return next;
    });

    const { error } = await toggleMessagePin("direct_message", messageId, profile.id);
    if (error) {
      setPins((prev) => {
        const next = new Set(prev);
        if (wasPinned) next.add(messageId);
        else next.delete(messageId);
        return next;
      });
      toast("Épingle impossible", "err");
    }
  }

  async function removeMessage(messageId: string) {
    const before = messages;
    // Optimiste : le message disparaît tout de suite. La base reste
    // l'arbitre — si elle refuse (message d'un autre, politique changée),
    // on remet la liste telle qu'elle était et on le dit.
    setMessages((prev) => (prev ? prev.filter((m) => m.id !== messageId) : prev));

    const { error } = await deleteMessage(messageId);
    if (error) {
      setMessages(before);
      toast("Suppression refusée", "err");
      return;
    }
    if (replyTo?.id === messageId) setReplyTo(null);
    toast("Message supprimé");
  }

  /**
   * Cartes de story attachées aux messages privés.
   *
   * `null` = story introuvable ou expirée : le message a été écrit, la story
   * a vécu 24 h. On le dit au lieu de laisser un cadre vide.
   */
  // Le catalogue est chargé une fois, même si aucun message n'a de
  // sticker : la requête est petite, et l'alternative — la déclencher
  // au premier sticker rencontré — rendrait la première bulle vide
  // pendant un aller-retour.
  useEffect(() => {
    let alive = true;
    void fetchStickers().then((rows) => {
      if (alive) setStickerCatalog(new Map(rows.map((row) => [row.id, row])));
    });
    return () => {
      alive = false;
    };
  }, []);

  const [storyCards, setStoryCards] = useState<Record<string, { caption: string } | null>>({});

  useEffect(() => {
    const ids = [
      ...new Set(
        (messages ?? [])
          .map((message) => message.story_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ].filter((id) => !(id in storyCards));
    if (ids.length === 0) return;

    let alive = true;
    void (async () => {
      const { data } = await api.from("stories").select("id, caption").in("id", ids);
      if (!alive) return;
      const rows = (data as { id: string; caption: string }[] | null) ?? [];
      setStoryCards((previous) => {
        const next = { ...previous };
        for (const id of ids) next[id] = rows.find((row) => row.id === id) ?? null;
        return next;
      });
    })();

    return () => {
      alive = false;
    };
  }, [messages, storyCards]);

  // Une écriture rejouée revient du serveur : on remplace la bulle en
  // attente par la ligne réelle, sinon elle garderait « En attente » alors
  // que le message est arrivé chez l'autre personne.
  useEffect(() => {
    const onSent = (event: Event) => {
      const detail = (event as CustomEvent<{
        kind?: string;
        id?: string;
        conversationId?: string;
      }>).detail;
      if (detail?.kind !== "message" || !detail.id || !detail.conversationId) return;
      if (active?.conv.id !== detail.conversationId) return;
      void api
        .from("direct_messages")
        .select("*")
        .eq("id", detail.id)
        .maybeSingle()
        .then(({ data }) => {
          if (!data) return;
          const outgoing = pendingOutgoingRef.current.get(detail.conversationId!);
          outgoing?.delete(detail.id!);
          if (outgoing?.size === 0) pendingOutgoingRef.current.delete(detail.conversationId!);
          setMessages((current) =>
            current ? mergeMessage(current, data as DirectMessage) : current,
          );
        });
    };
    window.addEventListener(OFFLINE_MUTATION_SENT_EVENT, onSent);
    return () => window.removeEventListener(OFFLINE_MUTATION_SENT_EVENT, onSent);
  }, [active?.conv.id]);

  /** Applique un état d'envoi à la bulle et à la carte en attente. */
  function setDelivery(message: MessageRow, status: MessageDeliveryStatus) {
    const outgoing = pendingOutgoingRef.current.get(message.conversation_id);
    outgoing?.set(message.id, { ...message, deliveryStatus: status });
    if (loadStateRef.current?.cid === message.conversation_id) {
      setMessages((current) => setMessageDeliveryStatus(current, message.id, status));
    }
  }

  async function persistMessage(message: MessageRow) {
    // Sans réseau, on n'essaie même pas : la file garde le message et le
    // rejouera quand la connexion revient.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const queued = await enqueueOfflineMessage(message);
      setDelivery(message, queued ? "queued" : "failed");
      toast(
        queued
          ? "Message en attente du réseau. Il partira automatiquement."
          : "Message non enregistré : le stockage hors-ligne est indisponible.",
        queued ? "ok" : "err",
      );
      return;
    }

    let confirmed: DirectMessage | null = null;
    let refusal: string | null = null;
    try {
      const { data, error } = await api
        .from("direct_messages")
        .insert({
          id: message.id,
          conversation_id: message.conversation_id,
          author_id: message.author_id,
          author_name: message.author_name,
          text: message.text,
          is_code: message.is_code ?? false,
          gif_url: message.gif_url ?? "",
          gif_alt: message.gif_alt ?? "",
          sticker_id: message.sticker_id ?? null,
          media_url: message.media_url ?? "",
          media_type: message.media_type ?? "",
          media_waveform: message.media_waveform ?? "",
          media_duration_ms: message.media_duration_ms ?? 0,
          reply_to_id: message.reply_to_id ?? null,
        })
        .select("*")
        .single();

      confirmed = error ? null : data as DirectMessage | null;
      refusal = error?.message ?? null;
      if (!confirmed) {
        const { data: existing, error: lookupError } = await api
          .from("direct_messages")
          .select("*")
          .eq("id", message.id)
          .maybeSingle();
        if (lookupError) throw lookupError;
        confirmed = existing as DirectMessage | null;
      }
    } catch (error) {
      const outgoing = pendingOutgoingRef.current.get(message.conversation_id);
      if (!outgoing?.has(message.id)) return;
      if (isRetryableOfflineError(error)) {
        const queued = await enqueueOfflineMessage(message);
        setDelivery(message, queued ? "queued" : "failed");
        toast(
          queued
            ? "Message en attente du réseau. Il partira automatiquement."
            : "Envoi interrompu. Réessaie quand la connexion sera rétablie.",
          queued ? "ok" : "err",
        );
        return;
      }
      setDelivery(message, "failed");
      toast("Envoi interrompu. Réessaie quand la connexion sera rétablie.", "err");
      return;
    }

    if (!confirmed) {
      const outgoing = pendingOutgoingRef.current.get(message.conversation_id);
      if (!outgoing?.has(message.id)) return;
      outgoing.set(message.id, { ...message, deliveryStatus: "failed" });
      if (loadStateRef.current?.cid === message.conversation_id) {
        setMessages((current) => setMessageDeliveryStatus(current, message.id, "failed"));
      }
      toast(
        plainError(refusal && `Message non envoyé : ${refusal}`, "Message non envoyé. Tu peux réessayer depuis la conversation."),
        "err",
      );
      return;
    }

    const loadState = loadStateRef.current;
    const outgoing = pendingOutgoingRef.current.get(message.conversation_id);
    if (loadState?.cid === message.conversation_id && !loadState.ready) {
      outgoing?.set(message.id, confirmed);
    } else {
      outgoing?.delete(message.id);
      if (outgoing?.size === 0) pendingOutgoingRef.current.delete(message.conversation_id);
      if (loadState?.cid === message.conversation_id) {
        setMessages((current) => current ? mergeMessage(current, confirmed) : current);
      }
    }
    try {
      const { error } = await api.from("conversations").update({
        last_message: messagePreview(confirmed),
        last_message_at: confirmed.created_at,
      }).eq("id", confirmed.conversation_id);
      if (error) toast("Message envoyé, mais l’aperçu de la conversation n’a pas été actualisé.", "err");
    } catch {
      toast("Message envoyé, mais l’aperçu de la conversation n’a pas été actualisé.", "err");
    }
    void refresh();
  }

  async function retryMessage(messageId: string) {
    const conversationId = active?.conv.id;
    if (!conversationId) return;
    const message = pendingOutgoingRef.current.get(conversationId)?.get(messageId);
    if (!message || message.deliveryStatus !== "failed") return;
    const sendingMessage = { ...message, deliveryStatus: "sending" as const };
    pendingOutgoingRef.current.get(conversationId)?.set(messageId, sendingMessage);
    setMessages((current) => setMessageDeliveryStatus(current, messageId, "sending"));
    await persistMessage(sendingMessage);
  }

  /**
   * Corriger un message déjà envoyé.
   *
   * `edited_at` est la seule trace de la correction : le texte précédent
   * n'est conservé nulle part, et c'est assumé — un privé n'est pas un
   * journal d'audit. En revanche l'écran le dit, pour que personne ne
   * prenne la version corrigée pour le texte d'origine.
   */
  async function saveEdit() {
    if (!profile || !editing) return;
    const body = textRef.current.trim();
    if (!body) return;

    // Rien n'a changé : corriger n'est pas réécrire. On sort sans toast,
    // parce qu'un accusé « corrigé » sur un texte identique serait faux.
    if (body === editing.text && asCode === Boolean(editing.is_code)) {
      cancelEdit();
      return;
    }

    const target = editing;
    const before = messages;
    const corrected = {
      text: body,
      is_code: asCode,
      edited_at: new Date().toISOString(),
    };

    setMessages((prev) =>
      prev
        ? prev.map((m) => (m.id === target.id ? { ...m, ...corrected } : m))
        : prev,
    );
    setEditing(null);
    clearDraft();
    setAsCode(false);

    const { error } = await api
      .from("direct_messages")
      .update(corrected)
      .eq("id", target.id);

    if (error) {
      setMessages(before);
      toast("Correction refusée", "err");
      return;
    }

    // L'aperçu de la liste vient de `conversations.last_message`, pas de
    // la table des messages. Corriger le dernier message sans le mettre à
    // jour laisserait dans la colonne de gauche la version d'avant — un
    // texte qu'on ne retrouve nulle part en ouvrant le fil.
    if (before && before[before.length - 1]?.id === target.id && active) {
      const { error: previewError } = await api
        .from("conversations")
        .update({ last_message: body })
        .eq("id", active.conv.id);

      if (!previewError) {
        setConvs((prev) =>
          prev?.map((p) =>
            p.conv.id === active.conv.id
              ? { ...p, conv: { ...p.conv, last_message: body } }
              : p,
          ) ?? prev,
        );
      }
    }

    toast("Message corrigé");
  }

  function cancelEdit() {
    setEditing(null);
    clearDraft();
    setAsCode(false);
  }

  function startEdit(message: DirectMessage) {
    setEditing(message);
    textRef.current = message.text;
    setText(message.text);
    setAsCode(Boolean(message.is_code));
    setReplyTo(null);
  }

  /** Transfère le message et ses médias compatibles vers un autre fil. */
  async function forwardTo(peer: Peer) {
    if (!profile || !forwardingMessage) return;
    if (peer.conv.id === forwardingMessage.conversation_id) {
      return toast("Choisis une autre conversation pour transférer ce message.", "err");
    }
    if (
      peer.other?.dm_media === false &&
      (forwardingMessage.media_url || forwardingMessage.media_type === "video" || forwardingMessage.media_type === "image")
    ) {
      return toast("Ce contact n'accepte pas les photos et vidéos.", "err");
    }

    const message = createForwardedMessage(
      forwardingMessage,
      peer.conv.id,
      { id: profile.id, name: profile.prenom },
      crypto.randomUUID(),
      new Date().toISOString(),
    );
    const outgoing = pendingOutgoingRef.current.get(message.conversation_id) ?? new Map();
    outgoing.set(message.id, message);
    pendingOutgoingRef.current.set(message.conversation_id, outgoing);

    setForwardingMessage(null);
    // Le même chemin traite le réseau, la file hors-ligne et la confirmation
    // serveur : un transfert n'a pas de voie d'envoi privilégiée.
    await persistMessage(message);
  }

  async function send(attachment?: MessageAttachment) {
    if (editing) {
      await saveEdit();
      return;
    }
    if (!profile || !active) return;
    const body = textRef.current.trim();
    // Un sticker ou un GIF tient lieu de texte : le message est complet
    // sans un mot. `canSendMessage` est la même règle que le canal de
    // groupe, et elle refuse un GIF dont l'URL n'est pas sûre.
    if (!canSendMessage(body, attachment) || sending) return;
    const media = attachmentColumns(attachment);

    const message: MessageRow = {
      id: crypto.randomUUID(),
      conversation_id: active.conv.id,
      author_id: profile.id,
      author_name: profile.prenom,
      text: body,
      is_code: asCode,
      gif_url: media.gif_url,
      gif_alt: media.gif_alt,
      sticker_id: media.sticker_id,
      media_url: media.media_url,
      media_type: media.media_type,
      media_waveform: media.media_waveform,
      media_duration_ms: media.media_duration_ms,
      reply_to_id: replyTo?.id ?? null,
      created_at: new Date().toISOString(),
      deliveryStatus: "sending",
    };
    const outgoing = pendingOutgoingRef.current.get(message.conversation_id) ?? new Map();
    outgoing.set(message.id, message);
    pendingOutgoingRef.current.set(message.conversation_id, outgoing);
    setMessages((current) => sortMessages([...(current ?? []), message]));
    play("envoi");
    haptic("light");
    stopTyping();
    clearDraft();
    setReplyTo(null);
    // Le drapeau de code ne survit pas à l'envoi : le garder ferait partir
    // la phrase suivante en bloc monospace sans que personne l'ait demandé.
    setAsCode(false);
    await persistMessage(message);
  }

  /**
   * Envoyer une photo ou une vidéo.
   *
   * Le refus du destinataire se lit **avant** le téléversement : mettre
   * le fichier en ligne pour qu'il ne parte pas serait un gaspillage et
   * une fausse promesse. La préférence est un droit de réception, pas
   * une censure (le texte continue de passer).
   */
  /**
   * Un média dans un message privé part **tel quel** : la conversation
   * n'est pas un atelier. On refuse tôt si le destinataire n'accepte pas
   * les médias, puis on téléverse et on envoie.
   */
  function attachMedia(file: File) {
    if (!profile || !active) return;
    const kind = file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("audio/")
          ? "audio"
          : null;
    if (!kind) return toast("Choisis une photo, une vidéo ou une note vocale.", "err");
    void sendMedia(file);
  }

  function attachVoice(note: RecordedNote) {
    if (!profile || !active) return;
    void sendMedia(note.file, note);
  }

  async function sendMedia(file: File, note?: RecordedNote) {
    if (!profile || !active) return;
    if (active.other?.dm_media === false) {
      return toast("Ce contact n'accepte pas les photos, vidéos et notes vocales.", "err");
    }
    setUploadingMedia(true);
    try {
      /* Une vidéo qui ne se décode pas ici (HEVC `.mov`) est réencodée avant
         l'envoi : le destinataire n'a pas le même téléphone, et une zone noire
         n'est pas un message. */
      let prepared = file;
      if (file.type.startsWith("video/")) {
        const { prepareVideoForUpload } = await import("@/lib/video-compat");
        const result = await prepareVideoForUpload(file);
        prepared = result.file;
        if (result.note) toast(result.note, result.changed ? "ok" : "err");
      }
      const result = await uploadMedia(prepared);
      if (!result.ok) return toast(result.error, "err");
      const fields = noteFields(note);
      await send({
        kind: "media",
        url: result.media.url,
        mediaType: result.media.kind,
        waveform: fields.waveform,
        durationMs: fields.durationMs,
      });
    } finally {
      setUploadingMedia(false);
    }
  }

  const peer = active?.other;
  const activeQuiet = quiet.find((one) => one.id === active?.conv.id);

  // Filtre d'affichage de la liste : on cherche dans le prénom, le pseudo
  // et le dernier message. `null` (chargement) reste `null`.
  const searchedConvs = filterConversations(convs, search);
  const visibleConvs = useMemo(() => {
    if (!searchedConvs) return searchedConvs;
    const filtered = searchedConvs.filter((item) => {
      const archived = isArchived(quiet.find((one) => one.id === item.conv.id)?.archived_at, item.conv.last_message_at);
      if (inboxFilter === "archived") return archived;
      // Chercher fouille aussi les archives.
      if (archived && !search.trim()) return false;
      if (inboxFilter === "favorites") return favorites.has(item.conv.id);
      if (inboxFilter === "unread") return (unreadConvs[item.conv.id] ?? 0) > 0;
      return true;
    });
    // Les favoris montent en tête ; l'ordre initial (dernier message)
    // reste intact à l'intérieur de chaque groupe.
    return [...filtered].sort(
      (a, b) => Number(favorites.has(b.conv.id)) - Number(favorites.has(a.conv.id)),
    );
  }, [searchedConvs, inboxFilter, favorites, unreadConvs, quiet, search]);

  // L'épingle la plus récente du fil : une bannière au-dessus des messages,
  // le geste WhatsApp qu'on attend quand on a épinglé quelque chose.
  const pinnedMessage = useMemo(() => {
    if (pins.size === 0) return null;
    for (let i = (messages?.length ?? 0) - 1; i >= 0; i -= 1) {
      if (pins.has(messages![i].id)) return messages![i];
    }
    return null;
  }, [messages, pins]);

  function scrollToBottom() {
    const wall = wallRef.current;
    if (!wall) return;
    wall.scrollTo({ top: wall.scrollHeight, behavior: "smooth" });
    setWallAtBottom(true);
  }

  return (
    <AppShell
      title="Messages"
      path="~/messages"
      wide
      immersive
      action={
        <IconButton label="Nouvelle conversation" name="edit" dataTour="messages-new" onClick={() => setOpenNew(true)} />
      }
    >
      {/* La coque DA nomme la section dans la barre, mais un titre de
          section n'est pas un titre de page. Le fil a son h1 dans la
          tête ; la messagerie n'en avait aucun, et un lecteur d'écran
          arrivait dans une liste sans savoir sur quel écran il était. */}
      <h1 className="sr-only">Messages</h1>
      <div className="msgs" data-tour="messages-list">
        <div className="list">
          <header className="hdr">
            <h1 className="disp">Messages</h1>
            <button
              type="button"
              className="ib dn-ib-raised"
              aria-label="Nouvelle conversation"
              data-tour="messages-new"
              onClick={() => setOpenNew(true)}
            >
              <FxIcon name="edit" size={20} />
            </button>
          </header>
          <label className="search">
            <FxIcon name="search" size={20} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher"
              aria-label="Rechercher une conversation"
            />
          </label>
          {/* Les onglets de la messagerie : la pastille de la maquette
              (`.tabs`) ; l'aplat orange voyage vers l'onglet ouvert. */}
          <div className="tabs" role="tablist" aria-label="Filtrer les discussions">
            <SlideMark on={inboxFilter} />
            {(
              [
                ["all", "Discussions"],
                ["unread", "Non lus"],
                ["favorites", "Favoris"],
                ...(quiet.some((one) => one.archived_at) ? ([["archived", "Archives"]] as const) : []),
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={inboxFilter === key}
                onClick={() => setInboxFilter(key)}
              >
                {label}
                {key === "unread" && waiting > 0 ? ` · ${waiting}` : ""}
              </button>
            ))}
          </div>

          <RequestsRow messages={messageRequests} friends={friendRequests} onOpen={() => setRequestsOpen(true)} />

          {visibleConvs === null && <ConversationSkeleton />}
          {visibleConvs?.length === 0 && (
            <InboxEmpty
              reason={search.trim() ? "search" : inboxFilter}
              onNew={() => setOpenNew(true)}
              onAll={() => {
                setSearch("");
                setInboxFilter("all");
              }}
            />
          )}
          {visibleConvs && visibleConvs.length > 0 ? (
            <div className="dm-list casc" key={inboxFilter}>
              <SlideMark on={active?.conv.id} tone="var(--raised)" />
              {visibleConvs.map((item) => {
                const { conv, other } = item;
                const unread = unreadConvs[conv.id] ?? 0;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => void openConversation(item)}
                    className={`row${unread > 0 ? " unread" : ""}`}
                    aria-current={active?.conv.id === conv.id ? "page" : undefined}
                  >
                    <Avatar name={other?.prenom} handle={other?.pseudo} color={other?.avatar_color} src={other?.avatar_url} px={52} />
                    <span className="mid">
                      <span className="l1">
                        <b>{other?.prenom ?? "Utilisateur"}</b>
                        {isMuted(quiet.find((one) => one.id === conv.id)?.muted_until) ? <FxIcon name="belloff" size={15} /> : null}
                        {favorites.has(conv.id) && <FxIcon name="star" size={14} className="dm-star" />}
                        {conv.last_message_at && (
                          <span className="meta time">{listTime(conv.last_message_at)}</span>
                        )}
                      </span>
                      <span className="l2">
                        <span className="tx"><span>{conv.last_message || "Pas encore de message"}</span></span>
                        {unread > 0 && <span className="cnt" key={unread}>{unread > 99 ? "99+" : unread}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className={`pane${active && peer ? " open" : ""}`}>
          {active && peer ? (
            <>
              <div className="th">
                <button
                  type="button"
                  className="ib back"
                  aria-label="Retour aux conversations"
                  onClick={() => setActive(null)}
                >
                  <FxIcon name="back" size={24} />
                </button>
                <Link href={`/u/${peer.pseudo}`} className="th-peer" key={peer.id}>
                  <Avatar name={peer.prenom} handle={peer.pseudo} color={peer.avatar_color} src={peer.avatar_url} px={42} />
                  <span className="who">
                    <b>{peer.prenom}</b>
                    <small className={typingNames.length > 0 ? "typ" : undefined}>
                      {typingNames.length > 0 ? "écrit…" : `@${peer.pseudo}`}
                    </small>
                  </span>
                </Link>
                <CallButtons
                  scope="direct"
                  contextId={peer.id}
                  title={peer.prenom}
                  participants={participantsFromUsers([peer])}
                />
                <button
                  type="button"
                  className="ib"
                  aria-label={
                    favorites.has(active.conv.id)
                      ? "Retirer cette conversation des favoris"
                      : "Ajouter cette conversation aux favoris"
                  }
                  aria-pressed={favorites.has(active.conv.id)}
                  onClick={() => toggleFavorite(active.conv.id)}
                >
                  <FxIcon name="star" size={22} />
                </button>
                {profile ? <ConversationTools me={profile.id} id={active.conv.id} mutedUntil={activeQuiet?.muted_until ?? null}
                  archived={isArchived(activeQuiet?.archived_at, active.conv.last_message_at)}
                  onChanged={(left) => { loadQuiet(); if (left) setActive(null); }} /> : null}
              </div>

              {pinnedMessage ? (
                <div className="dm-pin">
                  <FxIcon name="pin" size={18} />
                  <button
                    type="button"
                    className="dm-pin__go"
                    onClick={() =>
                      document
                        .getElementById(`dm-msg-${pinnedMessage.id}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "center" })
                    }
                  >
                    <b>Épinglé</b> {previewOf(pinnedMessage.text) || "Pièce jointe"}
                  </button>
                  <button type="button" className="ib" aria-label="Désépingler" onClick={() => void togglePin(pinnedMessage.id)}>
                    <FxIcon name="x" size={18} />
                  </button>
                </div>
              ) : null}

              <div
                className="feed dm-wall"
                key={active.conv.id}
                ref={wallRef}
                onScroll={(e) => {
                  const wall = e.currentTarget;
                  setWallAtBottom(wall.scrollHeight - wall.scrollTop - wall.clientHeight < 90);
                }}
              >
                {messages === null ? <ThreadSkeleton /> : (
                  <div className="dm-intro">
                    <Avatar name={peer.prenom} handle={peer.pseudo} color={peer.avatar_color} src={peer.avatar_url} px={84} />
                    <b>{peer.prenom}</b>
                    <Link href={`/u/${peer.pseudo}`}>@{peer.pseudo}</Link>
                    {messages.length === 0 && stickerCatalog.has(HELLO_STICKER) ? (
                      <button
                        type="button"
                        className="btn pri"
                        disabled={sending}
                        onClick={() => void send({ kind: "sticker", stickerId: HELLO_STICKER })}
                      >
                        <FxIcon name="smile" size={18} />
                        Dire bonjour
                      </button>
                    ) : null}
                  </div>
                )}
                {messages?.map((m, i) => {
                  const mine = m.author_id === profile?.id;
                  const previous = messages[i - 1];
                  const newDay =
                    !previous || dayStamp(previous.created_at) !== dayStamp(m.created_at);
                  const next = messages[i + 1];
                  return (
                    <Fragment key={m.id}>
                      {newDay && <div className="day">{dayHeading(m.created_at)}</div>}
                      <DmMessage
                        message={m}
                        mine={mine}
                        parent={m.reply_to_id ? messages?.find((x) => x.id === m.reply_to_id) ?? null : null}
                        sticker={stickerById(stickerCatalog, m.sticker_id)}
                        story={m.story_id ? storyCards[m.story_id] ?? null : undefined}
                        receipt={mine ? receiptFor(m.created_at, readMarks, profile?.id ?? "").state : null}
                        latest={i === messages.length - 1}
                        pinned={pins.has(m.id)}
                        reactions={reactions[m.id] ?? []}
                        first={newDay || !follows(previous, m)}
                        last={!next || !follows(m, next)}
                        onOpen={() => setActingOn(m)}
                        onReply={() => {
                          if (editing) cancelEdit();
                          setReplyTo(m);
                          document.getElementById("dm-composer")?.focus();
                        }}
                        onReact={(emoji) => void toggleReaction(m.id, emoji)}
                        onRetry={() => void retryMessage(m.id)}
                      />
                    </Fragment>
                  );
                })}
                <TypingLine names={typingNames} />
                <div ref={endRef} />
              </div>

              <div className="compo">
                {wallAtBottom ? null : (
                  <button type="button" className="dm-down" aria-label="Aller aux derniers messages" onClick={scrollToBottom}>
                    <FxIcon name="down" size={20} />
                  </button>
                )}
                {editing || replyTo ? (
                  <div className="dm-ctx">
                    <FxIcon name={editing ? "edit" : "msg"} size={18} />
                    <span>
                      <b>{editing ? "Tu modifies" : `Réponse à ${replyTo?.author_name}`}</b>
                      {previewOf((editing ?? replyTo)?.text ?? "") || "Pièce jointe"}
                    </span>
                    <button
                      type="button"
                      className="ib"
                      aria-label={editing ? "Annuler la modification" : "Annuler la réponse"}
                      onClick={() => (editing ? cancelEdit() : setReplyTo(null))}
                    >
                      <FxIcon name="x" size={18} />
                    </button>
                  </div>
                ) : null}
                <ChatComposer
                  id="dm-composer"
                  value={text}
                  resetKey={composerReset}
                  onValueChange={(next) => {
                    textRef.current = next;
                  }}
                  onSend={() => void send()}
                  attachments={
                    <MessageAttachmentButtons
                      disabled={!active || sending || uploadingMedia}
                      onGif={(gif) => void send({ kind: "gif", gif })}
                      onSticker={(sticker) => {
                        // Le catalogue est chargé à l'ouverture : un sticker créé
                        // dans le sélecteur n'y figure pas encore. On l'ajoute
                        // avant l'envoi, sinon la bulle restait vide.
                        setStickerCatalog((prev) => new Map(prev).set(sticker.id, sticker));
                        void send({ kind: "sticker", stickerId: sticker.id });
                      }}
                      onMedia={attachMedia}
                    />
                  }
                  onVoice={editing || uploadingMedia ? undefined : attachVoice}
                  onTyping={notifyTyping}
                  sending={sending}
                  code={asCode}
                  onToggleCode={() => setAsCode((v) => !v)}
                  placeholder={editing ? "Corriger…" : asCode ? "Code…" : "Message…"}
                />
              </div>
            </>
          ) : (
            <div className="dn-welcome dm-wall">
              <WelcomeArt />
              <h2 className="disp">Choisis une conversation</h2>
              <p className="meta">
                Ouvre une conversation à gauche, ou commences-en une nouvelle.
              </p>
              <div className="dn-welcome-cta">
                <button type="button" className="btn pri" onClick={() => setOpenNew(true)}>
                  <FxIcon name="edit" size={17} />
                  Nouvelle conversation
                </button>
                {mostRecent && (
                  <button
                    type="button"
                    className="btn soft"
                    onClick={() => void openConversation(mostRecent)}
                  >
                    Reprendre avec {mostRecent.other?.prenom ?? "un contact"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {actingOn && profile ? (
        <DmActions
          message={actingOn}
          me={profile.id}
          pinned={pins.has(actingOn.id)}
          mineReaction={new Set((reactions[actingOn.id] ?? []).filter((r) => r.mine).map((r) => r.emoji))}
          onClose={() => setActingOn(null)}
          onReact={(emoji) => void toggleReaction(actingOn.id, emoji)}
          onReply={() => {
            if (editing) cancelEdit();
            setReplyTo(actingOn);
          }}
          onCopy={() => void copyText(actingOn.text)}
          onForward={() => setForwardingMessage(actingOn)}
          onPin={() => void togglePin(actingOn.id)}
          onEdit={() => startEdit(actingOn)}
          onDelete={() => void removeMessage(actingOn.id)}
        />
      ) : null}

      <RequestsSheet open={requestsOpen} onClose={() => setRequestsOpen(false)} messages={messageRequests} friends={friendRequests}
        onAnswer={answerRequest} onFriend={respondFriendRequest} />
      <FirstMessage key={askTo?.id ?? "personne"} person={askTo} onClose={() => setAskTo(null)} />

      <Sheet open={openNew} onClose={() => setOpenNew(false)} title="Nouvelle conversation">
        <input value={userSearch} aria-label="Rechercher un pseudo" onChange={(e) => setUserSearch(e.target.value)}
          placeholder="Rechercher un pseudo…"
          className="mb-3 h-(--h-input) w-full rounded-(--radius-input) border border-line-3 bg-surface
            px-3.5 text-15 shadow-sh-1 placeholder:text-chalk-4" />

        {users.length === 0 && (
          <p className="py-6 text-center text-sm text-chalk-3">Aucun membre trouvé</p>
        )}

        {users.map((u) => (
          <button key={u.id} type="button" onClick={() => openWith(u)}
            className="depth-card mb-1.5 flex w-full items-center gap-3 rounded-(--radius-card) border
              border-line-2/60 glass-flat p-2.5 text-left transition-[transform,box-shadow]
              hover:bg-surface-2">
            <Avatar name={u.prenom} handle={u.pseudo} color={u.avatar_color} src={u.avatar_url} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-13 font-bold">{u.prenom}</span>
                {u.verified && <VerifiedBadge tier={badgeFor(u, xpOf(u))} size="sm" />}
              </div>
              <span className="text-12 text-chalk-3">@{u.pseudo}</span>
            </div>
            <span className="label-micro text-chalk-4">
              {u.account_type === "professional" ? "Pro" : "Étu"}
            </span>
          </button>
        ))}
      </Sheet>

      <Sheet
        open={forwardingMessage !== null}
        onClose={() => setForwardingMessage(null)}
        title="Transférer le message"
      >
        <p className="mb-3 line-clamp-3 border-l-2 border-signal bg-surface-2 px-3 py-2 text-13 text-chalk-2">
          {forwardingMessage?.text || "Pièce jointe"}
        </p>
        <p className="mb-2 label-micro text-chalk-4">Choisir une conversation</p>
        {(convs ?? [])
          .filter((peer) => peer.conv.id !== forwardingMessage?.conversation_id)
          .map((peer) => (
            <button
              key={peer.conv.id}
              type="button"
              onClick={() => void forwardTo(peer)}
              className="mo-press mb-1.5 flex w-full items-center gap-3 border border-line-2 bg-surface px-3 py-2.5 text-left transition-colors hover:border-signal"
            >
              <Avatar
                name={peer.other?.prenom ?? "Utilisateur"} handle={peer.other?.pseudo}
                color={peer.other?.avatar_color}
                src={peer.other?.avatar_url}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-13 font-bold text-chalk">
                  {peer.other?.prenom ?? "Utilisateur"}
                </span>
                <span className="block truncate text-12 text-chalk-4">
                  @{peer.other?.pseudo ?? "inconnu"}
                </span>
              </span>
              <Icon name="share" size={14} className="text-chalk-4" />
            </button>
          ))}
        {(convs ?? []).filter((peer) => peer.conv.id !== forwardingMessage?.conversation_id).length === 0 && (
          <p className="py-5 text-center text-13 text-chalk-3">
            Aucune autre conversation disponible.
          </p>
        )}
      </Sheet>
    </AppShell>
  );
}
