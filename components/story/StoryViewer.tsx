"use client";

import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/Avatar";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import { usePrefersReducedMotion } from "@/components/Motion";
import { OfflineVideoButton } from "@/components/OfflineVideoButton";
import { ReportButton } from "@/components/ReportButton";
import { Sheet } from "@/components/Sheet";
import { StickerFace } from "@/components/StickerFace";
import { StickerGrid } from "@/components/StickerGrid";
import { FxIcon } from "@/components/flamme/FxIcon";
import { LiveSheet } from "@/components/live/LiveSheet";
import { PlacedStickers } from "@/components/story/PlacedStickers";
import { haptic } from "@/lib/haptics";
import { extractLinks, linkHost } from "@/lib/links";
import {
  fetchStoryFeed,
  readSeenStoryIds,
  fetchStoryViewers,
  markStorySeen,
  moveStorySticker,
  placeStorySticker,
  removeStorySticker,
  replyToStory,
  sendStickerToStory,
  storyMediaUrl,
  toggleStoryLike,
  type PlacedSticker,
  type StoryEntry,
  type StoryViewerEntry,
} from "@/lib/stories";
import type { StickerRowView } from "@/lib/stickers";
import { initialStoryPlayback, storyPlaybackReducer } from "@/lib/story-playback";
import {
  captionSize,
  CLOSE_SWIPE_PX,
  HOLD_MS,
  isVideoUrl,
  PAGE_SWIPE_PX,
  readingMs,
  storyTone,
} from "@/lib/story-viewer";
import { splitContent } from "@/lib/text";
import type { LiveWithHost, StoryWithAuthor, User } from "@/lib/types";
import { useOverlayChrome } from "@/lib/use-overlay-chrome";
import { timeAgo } from "@/lib/utils";
import { STORY_REPLY_MAX } from "@/modules/stories";

export interface StoryGroup {
  authorId: string;
  author: StoryWithAuthor["author"];
  items: StoryWithAuthor[];
}

type Panel = "stickers" | "vues" | "options" | "direct" | null;

/**
 * Le lecteur de statuts.
 *
 * Un statut occupe l'écran, on touche à droite pour la suite, à gauche pour
 * revenir, on maintient pour figer, on glisse pour changer de personne ou
 * vers le bas pour sortir. En bas, on répond : un mot, un sticker, un cœur.
 * Chez soi, on voit qui a regardé, on décore, et on peut passer en direct.
 *
 * Le temps vit dans une seule horloge : l'animation de la barre du haut.
 * Quand elle finit, on avance ; quand on fait autre chose, elle s'arrête.
 */
export function StoryViewer({
  groups,
  start,
  me,
  lives,
  onClose,
  onDelete,
}: {
  /** Une entrée par personne, dans l'ordre du rail. */
  groups: StoryGroup[];
  /** L'auteur par lequel on commence. */
  start: string;
  me: User | null;
  lives: LiveWithHost[];
  onClose: () => void;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [authorId, setAuthorId] = useState(start);
  const [index, setIndex] = useState(() => {
    // On ouvre la série sur ce qui vient d'être publié : la story la plus
    // récente pour soi, la première non vue sinon — et non la plus ancienne,
    // qui cachait la photo ou la vidéo fraîchement postée derrière un ancien
    // statut de texte.
    const first = groups.find((row) => row.authorId === start);
    const count = first?.items.length ?? 0;
    if (count <= 1) return 0;
    if (me && first?.authorId === me.id) return count - 1;
    const seen = readSeenStoryIds();
    const unseen = first?.items.findIndex((story) => !seen.has(story.id)) ?? -1;
    return unseen >= 0 ? unseen : 0;
  });
  /** Le sens du dernier changement de personne, pour l'entrée de la carte. */
  const [way, setWay] = useState<"av" | "ar" | "">("");
  const [play, dispatch] = useReducer(storyPlaybackReducer, initialStoryPlayback);
  const [entries, setEntries] = useState<Record<string, StoryEntry>>({});
  const [panel, setPanel] = useState<Panel>(null);
  const [writing, setWriting] = useState(false);
  const [moving, setMoving] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [muted, setMuted] = useState(true);
  const [ready, setReady] = useState<string | null>(null);
  const [tall, setTall] = useState(true);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [flying, setFlying] = useState<StickerRowView | null>(null);
  const [viewers, setViewers] = useState<StoryViewerEntry[] | null>(null);
  const [erasing, setErasing] = useState<"" | "ask" | "busy">("");
  const [pull, setPull] = useState(0);

  const reducedSystem = usePrefersReducedMotion();
  const [reducedHere] = useState(
    () => typeof document !== "undefined" && document.documentElement.dataset.reduceMotion === "true",
  );
  const still = reducedSystem || reducedHere;
  const stage = useRef<HTMLDivElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const touch = useRef<{ x: number; y: number; at: number } | null>(null);

  useOverlayChrome();

  const at = groups.findIndex((row) => row.authorId === authorId);
  const group = groups[at];
  const current = group?.items[Math.min(index, group.items.length - 1)];
  const position = current ? group.items.indexOf(current) : 0;
  const entry = current ? entries[current.id] : undefined;
  const mine = Boolean(me && current?.author_id === me.id);
  const id = current?.id ?? null;

  const dbMime = entry?.media?.mime ?? "";
  const src = !current ? "" : dbMime ? storyMediaUrl(current.id) : (current.media_url ?? "");
  // En démonstration, le média vit dans la ligne sous forme de data URL :
  // son type se lit dans le préfixe. Sans ça, un audio ou une vidéo était
  // rendu comme une image cassée.
  const dataMime = /^data:((?:image|video|audio)\/[a-z0-9.+-]+);/i.exec(src)?.[1]?.toLowerCase() ?? "";
  const mediaMime = (dbMime || dataMime).toLowerCase();
  const video = mediaMime.startsWith("video/") || (Boolean(src) && !dataMime && isVideoUrl(src));
  const audio = mediaMime.startsWith("audio/");
  const musicTitle = audio && current?.caption.startsWith("♫")
    ? current.caption.split("\n")[0]
    : "";
  /** Le média a pu être rangé en base : tant qu'on ne sait pas, on attend. */
  const waiting = (!src && play.status === "loading") || (Boolean(src) && ready !== id);
  const halted = play.paused || play.hidden || writing || moving || panel !== null || waiting || sending;

  /* ── Lecture ─────────────────────────────────────────────────────── */

  const reset = useCallback(() => {
    setSeconds(null);
    setNote(null);
    setDraft("");
    setErasing("");
    setViewers(null);
  }, []);

  const goAuthor = useCallback(
    (step: 1 | -1) => {
      const next = groups[at + step];
      if (!next) {
        if (step === 1) onClose();
        return;
      }
      reset();
      setWay(step === 1 ? "av" : "ar");
      setAuthorId(next.authorId);
      setIndex(0);
    },
    [at, groups, onClose, reset],
  );

  const next = useCallback(() => {
    if (position + 1 < (group?.items.length ?? 0)) {
      reset();
      setWay("");
      setIndex(position + 1);
    } else goAuthor(1);
  }, [goAuthor, group, position, reset]);

  const prev = useCallback(() => {
    if (position > 0) {
      reset();
      setWay("");
      setIndex(position - 1);
    } else goAuthor(-1);
  }, [goAuthor, position, reset]);

  useEffect(() => {
    let alive = true;
    void fetchStoryFeed().then((feed) => {
      if (!alive) return;
      if (!feed) return dispatch({ type: "unavailable" });
      setEntries(Object.fromEntries(feed.stories.map((story) => [story.id, story])));
      dispatch({ type: "loaded" });
    });
    closer.current?.focus();
    return () => {
      alive = false;
    };
  }, []);

  // Une série supprimée jusqu'au bout referme le lecteur.
  useEffect(() => {
    if (!current) onClose();
  }, [current, onClose]);

  const viewedAuthor = current?.author_id ?? null;
  useEffect(() => {
    if (id && me && !mine) void markStorySeen(id, viewedAuthor);
  }, [id, me, mine, viewedAuthor]);

  useEffect(() => {
    if (!mine || !id) return;
    let alive = true;
    void fetchStoryViewers(id).then((list) => {
      if (alive) setViewers(list ?? []);
    });
    return () => {
      alive = false;
    };
  }, [id, mine]);

  // L'image suivante est prête avant qu'on la demande.
  useEffect(() => {
    const after = group?.items[position + 1] ?? groups[at + 1]?.items[0];
    if (!after) return;
    const media = entries[after.id]?.media;
    const url = media ? (media.mime.startsWith("image/") ? storyMediaUrl(after.id) : "") : (after.media_url ?? "");
    if (url && !isVideoUrl(url)) new Image().src = url;
  }, [at, entries, group, groups, position]);

  useEffect(() => {
    const sync = () => dispatch({ type: "visibility", hidden: document.hidden });
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  /* Un média en data URL (démonstration) peut être déjà chargé quand
     React pose ses écouteurs : `loadedmetadata` ne rappelle jamais, et le
     lecteur restait bloqué sur « attente » (opacité 0). On lit donc l'état
     réel de l'élément après le rendu. */
  useEffect(() => {
    if (!id) return;
    const clip = stage.current?.querySelector<HTMLMediaElement>("video, audio");
    if (!clip || clip.readyState < 1) return;
    const length = clip.duration;
    if (Number.isFinite(length) && length > 0) setSeconds(length);
    setReady(id);
  }, [id, src, audio, video]);

  useEffect(() => {
    const clip = stage.current?.querySelector<HTMLMediaElement>("video, audio");
    if (!clip) return;
    if (halted && ready === id) clip.pause();
    else if (!still) void clip.play().catch(() => undefined);
  }, [halted, id, ready, still]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  useEffect(() => {
    if (panel) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = document.activeElement === field.current;
      if (event.key === "Escape") return typing ? field.current?.blur() : onClose();
      if (typing || event.defaultPrevented) return;
      if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") prev();
      else if (event.key === " " && !(document.activeElement instanceof HTMLButtonElement)) {
        event.preventDefault();
        dispatch({ type: "toggle-pause" });
      } else if (event.key === "Tab") {
        // Le focus tourne dans le lecteur, il ne file pas dans la page derrière.
        const items = [...(stage.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input") ?? [])]
          .filter((node) => node.offsetParent !== null && node.tabIndex >= 0);
        const edge = event.shiftKey ? items[0] : items[items.length - 1];
        if (document.activeElement === edge) {
          event.preventDefault();
          (event.shiftKey ? items[items.length - 1] : items[0])?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, onClose, panel, prev]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), note.bad ? 4500 : 2200);
    return () => clearTimeout(timer);
  }, [note]);

  /* ── Gestes ──────────────────────────────────────────────────────── */

  function patch(storyId: string, edit: (row: StoryEntry) => StoryEntry) {
    setEntries((all) => (all[storyId] ? { ...all, [storyId]: edit(all[storyId]) } : all));
  }

  const fail = (text: string) => setNote({ text, bad: true });

  async function like() {
    if (!current || !entry) return fail("Impossible d'aimer pour le moment. Réessaie.");
    const was = entry.liked;
    haptic("light");
    patch(current.id, (row) => ({ ...row, liked: !was }));
    const result = await toggleStoryLike(current.id);
    patch(current.id, (row) => ({ ...row, liked: result.ok ? result.liked : was }));
    if (!result.ok) fail("Ton j'aime n'est pas passé. Réessaie.");
  }

  async function reply(event: React.FormEvent) {
    event.preventDefault();
    if (!current || !me || sending || !draft.trim()) return;
    setSending(true);
    const result = await replyToStory(current, me, draft);
    setSending(false);
    if (!result.ok) return fail("Ta réponse n'est pas partie. Réessaie.");
    haptic("medium");
    setDraft("");
    field.current?.blur();
    setNote({ text: `Envoyé à ${group.author?.prenom ?? "son auteur"}`, bad: false });
  }

  async function pick(sticker: StickerRowView) {
    if (!current || !me) return;
    setPanel(null);
    if (mine) {
      const result = await placeStorySticker(current.id, {
        stickerId: sticker.id,
        x: 0.5,
        y: 0.72,
        scale: 1.2,
        rotation: -6,
      });
      if (!result.ok) return fail("Le sticker n'a pas pu être posé. Réessaie.");
      patch(current.id, (row) => ({ ...row, stickers: [...row.stickers, result.sticker] }));
      return;
    }
    setFlying(sticker);
    haptic("medium");
    const result = await sendStickerToStory(current, me, sticker.id);
    if (!result.ok) return fail("Le sticker n'est pas parti. Réessaie.");
    setNote({ text: `Envoyé à ${group.author?.prenom ?? "son auteur"}`, bad: false });
  }

  function pose(placedId: string, values: Partial<PlacedSticker>) {
    if (!id) return;
    patch(id, (row) => ({
      ...row,
      stickers: row.stickers.map((item) => (item.id === placedId ? { ...item, ...values } : item)),
    }));
  }

  async function unstick(item: PlacedSticker) {
    if (!id) return;
    patch(id, (row) => ({ ...row, stickers: row.stickers.filter((other) => other.id !== item.id) }));
    const result = await removeStorySticker(id, item.id);
    if (result.ok) return;
    patch(id, (row) => ({ ...row, stickers: [...row.stickers, item] }));
    fail("Le sticker n'a pas pu être retiré. Réessaie.");
  }

  async function erase() {
    if (!id || erasing === "busy") return;
    if (erasing === "") return setErasing("ask");
    setErasing("busy");
    const gone = await onDelete(id);
    setErasing("");
    setPanel(null);
    if (gone) setIndex((value) => Math.max(0, value - (position === group.items.length - 1 ? 1 : 0)));
    else fail("Le statut n'a pas pu être supprimé. Réessaie.");
  }

  function down(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button, a, input, audio, video")) return;
    if (writing) return field.current?.blur();
    event.currentTarget.setPointerCapture(event.pointerId);
    touch.current = { x: event.clientX, y: event.clientY, at: performance.now() };
    dispatch({ type: "pause" });
  }

  function drag(event: React.PointerEvent<HTMLDivElement>) {
    if (!touch.current) return;
    const dy = event.clientY - touch.current.y;
    const dx = event.clientX - touch.current.x;
    setPull(dy > 12 && dy > Math.abs(dx) ? dy : 0);
  }

  function up(event: React.PointerEvent<HTMLDivElement>) {
    const from = touch.current;
    if (!from) return;
    touch.current = null;
    setPull(0);
    dispatch({ type: "resume" });
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (dy > CLOSE_SWIPE_PX && dy > Math.abs(dx)) return onClose();
    if (Math.abs(dx) > PAGE_SWIPE_PX && Math.abs(dx) > Math.abs(dy)) return goAuthor(dx < 0 ? 1 : -1);
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10 || performance.now() - from.at > HOLD_MS) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX - box.left < box.width * 0.32) prev();
    else next();
  }

  if (!current || typeof document === "undefined") return null;

  /* ── Rendu ───────────────────────────────────────────────────────── */

  const author = group.author;
  const name = author?.prenom ?? "Compte supprimé";
  const tone = storyTone(current.id);
  const live = lives.find((row) => row.host_id === group.authorId);
  const link = src ? extractLinks(current.caption)[0] : null;
  const shown = waiting ? "attente" : src ? "media" : "mots";
  const before = groups[at - 1];
  const after = groups[at + 1];

  return createPortal(
    <div
      ref={stage}
      role="dialog"
      aria-modal="true"
      aria-label={`Story de ${name}`}
      className="sv"
      data-halt={halted || undefined}
      data-hold={play.paused || undefined}
    >
      {before ? <Beside group={before} side="ar" onGo={() => goAuthor(-1)} /> : null}

      <div className="sv-main" key={group.authorId} data-way={way || undefined}>
        <div
          className="sv-card"
          data-show={shown}
          style={{
            "--bgc": `var(--av-${tone})`,
            "--fgc": `var(--av-${tone}-fg)`,
            transform: pull ? `translateY(${pull * 0.6}px) scale(${Math.max(0.86, 1 - pull / 1600)})` : undefined,
          } as CSSProperties}
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={up}
          onPointerCancel={() => {
            touch.current = null;
            setPull(0);
            dispatch({ type: "resume" });
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          {src && audio ? (
            <div key={current.id} className="sv-audio" role="group" aria-label={musicTitle ? "Statut musical" : "Note vocale"}>
              <span className="sv-audio-icon" aria-hidden="true">
                <FxIcon name={musicTitle ? "vol" : "mic"} size={36} />
              </span>
              <b>{musicTitle || "Note vocale"}</b>
              {!musicTitle && current.caption ? <p>{current.caption}</p> : null}
              {musicTitle && current.caption.includes("\n") ? <p>{current.caption.slice(current.caption.indexOf("\n") + 1)}</p> : null}
              <span className="sv-audio-wave" aria-hidden="true">
                {[3, 7, 4, 9, 5, 8, 3, 6, 10, 4, 7, 5].map((height, i) => (
                  <i key={i} style={{ height: `${height * 4}px` }} />
                ))}
              </span>
              <audio
                src={src}
                controls
                playsInline
                preload="auto"
                onLoadedMetadata={(event) => {
                  const length = event.currentTarget.duration;
                  if (Number.isFinite(length) && length > 0) setSeconds(length);
                  setReady(current.id);
                }}
                onLoadedData={() => setReady(current.id)}
                onError={() => setReady(current.id)}
                onEnded={next}
              />
            </div>
          ) : src && video ? (
            <video
              key={current.id}
              src={src}
              className="sv-media"
              data-fit="contain"
              playsInline
              preload="auto"
              muted={muted}
              onLoadedMetadata={(event) => {
                const length = event.currentTarget.duration;
                if (Number.isFinite(length) && length > 0) setSeconds(length);
                setReady(current.id);
              }}
              onLoadedData={() => setReady(current.id)}
              onError={() => setReady(current.id)}
              onEnded={next}
            />
          ) : src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={current.id}
              src={src}
              alt={current.caption || `Statut de ${name}`}
              className="sv-media"
              data-fit={tall ? "cover" : "contain"}
              draggable={false}
              decoding="async"
              fetchPriority="high"
              onLoad={(event) => {
                const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
                setTall(w / h > 0.48 && w / h < 0.66);
                setReady(current.id);
              }}
              onError={() => setReady(current.id)}
            />
          ) : !waiting ? (
            <p key={current.id} className="sv-words" data-size={captionSize(current.caption)}>
              {splitContent(current.caption).map((part, i) =>
                part.href ? (
                  <InlineExternalLink key={i} href={part.href} text={part.text} />
                ) : (
                  <span key={i}>{part.text}</span>
                ),
              )}
            </p>
          ) : null}

          {waiting ? <span className="sv-wait" role="status" aria-label="Chargement du statut" /> : null}

          <PlacedStickers
            key={`s-${current.id}`}
            items={entry?.stickers ?? []}
            editable={mine}
            onBusy={setMoving}
            onPose={pose}
            onSettle={async (placedId, values, back) => {
              const result = await moveStorySticker(current.id, placedId, values);
              if (result.ok) return;
              pose(placedId, back);
              fail("La position n'a pas été gardée. Réessaie.");
            }}
            onRemove={(item) => void unstick(item)}
          />

          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer nofollow ugc" className="sv-link">
              <FxIcon name="link" size={18} />
              {linkHost(link)}
            </a>
          ) : null}

          <header className="sv-top">
            <div className="sv-bars" aria-hidden="true">
              {group.items.map((item, i) => (
                <span key={item.id} data-state={i < position ? "fait" : i === position ? "ici" : undefined}>
                  {i === position ? (
                    <i
                      key={`${item.id}-${seconds ?? 0}`}
                      style={
                        still
                          ? { transform: "none", animation: "none" }
                          : { animationDuration: `${seconds ? seconds * 1000 : readingMs(current.caption, Boolean(src))}ms` }
                      }
                      onAnimationEnd={() => {
                        if (!video) next();
                      }}
                    />
                  ) : null}
                </span>
              ))}
            </div>
            <div className="sv-who">
              <Link href={author ? `/u/${author.pseudo}` : "#"} className="sv-id">
                <Avatar handle={author?.pseudo} name={name} color={author?.avatar_color} src={author?.avatar_url} px={42} />
                <span>
                  <b>{mine ? "Ta story" : name}</b>
                  <time dateTime={current.created_at}>{timeAgo(current.created_at)}</time>
                </span>
              </Link>
              {video ? (
                <button type="button" className="sv-b" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Activer le son" : "Couper le son"}>
                  <FxIcon name={muted ? "volx" : "vol"} size={22} />
                </button>
              ) : null}
              {live ? (
                <Link href={`/live/${live.id}`} className="sv-live">
                  <FxIcon name="live" size={18} /> En direct
                </Link>
              ) : me && !mine ? (
                <button type="button" className="sv-b" onClick={() => setPanel("direct")} aria-label="Lancer ou programmer un direct">
                  <FxIcon name="live" size={22} />
                </button>
              ) : null}
              {me ? (
                <button type="button" className="sv-b" onClick={() => setPanel("options")} aria-label="Plus d'options" aria-haspopup="dialog">
                  <FxIcon name="more" size={22} />
                </button>
              ) : null}
              <button ref={closer} type="button" className="sv-b" onClick={onClose} aria-label="Fermer la story">
                <FxIcon name="x" size={24} />
              </button>
            </div>
          </header>

          {flying ? (
            <span className="sv-fly" aria-hidden="true" onAnimationEnd={(event) => event.target === event.currentTarget && setFlying(null)}>
              <StickerFace kind={flying.kind} glyph={flying.glyph} fg={flying.fg} bg={flying.bg} assetId={flying.id} size={190} motion="play" />
            </span>
          ) : null}
          {note ? (
            <p role={note.bad ? "alert" : "status"} className="sv-note" data-bad={note.bad || undefined}>
              {note.bad ? null : <FxIcon name="check" size={18} />}
              {note.text}
            </p>
          ) : null}
        </div>

        <footer className="sv-dock">
          {mine ? (
            <>
              <div className="sv-row">
                <button type="button" className="sv-pill sv-pill--seen" onClick={() => setPanel("vues")} aria-label="Voir qui a regardé ce statut">
                  {viewers?.length ? (
                    <span className="sv-faces" aria-hidden="true">
                      {viewers.slice(0, 3).map((person) => (
                        <Avatar key={person.id} handle={person.pseudo} name={person.prenom} color={person.avatar_color} px={28} />
                      ))}
                    </span>
                  ) : (
                    <FxIcon name="eye" size={20} />
                  )}
                  {entry?.views ? `${entry.views} vue${entry.views > 1 ? "s" : ""}` : "Aucune vue"}
                </button>
                {entry?.likes ? (
                  <span className="sv-pill"><FxIcon name="heart" size={20} /> {entry.likes}</span>
                ) : null}
                <button type="button" className="sv-pill" onClick={() => setPanel("stickers")}>
                  <FxIcon name="sticker" size={20} /> Sticker
                </button>
              </div>
              <div className="sv-row">
                <button type="button" className="sv-go" onClick={() => setPanel("direct")}>
                  <FxIcon name="live" size={20} /> Lancer un direct
                </button>
                <button type="button" className="sv-pill" onClick={() => router.push("/agenda?nouveau=direct")}>
                  <FxIcon name="calplus" size={20} /> Programmer
                </button>
              </div>
            </>
          ) : me ? (
            <form className="sv-row" onSubmit={(event) => void reply(event)}>
              <span className="sv-field">
                <input
                  ref={field}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onFocus={() => setWriting(true)}
                  onBlur={() => setWriting(false)}
                  maxLength={STORY_REPLY_MAX}
                  enterKeyHint="send"
                  autoComplete="off"
                  aria-label={`Répondre à ${name}`}
                  placeholder={`Répondre à ${name}`}
                />
                <button type="button" onClick={() => setPanel("stickers")} aria-label="Répondre avec un sticker">
                  <FxIcon name="sticker" size={24} />
                </button>
              </span>
              {draft.trim() ? (
                <button type="submit" className="sv-send" disabled={sending} aria-label="Envoyer la réponse" onPointerDown={(event) => event.preventDefault()}>
                  <FxIcon name="send" size={22} />
                </button>
              ) : (
                <button type="button" className="sv-heart" aria-pressed={entry?.liked ?? false} aria-label={entry?.liked ? "Retirer le j'aime" : "Aimer cette story"} onClick={() => void like()}>
                  <FxIcon name="heart" size={26} />
                </button>
              )}
            </form>
          ) : (
            <Link href="/login" className="sv-go">Se connecter pour répondre</Link>
          )}
        </footer>
      </div>

      {after ? <Beside group={after} side="av" onGo={() => goAuthor(1)} /> : null}

      <Sheet open={panel === "stickers"} onClose={() => setPanel(null)} title={mine ? "Poser un sticker" : `Un sticker pour ${name}`}>
        <StickerGrid onPick={(sticker) => void pick(sticker)} onCreate={() => router.push("/stickers")} />
      </Sheet>

      <Sheet open={panel === "vues"} onClose={() => setPanel(null)} title="Vu par">
        {viewers === null ? (
          <p className="sv-none">Chargement</p>
        ) : viewers.length === 0 ? (
          <p className="sv-none">Personne n&apos;a encore regardé ce statut. Il reste visible 24 heures.</p>
        ) : (
          <ul className="sv-list">
            {viewers.map((person) => (
              <li key={person.id}>
                <Link href={`/u/${person.pseudo}`}>
                  <Avatar handle={person.pseudo} name={person.prenom} color={person.avatar_color} px={44} />
                  <span><b>{person.prenom}</b>@{person.pseudo}</span>
                  <time dateTime={person.seenAt}>{timeAgo(person.seenAt)}</time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet
        open={panel === "options"}
        onClose={() => {
          setPanel(null);
          setErasing("");
        }}
        title={mine ? "Ta story" : `Story de ${name}`}
      >
        <div className="sv-opts">
          {video ? <OfflineVideoButton url={src} /> : null}
          {author ? (
            <Link href={`/u/${author.pseudo}`}><FxIcon name="user" size={22} /> Voir le profil</Link>
          ) : null}
          {mine ? (
            <button type="button" data-bad onClick={() => void erase()} disabled={erasing === "busy"}>
              <FxIcon name="trash" size={22} />
              {erasing === "ask" ? "Confirmer la suppression" : erasing === "busy" ? "Suppression…" : "Supprimer ce statut"}
            </button>
          ) : (
            <ReportButton me={me?.id ?? null} targetId={current.id} targetType="story" targetAuthorId={current.author_id} targetLabel="cette story" />
          )}
        </div>
      </Sheet>

      {panel === "direct" && me ? (
        <LiveSheet me={me.id} onClose={() => setPanel(null)} onSchedule={() => router.push("/agenda?nouveau=direct")} />
      ) : null}
    </div>,
    document.body,
  );
}

/** Sur ordinateur, la personne d'avant et celle d'après restent en vue. */
function Beside({ group, side, onGo }: { group: StoryGroup; side: "ar" | "av"; onGo: () => void }) {
  const first = group.items[0];
  const tone = storyTone(first.id);
  const name = group.author?.prenom ?? "Compte supprimé";
  return (
    <button
      type="button"
      className="sv-side"
      data-side={side}
      onClick={onGo}
      aria-label={`${side === "av" ? "Suivant" : "Précédent"} : ${name}`}
      style={{ "--bgc": `var(--av-${tone})`, "--fgc": `var(--av-${tone}-fg)` } as CSSProperties}
    >
      <Avatar handle={group.author?.pseudo} name={name} color={group.author?.avatar_color} src={group.author?.avatar_url} px={64} />
      <b>{name}</b>
      <FxIcon name="chev" size={22} />
    </button>
  );
}
