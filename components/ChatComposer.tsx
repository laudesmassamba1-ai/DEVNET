"use client";

import { createContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { MorphIcon } from "@/components/flamme/MorphIcon";
import { citable, emojiQueryAt, emojisLike, MentionList, type Citable } from "@/components/messages/MentionList";
import { VoiceBar } from "@/components/voice/VoiceBar";
import { applyMention, mentionQueryAt } from "@/lib/mention-suggest";
import type { RecordedNote } from "@/lib/voice/note";
import { stillness } from "@/lib/ui/motion";

/**
 * La place du panneau de stickers, sous la barre : sur téléphone, il prend
 * celle du clavier. Les pièces jointes y posent leur contenu.
 */
export const ComposerDock = createContext<{
  slot: HTMLElement | null;
  open: boolean;
  setOpen: (next: boolean) => void;
} | null>(null);

/**
 * Le composeur de message — privé et groupe.
 *
 * Un seul composant pour les deux écrans : c'est le même geste, et deux
 * copies divergeraient dès la première retouche.
 *
 * ## Pourquoi il reste à sa place
 *
 * La barre est un frère de la liste de messages dans une colonne flex :
 * seule la liste défile et le composeur garde sa propre place au bas de
 * la conversation. `sticky` dans une liste à hauteur variable ne garantit
 * pas cet ancrage, en particulier quand le contenu est court ou que le
 * clavier mobile redimensionne la fenêtre.
 *
 * ## Le rendu, sans cadre doublé
 *
 * Les bulles et le champ portaient une bordure **et** une ombre dure
 * décalée. Sur fond encre, cette ombre se lit comme une seconde bordure
 * mal alignée — l'air d'un élément cassé plutôt que d'un élément posé.
 * Ici les surfaces sont plates : c'est la bordure qui tient le contour,
 * le fond qui tient la hiérarchie.
 */
export function ChatComposer({
  id,
  value,
  onValueChange,
  onSend,
  onTyping,
  placeholder,
  disabled = false,
  sending = false,
  held = false,
  code,
  onToggleCode,
  attachments,
  onVoice,
  resetKey,
  people,
  emojis,
  onFiles,
  onEditLast,
  onEscape,
}: {
  id: string;
  value: string;
  onValueChange: (next: string) => void;
  onSend: () => void;
  onTyping?: () => void;
  placeholder: string;
  disabled?: boolean;
  sending?: boolean;
  /** On peut écrire, mais pas encore envoyer : canal en mode lent. */
  held?: boolean;
  /**
   * Présent là où coller du code a un sens : canaux de groupe et messages
   * privés (migration 041). Le drapeau ne change que le rendu — le texte
   * reste du texte, jamais interprété.
   */
  code?: boolean;
  onToggleCode?: () => void;
  /**
   * Boutons de pièces jointes (GIF, sticker), rendus à gauche du champ.
   * Le composeur ne sait pas ce qu'ils envoient : il ouvre la place, les
   * écrans décident. Un GIF ou un sticker part **au choix**, sans étape
   * de confirmation : c'est le geste d'une messagerie, pas d'un e-mail.
   */
  attachments?: React.ReactNode;
  /** Note vocale : présent, le bouton rond est un micro tant que le champ est vide. */
  onVoice?: (note: RecordedNote) => void;
  /** Change de valeur pour vider le brouillon local après un envoi ou un
   *  changement de fil, sans re-rendre tout l’écran à chaque touche. */
  resetKey?: string | number;
  /** Les personnes qu'on peut citer avec « @ ». */
  people?: Citable[];
  /** Les emojis du salon, proposés après « : ». */
  emojis?: { id: string; name: string; url: string }[];
  /** Une image ou un fichier collé dans le champ. */
  onFiles?: (files: File[]) => void;
  /** Flèche haut dans un champ vide : reprendre son dernier message. */
  onEditLast?: () => void;
  onEscape?: () => void;
}) {
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [choice, setChoice] = useState(0);
  /** Une liste refermée avec Échap ne revient pas pour la même arobase. */
  const [shut, setShut] = useState(-1);
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(value);
  const [speaking, setSpeaking] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [docked, setDocked] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const lastValue = useRef(value);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  // Le parent reste maître du texte (correction, changement de fil), mais
  // la frappe ne le traverse plus : le champ garde son brouillon et ne
  // prévient le parent que pour les gestes qui en ont besoin.
  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    setDraft(value);
  }, [value]);

  const firstReset = useRef(true);
  useEffect(() => {
    // Au montage, `value` fait foi : un brouillon existant (correction,
    // message repris) ne doit pas être effacé par la clé initiale.
    if (resetKey === undefined) return;
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    setDraft("");
    lastValue.current = valueRef.current;
  }, [resetKey]);

  // La hauteur suit le contenu. On repart d'`auto` à chaque frappe :
  // mesurer sur une hauteur déjà étirée rendrait le champ impossible à
  // rétrécir — il ne ferait que grandir.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draft]);

  const naming = !code ? emojiQueryAt(draft, caret) : null;
  const asking = naming ?? (people && !code ? mentionQueryAt(draft, caret) : null);
  const choices = asking && asking.start !== shut ? (naming ? emojisLike(emojis ?? [], asking.query) : citable(people!, asking)) : [];
  const at = Math.min(choice, Math.max(0, choices.length - 1));

  function cite(one: Citable) {
    if (!asking) return;
    const emoji = one.url ? `:${one.pseudo}:` : one.pseudo;
    const next = one.kind === "emoji"
      ? { text: `${draft.slice(0, asking.start)}${emoji} ${draft.slice(caret)}`, caret: asking.start + emoji.length + 1 }
      : applyMention(draft, caret, asking, one.pseudo);
    setDraft(next.text);
    lastValue.current = next.text;
    onValueChange(next.text);
    setCaret(next.caret);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(next.caret, next.caret);
    });
  }

  const empty = draft.trim().length === 0;
  const talk = Boolean(onVoice) && empty;

  const dock = useMemo(
    () => ({
      slot,
      open: docked,
      setOpen: (next: boolean) => {
        setDocked(next);
        // Le clavier et le panneau se relaient : un seul occupe le bas.
        if (next) ref.current?.blur();
        else ref.current?.focus();
      },
    }),
    [slot, docked],
  );

  /* La barre monte avec le panneau, d'un seul bloc, au lieu de sauter. */
  useLayoutEffect(() => {
    if (!docked || !slot || stillness()) return;
    const rise = slot.offsetHeight;
    host.current?.animate(
      [{ transform: `translateY(${rise}px)` }, { transform: "none" }],
      { duration: 300, easing: "cubic-bezier(.22,.8,.25,1)" },
    );
  }, [docked, slot]);

  if (speaking && onVoice) {
    return (
      <VoiceBar
        onClose={() => setSpeaking(false)}
        onSend={(note) => {
          setSpeaking(false);
          onVoice(note);
        }}
      />
    );
  }

  return (
    <ComposerDock.Provider value={dock}>
    <div className="chat-composer" ref={host}>
    <MentionList id={listId} choices={choices} index={at} onPick={cite} onIndex={setChoice} />
    <div className="chat-composer-row" data-writing={!empty}>
      <div className="chat-composer-field">
        {attachments}

        <textarea
          id={id}
          ref={ref}
          value={draft}
          rows={1}
          disabled={disabled}
          onFocus={() => setDocked(false)}
          onChange={(e) => {
            setDraft(e.target.value);
            onValueChange(e.target.value);
            setCaret(e.target.selectionStart ?? e.target.value.length);
            setChoice(0);
            if (!e.target.value) setShut(-1);
            onTyping?.();
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            // Un tableur colle son texte et son image : on garde le texte.
            if (!onFiles || files.length === 0 || e.clipboardData.types.includes("text/plain")) return;
            e.preventDefault();
            onFiles(files);
          }}
          role={people ? "combobox" : undefined}
          aria-expanded={people ? choices.length > 0 : undefined}
          aria-controls={choices.length > 0 ? listId : undefined}
          aria-autocomplete={people ? "list" : undefined}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (choices.length > 0) {
              const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
              if (step) {
                e.preventDefault();
                return setChoice((at + step + choices.length) % choices.length);
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                return cite(choices[at]);
              }
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                return setShut(asking!.start);
              }
            }
            if (e.key === "ArrowUp" && !draft && onEditLast) {
              e.preventDefault();
              return onEditLast();
            }
            if (e.key === "Escape" && onEscape) return onEscape();
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={placeholder}
          className="max-h-33 min-h-9.5 flex-1 resize-none border-0 bg-transparent
            px-1 py-[9px] text-base leading-[1.5] outline-none
            placeholder:text-chalk-4 disabled:opacity-50"
        />

        {onToggleCode && (!empty || code) && (
          <button
            type="button"
            onClick={onToggleCode}
            aria-pressed={code}
            aria-label="Envoyer comme code"
            title="Envoyer comme code"
            className="chat-composer-code mo-press"
            data-active={code ? "true" : "false"}
          >
            <FxIcon name="code" size={20} />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          if (!talk) return onSend();
          setDocked(false);
          setSpeaking(true);
        }}
        disabled={sending || disabled || held || (empty && !talk)}
        aria-label={talk ? "Enregistrer une note vocale" : "Envoyer"}
        aria-busy={sending || undefined}
        className="chat-composer-send"
        data-talk={talk}
      >
        {/* Un seul bouton : au premier mot, le micro devient la flèche. */}
        <MorphIcon name={talk ? "mic" : "send"} size={22} />
      </button>
    </div>
    <div className="chat-composer-slot" ref={setSlot} />
    </div>
    </ComposerDock.Provider>
  );
}

/**
 * La barre du bas — en **flux**, dernier enfant de la colonne de
 * discussion. Elle est `shrink-0` : la liste au-dessus prend toute la
 * hauteur restante et défile, la barre ne bouge jamais.
 *
 * `maxWidth` borne la barre sans borner le fond : autour d'elle, c'est le
 * vide de la conversation qui passe, pas un bandeau plein largeur. Un
 * fond pleine largeur derrière une barre centrée fait une bande
 * rectangulaire qui n'a l'air de rien appartenir.
 */
export function ComposerBar({
  children,
  maxWidth = 720,
}: {
  children: React.ReactNode;
  maxWidth?: number;
}) {
  return (
    <div
      className="chat-composer-bar relative z-10 shrink-0 border-t border-line-2/70 glass-strong px-3
        pb-[max(0.75rem,var(--sa-b))] pt-2"
    >
      <div className="mx-auto w-full" style={{ maxWidth }}>
        <div className="relative isolate">
          {children}
        </div>
      </div>
    </div>
  );
}
