"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ObjectCards } from "@/components/ObjectCard";
import { FxIcon } from "@/components/flamme/FxIcon";
import { StickerFace } from "@/components/StickerFace";
import { haptic } from "@/lib/haptics";
import type { LiveFeed } from "@/lib/live-feed";
import type { LiveChatLine } from "@/lib/lives";
import { HOUSE_STICKERS } from "@/lib/sticker-catalog";
import { toneFor } from "@/lib/ui/tone";

const PACKS = new Set(["rires", "coeurs", "humeurs", "mains", "fete", "code"]);
const EMOTES = HOUSE_STICKERS.filter((sticker) => PACKS.has(sticker.pack) && sticker.builtin);
const NAMED = new Map(EMOTES.map((sticker) => [sticker.builtin!, sticker]));
const TOKEN = /:([a-z0-9-]{2,40}):/g;

function Emote({ name, size, plays = true }: { name: string; size: number; plays?: boolean }) {
  return (
    <StickerFace kind="image" builtin={name} assetId="" glyph="" fg="" bg="" size={size} alt={NAMED.get(name)?.name ?? ""} motion={plays ? "play" : "none"} />
  );
}

/** Le texte d'un message, ses stickers à leur place. Seul, un sticker s'affiche en grand. */
export function Body({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  if (parts.length === 1) return text;
  const alone = parts.every((part, i) => (i % 2 ? NAMED.has(part) : !part.trim())) && parts.length <= 7;
  return parts.map((part, i) => {
    if (i % 2 === 0) return part;
    return NAMED.has(part) ? <Emote key={i} name={part} size={alone ? 64 : 30} /> : `:${part}:`;
  });
}

/** Un message. L'hôte le touche pour agir dessus ; chacun peut retirer le sien. */
const Line = memo(function Line({ line, host, acts, open, muted, onOpen, onAct }: {
  line: LiveChatLine;
  host: boolean;
  acts: "hote" | "auteur" | null;
  open: boolean;
  muted: boolean;
  onOpen: (id: string | null) => void;
  onAct: (what: "avant" | "retirer" | "taire", line: LiveChatLine) => void;
}) {
  const tone = toneFor(line.author?.pseudo ?? "", line.author?.avatar_color);
  const name = line.author?.prenom ?? "Compte supprimé";
  return (
    <div className="lv-line-msg" data-open={open || undefined} data-acts={acts !== null || undefined}>
      <Avatar name={line.author?.prenom} handle={line.author?.pseudo} color={line.author?.avatar_color} src={line.author?.avatar_url} px={30} />
      <div>
        <b style={{ "--name": tone.bg } as React.CSSProperties}>{name}</b>
        {host ? <i>Hôte</i> : null}
        <p><Body text={line.body} /></p>
        <ObjectCards text={line.body} />
        {open && acts ? (
          <span className="lv-acts" role="group" aria-label={`Message de ${name}`}>
            {acts === "hote" ? <button type="button" onClick={() => onAct("avant", line)}><FxIcon name="pin" size={17} /> Mettre en avant</button> : null}
            <button type="button" onClick={() => onAct("retirer", line)}><FxIcon name="trash" size={17} /> Retirer</button>
            {acts === "hote" && !host ? <button type="button" onClick={() => onAct("taire", line)}><FxIcon name="msgoff" size={17} /> {muted ? "Rendre la parole" : "Faire taire"}</button> : null}
          </span>
        ) : null}
      </div>
      {acts ? (
        <button type="button" className="lv-more" aria-label={`Agir sur le message de ${name}`} aria-expanded={open} onClick={() => onOpen(open ? null : line.id)}>
          <FxIcon name={open ? "x" : "more"} size={18} />
        </button>
      ) : null}
    </div>
  );
});

/** Le chat d'un direct : des lignes serrées, un nom de couleur, on lit en regardant. */
export function LiveChat({ feed, lines, hostId, me, lead, hushed, onProblem }: {
  feed: LiveFeed;
  lines: LiveChatLine[];
  hostId: string;
  me: string | null;
  /** L'hôte tient son chat. */
  lead: boolean;
  hushed: string[];
  onProblem: (text: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [behind, setBehind] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const last = lines.at(-1)?.id;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // On suit la conversation, sauf si la personne relit plus haut.
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) el.scrollTop = el.scrollHeight;
    else setBehind(true);
  }, [last]);

  // Le cadre change de taille (plein écran, sondage, clavier) : on reste au dernier message.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let end = true;
    const note = () => {
      end = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    };
    const watch = new ResizeObserver(() => {
      if (end) el.scrollTop = el.scrollHeight;
    });
    watch.observe(el);
    el.addEventListener("scroll", note, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener("scroll", note);
    };
  }, []);

  // Les actions d'un message s'ouvrent sous lui : on les amène à l'écran.
  useEffect(() => {
    if (open) box.current?.querySelector("[data-open]")?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const act = useCallback(
    (what: "avant" | "retirer" | "taire", line: LiveChatLine) => {
      setOpen(null);
      const work =
        what === "avant" ? feed.spotlight(line) : what === "retirer" ? feed.hide(line) : feed.hush(line.author_id, !feed.read().hushed.includes(line.author_id));
      void work.then((problem) => problem && onProblem("Ça n'a pas marché, réessaie."));
    },
    [feed, onProblem],
  );

  return (
    <div className="lv-talk">
      <div
        className="lv-chat"
        ref={box}
        role="log"
        aria-live="polite"
        tabIndex={0}
        aria-label="Messages"
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) setBehind(false);
        }}
      >
        {lines.length === 0 ? <p className="lv-none">Écris le premier message.</p> : null}
        {lines.map((line) => (
          <Line
            key={line.id}
            line={line}
            host={line.author_id === hostId}
            acts={lead ? "hote" : line.author_id === me ? "auteur" : null}
            open={open === line.id}
            muted={hushed.includes(line.author_id)}
            onOpen={setOpen}
            onAct={act}
          />
        ))}
      </div>
      {behind ? (
        <button
          type="button"
          className="lv-newer"
          onClick={() => {
            box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
            setBehind(false);
          }}
        >
          Voir les nouveaux messages
        </button>
      ) : null}
    </div>
  );
}

/** Le champ du chat. Il grandit d'une planche de stickers, posée au-dessus. */
export function LiveComposer({ placeholder, plain = false, limit = 280, disabled = false, onSay }: {
  placeholder: string;
  /** Sans stickers : une question se lit à voix haute. */
  plain?: boolean;
  limit?: number;
  disabled?: boolean;
  onSay: (body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || disabled) return;
    setDraft("");
    setOpen(false);
    haptic("light");
    if (!(await onSay(body))) setDraft(body);
  }

  return (
    <div className="lv-write">
      {open ? (
        <div className="lv-emotes" role="group" aria-label="Stickers du chat">
          {EMOTES.map((sticker) => (
            <button
              key={sticker.id}
              type="button"
              aria-label={sticker.name}
              data-haptic="select"
              onClick={() => {
                setDraft((text) => `${text}${text && !text.endsWith(" ") ? " " : ""}:${sticker.builtin}: `.slice(0, 280));
                input.current?.focus({ preventScroll: true });
              }}
            >
              <Emote name={sticker.builtin!} size={36} plays={false} />
            </button>
          ))}
        </div>
      ) : null}
      <form className="lv-form" onSubmit={(event) => void send(event)}>
        {plain ? <span className="lv-form__help"><FxIcon name="help" size={21} /></span> : (
          <button type="button" aria-label="Stickers" aria-expanded={open} onClick={() => setOpen(!open)}>
            <FxIcon name={open ? "x" : "smile"} size={22} />
          </button>
        )}
        <input
          ref={input}
          value={draft}
          maxLength={limit}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
          placeholder={placeholder}
          aria-label={plain ? "Ta question" : "Message au chat"}
        />
        {draft.trim() && !disabled ? (
          <button type="submit" aria-label="Envoyer"><FxIcon name="send" size={20} /></button>
        ) : null}
      </form>
    </div>
  );
}
