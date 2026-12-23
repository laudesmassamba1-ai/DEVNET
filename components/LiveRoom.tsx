"use client";

/**
 * Le salon en direct (maquette `design-reference/devnet-reference.html`,
 * `.liveroom`) : écran de code en direct au centre, hôte et compteur de
 * vues en haut, chat qui monte à droite, réactions flamme/cœur/éclair
 * qui jaillissent, défi flash encadré de flamme en bas.
 *
 * Les données viennent des tables de la migration 110 (`lives`,
 * `live_messages`, `live_reactions`) ; le chat et les messages suivent
 * le même canal temps réel que les canaux de groupe. Les réactions
 * jaillissantes sont un `broadcast` : un geste éphémère ne se stocke
 * pas, il se compte (`live_reactions`) et se redit.
 *
 * L'hôte peut clore le live ; tout le monde peut parler et réagir tant
 * qu'il est `en_direct`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api/client";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Avatar } from "@/components/Avatar";
import {
  fetchLive,
  fetchLiveMessages,
  pushLiveReaction,
  sendLiveMessage,
  type LiveAuthor,
} from "@/lib/lives";
import type { LiveReactionKind, LiveWithHost } from "@/lib/types";

const KINDS: { kind: LiveReactionKind; icon: "flame" | "heart" | "zap"; color: string; label: string }[] = [
  { kind: "flamme", icon: "flame", color: "#FF7A45", label: "Envoyer une flamme" },
  { kind: "coeur", icon: "heart", color: "#FF4D6D", label: "Envoyer un cœur" },
  { kind: "eclair", icon: "zap", color: "#FFC53D", label: "Envoyer un éclair" },
];

/** Le code partagé de l'hôte — pour l'instant, le fil de la démo : le
 *  produit n'a pas encore d'écran de partage ; le salon lit le code du
 *  live (champ à venir) ou n'affiche rien. */

interface ChatLine {
  id: string;
  body: string;
  author: LiveAuthor | null;
}

interface Flyer {
  id: number;
  kind: LiveReactionKind;
  dx: number;
  rt: number;
}

export function LiveRoom({
  liveId,
  me,
  onFollow,
  onClose,
}: {
  liveId: string;
  me: string | null;
  onFollow?: (hostId: string) => void;
  onClose: () => void;
}) {
  const [live, setLive] = useState<LiveWithHost | null>(null);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [viewers, setViewers] = useState(1);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [draft, setDraft] = useState("");
  const [mounted, setMounted] = useState(false);
  const flyId = useRef(0);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  /* Chargement du live et de son chat. */
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [l, m] = await Promise.all([fetchLive(liveId), fetchLiveMessages(liveId)]);
      if (!alive) return;
      if (l) setLive(l);
      setLines(
        (m ?? [])
          .filter((x) => x !== null)
          .map((x) => ({ id: x.id, body: x.body, author: (x as { author?: LiveAuthor }).author ?? null })),
      );
    })();
    return () => {
      alive = false;
    };
  }, [liveId]);

  /* Temps réel : nouveaux messages et fins de live sur la table ; les
     réactions jaillissantes en broadcast. Même mécanique que les canaux
     de groupe (`app/groups/[id]`). */
  useEffect(() => {
    const channel = api
      .channel(`live-${liveId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "live_messages", filter: `live_id=eq.${liveId}` },
        ({ new: m }: { new: { id: string; body: string } }) => {
          setLines((prev) =>
            prev.some((l) => l.id === m.id) ? prev : [...prev, { id: m.id, body: m.body, author: null }],
          );
          setViewers((v) => v + 1);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "lives", filter: `id=eq.${liveId}` },
        () => {
          void fetchLive(liveId).then((l) => l && setLive(l));
        },
      )
      .on("broadcast", { event: "fly" }, (message) => {
        const kind = (message as { payload?: { kind?: string } }).payload?.kind;
        if (kind !== "flamme" && kind !== "coeur" && kind !== "eclair") return;
        launchFly(kind);
      })
      .subscribe();
    return () => {
      void channel.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveId]);

  /* Le chat reste collé en bas. */
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
  }, [lines]);

  const launchFly = useCallback((kind: LiveReactionKind) => {
    const id = ++flyId.current;
    setFlyers((prev) => [
      ...prev.slice(-11),
      { id, kind, dx: Math.round(Math.random() * 120 - 60), rt: Math.round(Math.random() * 60 - 30) },
    ]);
    window.setTimeout(() => setFlyers((prev) => prev.filter((f) => f.id !== id)), 2600);
  }, []);

  const react = useCallback(
    (kind: LiveReactionKind) => {
      launchFly(kind);
      if (me) void pushLiveReaction(liveId, me, kind);
      try {
        void api.channel(`live-${liveId}`).send({ type: "broadcast", event: "fly", payload: { kind } });
      } catch {
        /* le broadcast est un luxe : le geste reste compté. */
      }
    },
    [launchFly, liveId, me],
  );

  const send = useCallback(async () => {
    const body = draft.trim();
    if (!body || !me) return;
    setDraft("");
    const { message } = await sendLiveMessage(liveId, me, body);
    if (message) setLines((prev) => [...prev, { id: message.id, body: message.body, author: null }]);
  }, [draft, liveId, me]);

  const host = live?.host ?? null;
  const totalViewers = useMemo(() => Math.max(1, viewers), [viewers]);

  if (!mounted) return null;

  return createPortal(
    <div className="liveroom" role="dialog" aria-label={`Salon en direct : ${live?.title ?? "…"}`}>
      {/* L'écran de l'hôte : pas de partage d'écran côté produit encore,
          le salon garde le fond sombre de la maquette. */}
      <div className="lrscreen" aria-hidden="true" />

      <div className="lrtop">
        {host ? (
          <Avatar
            handle={host.pseudo}
            name={host.prenom}
            src={host.avatar_url}
            color={host.avatar_color}
            px={40}
          />
        ) : (
          <span className="av" style={{ ["--s" as string]: "40px", ["--bgc" as string]: "var(--raised)" }} aria-hidden="true" />
        )}
        <div className="mid">
          <b>{host?.prenom ?? "Quelqu'un"}</b>
          <small>{live?.title ?? ""}</small>
        </div>
        {onFollow && host && host.id !== me ? (
          <button type="button" className="btn pri" style={{ height: 34 }} onClick={() => onFollow(host.id)}>
            Suivre
          </button>
        ) : null}
        <button type="button" className="ib" aria-label="Quitter le direct" onClick={onClose}>
          <FxIcon name="x" size={24} />
        </button>
      </div>

      <div className="lrtags">
        <span className="livepill">
          <i />
          EN DIRECT
        </span>
        <span className="viewers">
          <FxIcon name="eye" size={13} />
          <span>{totalViewers}</span>
        </span>
      </div>

      <div className="lrchat" ref={chatRef} aria-live="polite">
        {lines.slice(-8).map((l) => (
          <div key={l.id}>
            <span className="av" style={{ ["--s" as string]: "26px", ["--bgc" as string]: "var(--raised)", ["--fgc" as string]: "var(--tx2)", fontSize: 10 }} aria-hidden="true">
              {(l.author?.prenom ?? l.author?.pseudo ?? "?").slice(0, 2).toUpperCase()}
            </span>
            <span>
              <b>{l.author?.prenom ?? "…"}</b>
              {l.body}
            </span>
          </div>
        ))}
      </div>

      <div className="lrreact">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            data-kind={k.kind}
            aria-label={k.label}
            onClick={() => react(k.kind)}
            style={{ color: k.color }}
          >
            <FxIcon name={k.icon} size={k.icon === "flame" ? 26 : 24} />
          </button>
        ))}
      </div>

      {flyers.map((f) => {
        const k = KINDS.find((x) => x.kind === f.kind)!;
        return (
          <span
            key={f.id}
            className="fly"
            aria-hidden="true"
            style={{
              color: k.color,
              ["--dx" as string]: `${f.dx}px`,
              ["--rt" as string]: `${f.rt}deg`,
            }}
          >
            <FxIcon name={k.icon} size={22} />
          </span>
        );
      })}

      {/* Le champ de réponse : le chat du live se poste ici. */}
      <form
        className="lrform"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={280}
          placeholder="Dire un truc…"
          aria-label="Message dans le direct"
        />
        <button type="submit" aria-label="Envoyer" disabled={!draft.trim()}>
          <FxIcon name="send" size={18} />
        </button>
      </form>
    </div>,
    document.body,
  );
}