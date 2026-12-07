"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell, IconButton } from "@/components/AppShell";
import { CallButtons, participantsFromUsers } from "@/components/calls/CallButtons";
import { Avatar, EmptyState, Loading } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { Icon } from "@/components/Icon";
import { Receipt } from "@/components/Receipt";
import { TypingLine } from "@/components/TypingDots";
import { MessageExtras, ReplyQuote } from "@/components/MessageExtras";
import { MessageAttachmentButtons, MessageAttachmentView } from "@/components/MessageAttachments";
import { ReportButton } from "@/components/ReportButton";
import { DMContext } from "@/components/DMContext";
import { ChatComposer, ComposerBar } from "@/components/ChatComposer";
import { useToast } from "@/components/Toast";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { badgeFor, xpOf } from "@/lib/verification";
import { loadAuthorXp } from "@/lib/author-xp";
import { api } from "@/lib/api/client";
import { uploadMedia } from "@/lib/media";
import { useSession } from "@/hooks/useSession";
import { useTyping } from "@/hooks/useTyping";
import { clockTime } from "@/lib/utils";
import { splitContent } from "@/lib/text";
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
import { cascade } from "@/components/Motion";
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
import { convKey, filterConversations, filterMessagesByText, type Peer } from "@/lib/conversations";
import { focusOnMount } from "@/lib/focus-on-mount";
import { OPEN_NEW_MESSAGE_EVENT } from "@/lib/ui-events";
import { cachedQuery, invalidateCache, peekCachedQuery } from "@/lib/queryCache";
import {
  enqueueOfflineMessage,
  isRetryableOfflineError,
  OFFLINE_MUTATION_SENT_EVENT,
} from "@/lib/offline-queue";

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
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread" | "favorites">("all");
  /** Conversations suivies : rangées en tête de liste, filtre « Favoris ». */
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  /** Recherche de contacts dans la feuille « nouvelle conversation ». */
  const [userSearch, setUserSearch] = useState("");
  /** Recherche **dans** la conversation ouverte : filtre d'affichage. */
  const [find, setFind] = useState("");
  /** La recherche est repliée par défaut : un champ permanent au-dessus
   *  de chaque conversation est du bruit pour un geste rare. */
  const [findOpen, setFindOpen] = useState(false);
  /** Messages affichés : toute la conversation, ou ceux qui correspondent. */
  const visible = filterMessagesByText(messages, find);
  const [users, setUsers] = useState<UserLite[]>([]);
  const [friendRequests, setFriendRequests] = useState<IncomingFriendRequest[]>([]);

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
    void fetchIncomingFriendRequests(profile.id).then((rows) => {
      if (alive) setFriendRequests(rows);
    });
    return () => {
      alive = false;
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

  // Message dont la suppression attend confirmation. Une suppression est
  // irréversible : on ne la déclenche pas sur un clic, surtout que la
  // poubelle vit à côté de l'épingle et de la réponse.
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<DirectMessage | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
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
    if (!active) return;

    const cid = active.conv.id;
    let alive = true;
    // Le chargement repart de zéro : tant qu'il n'est pas fini, les
    // messages reçus vont dans le buffer au lieu de se perdre dans une
    // liste encore vide ou déjà parti consulter la précédente
    // conversation.
    loadStateRef.current = { cid, ready: false };
    pendingRef.current = [];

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
      setReplyTo(null);
      // Un brouillon de correction appartient au fil qu'on vient de
      // quitter : le garder l'appliquerait au message d'un autre fil.
      // Le champ est vidé pour la même raison — un texte commencé ici ne
      // doit pas partir dans la conversation suivante sans qu'on l'ait
      // demandé.
      setEditing(null);
      setAsCode(false);
      clearDraft();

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
  }, [active, profileId, refresh]);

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
    if (wall && messages?.length) {
      wall.scrollTo({ top: wall.scrollHeight, behavior: "smooth" });
    }
  }, [messages]);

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

  async function startConversation(other: UserLite) {
    if (!profile) return;

    /*
     * Écrire demande un accord mutuel. Le bouton « Écrire » n'est plus
     * le premier contact : il faut d'abord une demande d'ami acceptée.
     * Le contrôle est ici, au seul endroit qui crée une conversation,
     * donc aussi pour l'arrivée par `?to=pseudo`.
     */
    const friendship = await fetchFriendship(profile.id, other.id);
    if (friendship.state !== "friends") {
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

  /** Copier un bloc de code — le geste qui suit immédiatement l'envoi. */
  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast("Code copié");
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
    setPendingDelete(null);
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
        refusal
          ? `Message non envoyé : ${refusal}`
          : "Message non envoyé. Tu peux réessayer depuis la conversation.",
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
        last_message: confirmed.text,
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

  // Filtre d'affichage de la liste : on cherche dans le prénom, le pseudo
  // et le dernier message. `null` (chargement) reste `null`.
  const searchedConvs = filterConversations(convs, search);
  const visibleConvs = useMemo(() => {
    if (!searchedConvs) return searchedConvs;
    const filtered = searchedConvs.filter((item) => {
      if (inboxFilter === "favorites") return favorites.has(item.conv.id);
      if (inboxFilter === "unread") return (unreadConvs[item.conv.id] ?? 0) > 0;
      return true;
    });
    // Les favoris montent en tête ; l'ordre initial (dernier message)
    // reste intact à l'intérieur de chaque groupe.
    return [...filtered].sort(
      (a, b) => Number(favorites.has(b.conv.id)) - Number(favorites.has(a.conv.id)),
    );
  }, [searchedConvs, inboxFilter, favorites, unreadConvs]);
  const needle = search.trim();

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
      <div className="wa-msg shell:grid shell:h-[calc(100dvh-var(--h-topbar)-var(--h-banner,0px))]
        shell:grid-cols-[330px_minmax(0,1fr)]" data-tour="messages-list">
        {/* Volet conversation — plein écran sur mobile, deuxième
            colonne sur grand écran, où la liste reste visible : c'est
            la grammaire d'un tchat, pas d'un aller-retour. */}
        <section className="min-w-0 min-h-0 shell:order-2">
          {active && peer ? (
            <div className="wa-thread fixed inset-0 z-(--z-sheet) flex flex-col
              overlay-frost shell:static shell:bg-page shell:z-auto shell:h-full">
              <header className="wa-thread__head flex shrink-0 items-center gap-2.5 px-3
                text-chalk safe-top sm:px-5">
                <button type="button" aria-label="Fermer la conversation"
                  onClick={() => { setActive(null); setMessages(null); }}
                  className="mo-press flex size-9.5 items-center justify-center
                    rounded-full border-0 text-chalk-4 transition-colors
                    hover:bg-surface-2 hover:text-chalk shell:hidden">
                  <Icon name="chevron-left" size={18} />
                </button>
                <Avatar
                  name={peer.prenom}
                  color={peer.avatar_color}
                  src={peer.avatar_url}
                  size="md"
                  className="wa-thread__avatar"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate font-display text-14 font-bold tracking-[-0.01em]">
                    <span className="truncate">{peer.prenom}</span>
                    {peer.verified && <VerifiedBadge tier={badgeFor(peer, xpOf(peer))} size="sm" className="shrink-0 translate-y-[1px]" />}
                  </div>
                  <div className="wa-thread__sub truncate">
                    <Icon name="lock" size={9} strokeWidth={2.2} />
                    <span className="font-mono">@{peer.pseudo}</span>
                    <span aria-hidden>·</span>
                    <span>fil privé</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={favorites.has(active.conv.id) ? "Retirer cette conversation des favoris" : "Ajouter cette conversation aux favoris"}
                  title={favorites.has(active.conv.id) ? "Retirer des favoris" : "Ajouter aux favoris"}
                  aria-pressed={favorites.has(active.conv.id)}
                  onClick={() => toggleFavorite(active.conv.id)}
                  className={`mo-press flex size-9.5 shrink-0 items-center justify-center
                    rounded-full border-0 transition-colors hover:bg-surface-2
                    ${favorites.has(active.conv.id) ? "text-signal" : "text-chalk-4 hover:text-chalk"}`}
                >
                  <Icon name="star" size={16} fill={favorites.has(active.conv.id) ? "currentColor" : "none"} />
                </button>
                <CallButtons
                  scope="direct"
                  contextId={peer.id}
                  title={peer.prenom}
                  participants={participantsFromUsers([peer])}
                />
                <button type="button" aria-label="Chercher dans les échanges"
                  title="Chercher dans les échanges"
                  aria-pressed={findOpen}
                  onClick={() => setFindOpen((v) => {
                    if (v) setFind("");
                    return !v;
                  })}
                  className={`mo-press flex size-9.5 shrink-0 items-center justify-center
                    rounded-full border-0 transition-colors
                    ${findOpen
                      ? "bg-signal text-void"
                      : "text-chalk-4 hover:bg-surface-2 hover:text-chalk"}`}>
                  <Icon name="search" size={15} />
                </button>
                <Link href={`/u/${encodeURIComponent(peer.pseudo)}?tab=posts`} aria-label="Voir les publications" title="Voir les publications"
                  className="mo-press hidden size-9.5 shrink-0 items-center justify-center rounded-full
                    border-0 text-chalk-4 transition-colors hover:bg-surface-2 hover:text-chalk md:flex">
                  <Icon name="file-text" size={15} />
                </Link>
                <Link href={`/u/${encodeURIComponent(peer.pseudo)}`} aria-label="Voir le profil"
                  title="Voir le profil"
                  className="thread-profile-link mo-press flex size-9.5 shrink-0 items-center
                    justify-center rounded-full border-0 text-chalk-4 transition-colors
                    hover:bg-surface-2 hover:text-chalk">
                  <Icon name="info" size={15} />
                </Link>
              </header>

              {pinnedMessage && (
                <div className="wa-pinbar">
                  <button
                    type="button"
                    className="wa-pinbar__open"
                    onClick={() =>
                      document
                        .getElementById(`dm-msg-${pinnedMessage.id}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "center" })
                    }
                  >
                    <span className="wa-pinbar__icon"><Icon name="pin" size={13} /></span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="wa-pinbar__label">Message épinglé</span>
                      <span className="wa-pinbar__text">{previewOf(pinnedMessage.text)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Désépingler ce message"
                    title="Désépingler"
                    onClick={() => void togglePin(pinnedMessage.id)}
                    className="wa-pinbar__close"
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              )}

              {/* Recherche dans la conversation. Repliée par défaut : un
                  filtre d'affichage, rien de plus — on lit ce qu'on
                  cherche sans quitter le fil. */}
              {findOpen && (
                <div className="wa-findbar mo-fade flex shrink-0 items-center gap-2 px-4 py-2">
                  <Icon name="search" size={14} className="shrink-0 text-chalk-4" />
                  <input
                    ref={focusOnMount}
                    aria-label="Rechercher dans la conversation"
                    value={find}
                    onChange={(e) => setFind(e.target.value)}
                    placeholder={`Chercher dans les échanges avec ${peer.prenom}…`}
                    className="h-7.5 w-full border-none bg-transparent text-sm text-chalk
                      placeholder:text-chalk-4"
                  />
                  <button
                    type="button" aria-label="Fermer la recherche"
                    onClick={() => { setFind(""); setFindOpen(false); }}
                    className="mo-press flex size-5 items-center justify-center
                      border border-line-2 text-chalk-4 transition-colors hover:border-line-3 hover:text-chalk"
                  >
                    <Icon name="close" size={11} strokeWidth={2.4} />
                  </button>
                </div>
              )}

              <div
                ref={wallRef}
                onScroll={(event) => {
                  const el = event.currentTarget;
                  setWallAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 90);
                }}
                className="chat-wall wa-chat-wall min-h-0 flex-1 overflow-y-auto px-2.5 pt-3 pb-3 sm:px-6"
              >
                <div className="wa-chat-intro">
                  <Icon name="lock" size={11} strokeWidth={2} />
                  <span>Ce fil est privé. Seuls toi et {peer.prenom} pouvez le lire.</span>
                </div>
                {/* La bande de contexte précède les messages : c'est la
                    première chose qu'on voit en ouvrant une conversation — ce
                    que l'autre fait en ce moment, pour écrire en sachant qui
                    lit. */}
                <DMContext key={peer.id} peer={peer} />
                {messages === null && <Loading />}
                {messages?.length === 0 && (
                  <EmptyState title="Aucun message" />
                )}
                {messages !== null && messages.length > 0 && visible?.length === 0 && (
                  <EmptyState title="Aucun résultat" icon={<Icon name="search" size={20} strokeWidth={1.5} />}
                    hint={`Rien pour « ${find.trim()} ».`} />
                )}
                {visible?.map((m, i) => {
                  const mine = m.author_id === profile?.id;
                  // Seuls les messages qu'on a écrits portent un accusé :
                  // on ne peut pas savoir si quelqu'un d'autre a lu, et
                  // l'afficher quand même serait afficher une information
                  // qu'on n'a pas.
                  const receipt = mine
                    ? receiptFor(m.created_at, readMarks, profile?.id ?? "")
                    : null;
                  const isLatest = i === (visible?.length ?? 0) - 1;
                  // Le message cité est cherché dans la fenêtre chargée. S'il
                  // est plus ancien, on n'affiche pas de citation plutôt que
                  // d'inventer un contenu — la réponse reste lisible seule.
                  const parent = m.reply_to_id
                    ? (messages ?? []).find((x) => x.id === m.reply_to_id)
                    : null;
                  const previous = i > 0 ? visible?.[i - 1] : null;
                  const newDay = !previous || dayStamp(previous.created_at) !== dayStamp(m.created_at);
                  // Messages consécutifs d'une même personne : on resserre
                  // l'espace au lieu de répéter le geste d'une bulle isolée.
                  const grouped =
                    !newDay &&
                    Boolean(previous) &&
                    previous!.author_id === m.author_id &&
                    new Date(m.created_at).getTime() - new Date(previous!.created_at).getTime() <
                      5 * 60_000;

                  return (
                    <Fragment key={m.id}>
                      {newDay && (
                        <div className="wa-day">
                          <span>{dayHeading(m.created_at)}</span>
                        </div>
                      )}
                    <div
                      id={`dm-msg-${m.id}`}
                      className={`${mine ? "mo-msg-in" : "mo-msg-in-alt"} wa-row group/message flex flex-col
                        ${grouped ? "wa-row--grouped" : ""}
                        ${mine ? "items-end" : "items-start"}`}
                    >
                      {parent && (
                        <ReplyQuote
                          author={parent.author_name}
                          text={parent.text}
                          align={mine ? "right" : "left"}
                          onClick={() =>
                            document
                              .getElementById(`dm-msg-${parent.id}`)
                              ?.scrollIntoView({ behavior: "smooth", block: "center" })
                          }
                        />
                      )}
                      <div className={`dm-message-bubble wa-bubble max-w-[84%] px-3 py-2
                        text-13 leading-[1.5] break-words whitespace-pre-wrap
                        ${mine ? "wa-bubble--out" : "wa-bubble--in"}
                        ${m.is_code ? "wa-bubble--code font-mono text-12 leading-[1.6]" : ""}`}
                      >
                        {/* Carte de la story d'origine — le contexte du message. */}
                        {m.story_id && (
                          <div
                            className="mb-1.5 flex items-center gap-2 rounded-(--radius-chip)
                              border border-line-2 bg-surface-2/60 px-2.5 py-1.5"
                          >
                            <Icon name="image" size={11} strokeWidth={2.2} className="shrink-0 text-signal-d" />
                            <span className="label-micro shrink-0 text-chalk-3">Story</span>
                            <span className="min-w-0 truncate text-12 text-chalk-2">
                              {storyCards[m.story_id] === null
                                ? "Story expirée"
                                : storyCards[m.story_id]?.caption?.trim() || "Story"}
                            </span>
                          </div>
                        )}

                        <MessageAttachmentView
                          gifUrl={m.gif_url}
                          gifAlt={m.gif_alt}
                          mediaUrl={m.media_url}
                          mediaType={m.media_type}
                          mediaWaveform={m.media_waveform}
                          mediaDurationMs={m.media_duration_ms}
                          sticker={
                            m.sticker_id ? stickerCatalog.get(m.sticker_id) ?? null : null
                          }
                        />

                        {m.is_code && (
                          <button
                            type="button"
                            onClick={() => void copyCode(m.text)}
                            className="mb-1 flex items-center gap-1 font-mono text-12 font-bold
                              uppercase tracking-[0.12em] text-chalk-4 transition-colors
                              hover:text-signal"
                          >
                            <Icon name="copy" size={11} />
                            copier
                          </button>
                        )}
                        {m.is_code ? (
                          <span>{m.text}</span>
                        ) : splitContent(m.text).map((segment, j) =>
                          segment.tag ? (
                            <button
                              key={j}
                              type="button"
                              onClick={() => router.push(`/search?tag=${encodeURIComponent(segment.tag!)}`)}
                              title={`Voir les publications #${segment.tag}`}
                              className="font-medium text-signal"
                            >
                              {segment.text}
                            </button>
                          ) : segment.mention ? (
                            <button
                              key={j}
                              type="button"
                              onClick={() => router.push(`/u/${encodeURIComponent(segment.mention!)}`)}
                              title={`Ouvrir le profil de @${segment.mention}`}
                              className="font-medium text-chalk hover:text-signal"
                            >
                              {segment.text}
                            </button>
                          ) : (
                            <span key={j}>{segment.text}</span>
                          ),
                        )}
                        <div className="wa-bubble__meta">
                          {clockTime(m.created_at)}
                          {m.edited_at && (
                            <span
                              className="ml-1.5"
                              title={`Corrigé le ${new Date(m.edited_at).toLocaleString("fr-FR")}`}
                            >
                              · modifié
                            </span>
                          )}
                          {m.deliveryStatus === "sending" && (
                            <span className="ml-1.5" role="status">Envoi…</span>
                          )}
                          {m.deliveryStatus === "queued" && (
                            <span className="ml-1.5" role="status">En attente du réseau</span>
                          )}
                          {m.deliveryStatus === "failed" && (
                            <button
                              type="button"
                              onClick={() => void retryMessage(m.id)}
                              aria-label="Réessayer l’envoi du message"
                              className="ml-1.5 font-semibold text-danger underline underline-offset-2"
                            >
                              Échec · Réessayer
                            </button>
                          )}
                          {!m.deliveryStatus && receipt && (
                            <Receipt state={receipt.state} isLatest={isLatest} />
                          )}
                        </div>
                      </div>
                      <MessageExtras
                        summary={reactions[m.id] ?? []}
                        pinned={pins.has(m.id)}
                        align={mine ? "right" : "left"}
                        onToggleReaction={(emoji) => void toggleReaction(m.id, emoji)}
                        onReply={() => {
                          // Répondre pendant une correction abandonne le
                          // brouillon : sans cela, le texte corrigé partirait
                          // comme réponse à un autre message.
                          if (editing) cancelEdit();
                          setReplyTo(m);
                        }}
                        onTogglePin={() => void togglePin(m.id)}
                        onForward={() => setForwardingMessage(m)}
                        onEdit={mine && !m.deliveryStatus ? () => startEdit(m) : undefined}
                        onDelete={mine ? () => setPendingDelete(m.id) : undefined}
                        report={
                          !mine && profile ? (
                            <ReportButton
                              me={profile.id}
                              targetId={m.id}
                              targetType="direct_message"
                              targetAuthorId={m.author_id}
                              targetLabel="ce message privé"
                              compact
                            />
                          ) : undefined
                        }
                      />
                      {pendingDelete === m.id && (
                        <div
                          role="alertdialog"
                          aria-label="Confirmer la suppression du message"
                          className={`mt-1 flex flex-wrap items-center gap-2 border border-danger
                            bg-surface px-2.5 py-2 text-12 text-chalk shadow-sh-1
                            ${mine ? "self-end" : "self-start"}`}
                        >
                          <Icon name="trash" size={14} className="text-danger" />
                          <span className="mr-auto">Supprimer ce message ?</span>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(null)}
                            className="rounded-(--radius-chip) border border-line-3 px-2 py-1
                              font-mono text-12 font-bold uppercase tracking-[0.12em]
                              text-chalk-3 transition-colors hover:text-chalk"
                          >
                            annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeMessage(m.id)}
                            className="mo-press rounded-(--radius-chip) border border-danger bg-danger
                              px-2 py-1 font-mono text-12 font-bold uppercase tracking-[0.12em]
                              text-void"
                          >
                            supprimer
                          </button>
                        </div>
                      )}
                    </div>
                    </Fragment>
                  );
                })}

                {find.trim() && (
                  <p className="px-1 pb-0.5 pt-1.5 text-12 text-chalk-4">
                    {visible?.length ?? 0} résultat{(visible?.length ?? 0) > 1 ? "s" : ""}{" "}
                    sur {messages?.length ?? 0} messages
                  </p>
                )}

                {/* La ligne de frappe vit **après** les messages, jamais
                    au-dessus : elle décrit le bas de la conversation, la
                    où l'œil revient après avoir lu. Au-dessus, elle
                    pousserait la liste vers le bas à chaque apparition. */}
                <TypingLine names={typingNames} />
                <div ref={endRef} />

              </div>
              {!wallAtBottom && (
                <button
                  type="button"
                  onClick={scrollToBottom}
                  aria-label="Revenir aux derniers messages"
                  className="wa-scroll-bottom"
                >
                  <Icon name="chevron-down" size={16} />
                  <span>Derniers messages</span>
                </button>
              )}
              <ComposerBar>
                {editing && (
                  <div className="mb-1.5 flex items-center gap-2 rounded-(--radius-input)
                    border border-signal/50 bg-signal/10 px-2.5 py-1.5 text-12 text-chalk-3">
                    <Icon name="edit" size={12} className="shrink-0 text-signal" />
                    <span className="min-w-0 flex-1 truncate">
                      Correction du message…
                    </span>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="Annuler la correction"
                      className="shrink-0 text-chalk-4 transition-colors hover:text-danger"
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                )}
                {replyTo && (
                  <div className="mb-1.5 flex items-center gap-2 rounded-(--radius-input)
                    border border-line-2 bg-surface px-2.5 py-1.5 text-12 text-chalk-3">
                    <Icon name="comment" size={12} className="shrink-0 text-signal" />
                    <span className="min-w-0 flex-1 truncate">
                      Réponse à{" "}
                      <span className="font-bold text-chalk">{replyTo.author_name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      aria-label="Annuler la réponse"
                      className="shrink-0 text-chalk-4 transition-colors hover:text-danger"
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                )}
                <ChatComposer
                  id="dm-composer"
                  value={text}
                  resetKey={composerReset}
                  onValueChange={(next) => {
                    textRef.current = next;
                  }}
                  onSend={() => void send()}
                  attachments={
                    <>
                      <MessageAttachmentButtons
                        disabled={!active || sending || uploadingMedia}
                        onGif={(gif) => void send({ kind: "gif", gif })}
                        onSticker={(sticker) => void send({ kind: "sticker", stickerId: sticker.id })}
                        onMedia={attachMedia}
                        onVoice={attachVoice}
                      />
                    </>
                  }
                  onTyping={notifyTyping}
                  sending={sending}
                  code={asCode}
                  onToggleCode={() => setAsCode((v) => !v)}
                  placeholder={
                    editing
                      ? "Corriger…"
                      : asCode
                        ? "Code…"
                        : "Message…"
                  }
                />
              </ComposerBar>
            </div>
          ) : (
            /* Le volet droit était un vides de ~1000 px portant une seule
               ligne : « Choisis une conversation ». C'est un ordre, pas un
               contenu — et la page la plus consultée du produit restait la
               plus creuse à grande largeur.

               Il devient un résumé de la boîte : ce qui attend, avec qui,
               depuis quand. Ces chiffres existent déjà (`convs`, `unread`) ;
               ils n'étaient simplement pas montrés ici. */
            <div className="wa-welcome hidden h-full overflow-y-auto shell:flex">
              <div className="wa-welcome__inner">
                <div className="wa-welcome__art" aria-hidden>
                  <span className="wa-welcome__ring wa-welcome__ring--a" />
                  <span className="wa-welcome__ring wa-welcome__ring--b" />
                  <span className="wa-welcome__bubble">
                    <Icon name="comment" size={28} strokeWidth={1.6} />
                  </span>
                  <span className="wa-welcome__spark wa-welcome__spark--a">+</span>
                  <span className="wa-welcome__spark wa-welcome__spark--b">·</span>
                </div>

                <p className="wa-welcome__eyebrow">Messagerie DevNet</p>
                <h2 className="wa-welcome__title">La conversation commence ici.</h2>
                <p className="wa-welcome__lead">
                  Choisis un fil à gauche ou ouvre un nouveau message. Tes échanges
                  restent privés, au même endroit que le reste de ta vie DevNet.
                </p>

                <div className="wa-welcome__cta">
                  <button type="button" onClick={() => setOpenNew(true)} className="wa-welcome__primary">
                    <Icon name="edit" size={15} />
                    Nouvelle conversation
                  </button>
                  {mostRecent && (
                    <button type="button" onClick={() => setActive(mostRecent)} className="wa-welcome__secondary">
                      Reprendre avec {mostRecent.other?.prenom ?? "un contact"}
                      <Icon name="chevron-right" size={14} />
                    </button>
                  )}
                </div>

                <div className="wa-welcome__stats">
                  <div>
                    <b>{convs?.length ?? "—"}</b>
                    <span>conversations</span>
                  </div>
                  <div>
                    <b className={waiting > 0 ? "text-signal" : ""}>{waiting}</b>
                    <span>non lus</span>
                  </div>
                  <div>
                    <b>{new Set((convs ?? []).map((c) => c.other?.id ?? "?")).size}</b>
                    <span>interlocuteurs</span>
                  </div>
                </div>

                <section className="wa-recent">
                  <header className="wa-recent__head">
                    <h3>Récent</h3>
                    <Link href="/feed">
                      Le fil public
                      <Icon name="chevron-right" size={12} />
                    </Link>
                  </header>
                  {(convs ?? []).slice(0, 3).map((c) => (
                    <button
                      key={c.conv.id}
                      type="button"
                      onClick={() => setActive(c)}
                      className="wa-conv wa-conv--welcome"
                    >
                      <Avatar
                        name={c.other?.prenom}
                        color={c.other?.avatar_color}
                        src={c.other?.avatar_url}
                        size="md"
                      />
                      <span className="wa-conv__main">
                        <span className="wa-conv__top">
                          <span className="wa-conv__name">{c.other?.prenom ?? "Conversation"}</span>
                          {favorites.has(c.conv.id) && (
                            <Icon name="star" size={11} fill="currentColor" className="text-signal" />
                          )}
                        </span>
                        <span className="wa-conv__preview">{c.conv.last_message || "Nouveau fil"}</span>
                      </span>
                      <span className="wa-conv__aside">
                        {c.conv.last_message_at && (
                          <span className="wa-conv__time">{clockTime(c.conv.last_message_at)}</span>
                        )}
                        {(unreadConvs[c.conv.id] ?? 0) > 0 && <UnreadBadge count={unreadConvs[c.conv.id]} />}
                      </span>
                    </button>
                  ))}
                  {(convs?.length ?? 0) === 0 && (
                    <p className="wa-recent__empty">Aucune conversation pour l&apos;instant.</p>
                  )}
                </section>

                <div className="wa-welcome__links">
                  <Link href="/groups">Groupes</Link>
                  <span aria-hidden>·</span>
                  <Link href="/communities">Communautés</Link>
                  <span aria-hidden>·</span>
                  <Link href="/feed">Fil</Link>
                </div>

                <p className="wa-welcome__foot">
                  <Icon name="lock" size={11} strokeWidth={2} />
                  Les messages privés ne sont pas publics. Ils n&apos;apparaissent ni dans le fil ni dans ton profil.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Colonne liste — première colonne sur grand écran ; sur
            mobile, c'est toute la page tant qu'aucune conversation
            n'est ouverte. */}
        <aside className={`wa-inbox ${active ? "hidden" : "block"} shell:flex shell:flex-col shell:order-1
          shell:overflow-hidden`}>
          <div className="wa-inbox__head">
            <div className="wa-inbox__identity">
              <span className="wa-inbox__mark" aria-hidden>
                <Icon name="comment" size={17} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="wa-inbox__eyebrow">Espace privé</p>
                <h2 className="wa-inbox__title">Messages</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpenNew(true)}
              className="wa-inbox__new"
              aria-label="Nouvelle conversation"
              title="Nouvelle conversation"
            >
              <Icon name="edit" size={16} />
            </button>
          </div>

          <div className="wa-search">
            <Icon name="search" size={15} className="shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Rechercher une conversation"
              placeholder="Rechercher ou démarrer…"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Effacer la recherche"
                className="wa-search__clear"
              >
                <Icon name="close" size={12} />
              </button>
            )}
          </div>

          <div className="wa-filters" role="group" aria-label="Filtrer les conversations">
            <button type="button" className="wa-filter" aria-pressed={inboxFilter === "all"} onClick={() => setInboxFilter("all")}>
              Toutes <span>{convs?.length ?? "—"}</span>
            </button>
            <button type="button" className="wa-filter" aria-pressed={inboxFilter === "unread"} onClick={() => setInboxFilter("unread")}>
              Non lus <span className={waiting > 0 ? "wa-filter__hot" : ""}>{waiting}</span>
            </button>
            <button type="button" className="wa-filter" aria-pressed={inboxFilter === "favorites"} onClick={() => setInboxFilter("favorites")}>
              Favoris <span>{favorites.size}</span>
            </button>
          </div>

          <div className="wa-inbox__scroll">

          {friendRequests.length > 0 && (
            <button
              type="button"
              onClick={() => setOpenNew(true)}
              className="mb-3 flex w-full items-center gap-2.5 rounded-(--radius-card) border border-signal bg-surface-2 p-2.5 text-left"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-(--radius-chip) bg-signal text-page">
                <Icon name="users" size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-13 font-bold">
                  {friendRequests.length} demande{friendRequests.length > 1 ? "s" : ""} {"d'ami"}
                </span>
                <span className="block text-12 text-chalk-3">
                  Accepter pour ouvrir la conversation
                </span>
              </span>
              <Icon name="chevron-right" size={14} />
            </button>
          )}

          {visibleConvs === null && <Loading />}

          {visibleConvs?.length === 0 && (
            <div className="wa-inbox__empty">
              <EmptyState
                title={
                  needle
                    ? "Aucun résultat"
                    : inboxFilter === "unread"
                      ? "Tout est à jour"
                      : inboxFilter === "favorites"
                        ? "Aucun favori"
                        : "Aucune conversation"
                }
                hint={
                  needle
                    ? undefined
                    : inboxFilter === "unread"
                      ? "Les nouveaux messages apparaîtront ici."
                      : inboxFilter === "favorites"
                        ? "Ouvre un fil et touche l’étoile pour le retrouver ici."
                        : "Démarre une conversation par le bouton en haut à droite."
                }
              />
            </div>
          )}

          <div className="wa-conv-list">
            {visibleConvs?.map((peer, i) => {
              const { conv, other } = peer;
              const unread = unreadConvs[conv.id] ?? 0;
              const favorite = favorites.has(conv.id);
              const selected = active?.conv.id === conv.id;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => void openConversation(peer)}
                  className={`wa-conv wa-conv--row mo-rise ${unread > 0 ? "is-unread" : ""} ${favorite ? "is-favorite" : ""} ${selected ? "is-active" : ""}`}
                  style={{ animationDelay: `${cascade(i)}ms` }}
                >
                  <Avatar
                    name={other?.prenom}
                    color={other?.avatar_color}
                    src={other?.avatar_url}
                    size="md"
                    className="wa-conv__avatar"
                  />
                  <span className="wa-conv__main">
                    <span className="wa-conv__top">
                      <span className="wa-conv__name">{other?.prenom ?? "Utilisateur"}</span>
                      {other?.verified && <VerifiedBadge tier={badgeFor(other, xpOf(other))} size="sm" />}
                      {favorite && (
                        <Icon name="star" size={10} fill="currentColor" className="wa-conv__star" />
                      )}
                    </span>
                    <span className="wa-conv__preview">{conv.last_message || "Nouveau fil"}</span>
                  </span>
                  <span className="wa-conv__aside">
                    {conv.last_message_at && (
                      <span className="wa-conv__time">{clockTime(conv.last_message_at)}</span>
                    )}
                    {unread > 0 ? (
                      <UnreadBadge count={unread} />
                    ) : (
                      <span className="wa-conv__quiet" aria-hidden>
                        <Icon name="check" size={11} />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          </div>
        </aside>
      </div>

      <Sheet open={openNew} onClose={() => setOpenNew(false)} title="Nouvelle conversation">
        {friendRequests.length > 0 && (
          <section className="mb-4 rounded-(--radius-card) border border-line-2 bg-surface-2 p-2.5">
            <p className="mb-2 font-mono text-12 font-bold uppercase tracking-[0.12em] text-chalk-3">
              Demandes d&apos;ami
            </p>
            {friendRequests.map((request) => (
              <div key={request.id} className="mb-1.5 flex items-center gap-2.5 rounded-(--radius-input) bg-surface p-2 last:mb-0">
                <Avatar
                  name={request.sender?.prenom}
                  color={request.sender?.avatar_color}
                  src={request.sender?.avatar_url}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-13 font-bold">
                    {request.sender?.prenom ?? "Un compte"}
                  </p>
                  <p className="truncate font-mono text-12 text-chalk-4">
                    @{request.sender?.pseudo ?? "inconnu"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void respondFriendRequest(request, "accept")}
                  className="btn-action inline-flex h-8 items-center gap-1 rounded-(--radius-chip) border border-line-3 px-2.5 text-12 font-bold hover:border-signal hover:text-signal"
                >
                  <Icon name="check" size={12} />
                  Accepter
                </button>
                <button
                  type="button"
                  onClick={() => void respondFriendRequest(request, "decline")}
                  aria-label={`Refuser la demande de ${request.sender?.pseudo ?? "ce compte"}`}
                  className="btn-action inline-flex size-8 items-center justify-center rounded-(--radius-chip) border border-line-2 text-chalk-3 hover:border-danger hover:text-danger"
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
            ))}
          </section>
        )}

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
              hover:-translate-x-[2px] hover:-translate-y-[2px] hover:bg-surface-2 hover:shadow-sh-2">
            <Avatar name={u.prenom} color={u.avatar_color} src={u.avatar_url} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-13 font-bold">{u.prenom}</span>
                {u.verified && <VerifiedBadge tier={badgeFor(u, xpOf(u))} size="sm" />}
              </div>
              <span className="font-mono text-12 text-chalk-3">@{u.pseudo}</span>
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
                name={peer.other?.prenom ?? "Utilisateur"}
                color={peer.other?.avatar_color}
                src={peer.other?.avatar_url}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-13 font-bold text-chalk">
                  {peer.other?.prenom ?? "Utilisateur"}
                </span>
                <span className="block truncate font-mono text-12 text-chalk-4">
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
