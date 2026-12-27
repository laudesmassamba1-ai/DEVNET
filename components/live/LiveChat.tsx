"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ObjectCards } from "@/components/ObjectCard";
import { FxIcon } from "@/components/flamme/FxIcon";
import { StickerFace } from "@/components/StickerFace";
import { haptic } from "@/lib/haptics";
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
function Body({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  if (parts.length === 1) return text;
  const alone = parts.every((part, i) => (i % 2 ? NAMED.has(part) : !part.trim())) && parts.length <= 7;
  return parts.map((part, i) => {
    if (i % 2 === 0) return part;
    return NAMED.has(part) ? <Emote key={i} name={part} size={alone ? 64 : 30} /> : `:${part}:`;
  });
}

/** Le chat d'un direct : des lignes serrées, un nom de couleur, on lit en regardant. */
export function LiveChat({ lines, hostId }: { lines: LiveChatLine[]; hostId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [behind, setBehind] = useState(false);
  const last = lines.at(-1)?.id;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // On suit la conversation, sauf si la personne relit plus haut.
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) el.scrollTop = el.scrollHeight;
    else setBehind(true);
  }, [last]);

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
        {lines.map((line) => {
          const tone = toneFor(line.author?.pseudo ?? "", line.author?.avatar_color);
          return (
            <div key={line.id} className="lv-line-msg">
              <Avatar name={line.author?.prenom} handle={line.author?.pseudo} color={line.author?.avatar_color} src={line.author?.avatar_url} px={30} />
              <div>
                <b style={{ "--name": tone.bg } as React.CSSProperties}>{line.author?.prenom ?? "Compte supprimé"}</b>
                {line.author_id === hostId ? <i>Hôte</i> : null}
                <p><Body text={line.body} /></p>
                <ObjectCards text={line.body} />
              </div>
            </div>
          );
        })}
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
export function LiveComposer({ placeholder, onSay }: {
  placeholder: string;
  onSay: (body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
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
        <button type="button" aria-label="Stickers" aria-expanded={open} onClick={() => setOpen(!open)}>
          <FxIcon name={open ? "x" : "smile"} size={22} />
        </button>
        <input
          ref={input}
          value={draft}
          maxLength={280}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
          placeholder={placeholder}
          aria-label="Message au chat"
        />
        {draft.trim() ? (
          <button type="submit" aria-label="Envoyer"><FxIcon name="send" size={20} /></button>
        ) : null}
      </form>
    </div>
  );
}
