"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Avatar, Spinner } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { sendCodeMention, CODE_MENTION_MAX } from "@/lib/code-mentions";
import { findUserByPseudo } from "@/lib/repo";
import { searchPeople } from "@/lib/search";
import type { UserLite } from "@/lib/types";

/**
 * La bulle de mention d’une ligne de code.
 *
 * Elle s’ouvre au clavier : on tape `@` en fin de ligne, l’éditeur
 * prépare le commentaire du langage, puis cette carte prend le relais.
 * Une mention déjà écrite (`// @pseudo`) la rouvre après une pause.
 *
 * Le destinataire est **résolu avant l’envoi** : on ne peut pas notifier
 * un pseudo qui n’existe pas. Entrée envoie, Maj+Entrée ajoute une ligne,
 * Échap ferme. La carte est ancrée à la ligne concernée sur grand écran,
 * et devient une feuille basse sur téléphone.
 */
export function CodeMentionBubble({
  projectId,
  path,
  line,
  snippet,
  authorId,
  initialPseudo,
  anchor,
  onClose,
  onMentioned,
}: {
  projectId: string;
  path: string;
  line: number;
  snippet: string;
  authorId: string;
  /** Pseudo détecté dans le commentaire, s’il y en a un. */
  initialPseudo?: string;
  /** Position écran du curseur, pour ancrer la carte. */
  anchor?: { top: number; left: number; height: number; line: number } | null;
  onClose: () => void;
  /** Appelé après un envoi réussi, avec le pseudo retenu. */
  onMentioned?: (pseudo: string) => void;
}) {
  const toast = useToast();
  const [query, setQuery] = useState(initialPseudo ?? "");
  const [recipient, setRecipient] = useState<UserLite | null>(null);
  const [candidates, setCandidates] = useState<UserLite[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(Boolean(initialPseudo));
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [desktop, setDesktop] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const messageRef = useRef<HTMLTextAreaElement | null>(null);
  const recipientRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!initialPseudo) return;
    let alive = true;
    void (async () => {
      const found = await findUserByPseudo(initialPseudo);
      if (!alive) return;
      setResolving(false);
      if (found.user) {
        setRecipient(found.user);
        setQuery(found.user.pseudo);
      } else {
        setError(`Aucun compte @${initialPseudo}. Choisis une personne ci-dessous.`);
      }
    })();
    return () => {
      alive = false;
    };
  }, [initialPseudo]);

  useEffect(() => {
    if (recipient) return;
    const term = query.trim().replace(/^@/, "");
    if (!term) return;

    let alive = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void (async () => {
        const found = await searchPeople(term);
        if (!alive) return;
        setCandidates(found.data.filter((user) => user.id !== authorId));
        setSearching(false);
        setActive(0);
      })();
    }, 180);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [authorId, query, recipient]);

  useEffect(() => {
    if (recipient) {
      messageRef.current?.focus();
    } else if (!resolving) {
      recipientRef.current?.focus();
    }
  }, [recipient, resolving]);

  /* Une carte ancrée doit rester dans la fenêtre, même sur la dernière
     ligne d’un fichier long. On mesure après le rendu (avant la peinture),
     puis on bascule au-dessus du curseur si le bas manque de place. */
  useLayoutEffect(() => {
    if (!desktop || !anchor) return;
    const card = cardRef.current;
    if (!card) return;
    const margin = 12;
    const gap = 14;
    const width = card.offsetWidth || 380;
    const height = card.offsetHeight || 360;
    const left = Math.min(
      Math.max(margin, anchor.left - 16),
      Math.max(margin, window.innerWidth - width - margin),
    );
    // La barre supérieure est au-dessus de tout : on ne glisse pas la
    // carte dessous, sinon son en-tête disparaît derrière elle.
    const topbar = document.querySelector("header");
    const minTop = Math.max(margin, (topbar?.getBoundingClientRect().bottom ?? 0) + margin);
    const bottom = window.innerHeight - margin;
    const below = anchor.top + anchor.height + gap;
    const above = anchor.top - height - gap;
    const top =
      below + height <= bottom
        ? below
        : above >= minTop
          ? above
          : minTop;
    setPosition({
      top,
      left,
      maxHeight: Math.max(220, window.innerHeight - top - margin),
    });
  }, [anchor, desktop, candidates.length, error, recipient, resolving]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) onClose();
    };
    // `capture` : le clic dans l’éditeur ferme la carte avant que Monaco
    // ne déplace le curseur, donc on ne rouvre pas sur une autre ligne
    // dans le même geste.
    document.addEventListener("pointerdown", onPointer, true);
    return () => document.removeEventListener("pointerdown", onPointer, true);
  }, [onClose]);

  function choose(user: UserLite) {
    setRecipient(user);
    setQuery(user.pseudo);
    setCandidates([]);
    setError(null);
  }

  function removeRecipient() {
    setRecipient(null);
    setQuery("");
    setError(null);
    requestAnimationFrame(() => recipientRef.current?.focus());
  }

  async function send() {
    if (sending) return;
    if (!recipient) {
      setError("Choisis la personne à mentionner.");
      recipientRef.current?.focus();
      return;
    }
    if (!message.trim()) {
      setError("Écris un message pour accompagner la mention.");
      messageRef.current?.focus();
      return;
    }

    setSending(true);
    setError(null);
    const result = await sendCodeMention({
      projectId,
      path,
      line,
      message,
      authorId,
      recipientId: recipient.id,
    });
    setSending(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    toast(`Mention envoyée à @${recipient.pseudo}`, "ok");
    if (onMentioned) onMentioned(recipient.pseudo);
    else onClose();
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "Enter" && candidates[active]) {
      event.preventDefault();
      choose(candidates[active]);
      return;
    }
    if (event.key === "ArrowDown" && candidates.length > 0) {
      event.preventDefault();
      setActive((index) => (index + 1) % candidates.length);
      return;
    }
    if (event.key === "ArrowUp" && candidates.length > 0) {
      event.preventDefault();
      setActive((index) => (index - 1 + candidates.length) % candidates.length);
    }
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <section
      ref={cardRef}
      role="dialog"
      aria-label={`Mentionner une personne sur ${path}, ligne ${line}`}
      aria-modal="false"
      data-mention-bubble=""
      className={` fixed z-(--z-sheet) flex max-h-[min(34rem,calc(100dvh-1.5rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-(--radius-card) border border-line-3 bg-surface shadow-sh-3 ${
        desktop ? "left-3 top-3" : "inset-x-3 bottom-3"
      }`}
      style={
        desktop && position
          ? { left: position.left, top: position.top, maxHeight: position.maxHeight }
          : undefined
      }
    >
      <div aria-hidden="true" className="h-0.5 shrink-0 bg-signal" />
      <header className="flex items-start gap-2.5 border-b border-line-2 px-3.5 pb-2.5 pt-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-(--radius-chip) bg-signal/12 text-signal">
          <Icon name="comment" size={14} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="label prompt-label text-signal">mention de code</p>
          <p className="truncate font-mono text-12 text-chalk-3">
            {path}:{line}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la mention"
          className="flex size-8 shrink-0 items-center justify-center rounded-(--radius-chip) text-chalk-4 transition-colors hover:bg-surface-2 hover:text-chalk"
        >
          <Icon name="close" size={12} />
        </button>
      </header>

      <div className="min-h-0 overflow-y-auto px-3.5 pb-3.5 pt-3">
        {snippet && (
          <pre className="mb-3 max-h-16 overflow-auto rounded-(--radius-chip) border-l-2 border-signal/60 bg-surface-2/70 px-2.5 py-1.5 font-mono text-12 leading-[1.65] text-chalk-3">
            {snippet}
          </pre>
        )}

        <label htmlFor="code-mention-recipient" className="prompt-label mb-1.5 block text-chalk-3">
          à qui parles-tu ?
        </label>

        {recipient ? (
          <div className="mb-3 flex items-center gap-2 rounded-(--radius-chip) border border-signal/40 bg-signal/8 px-2 py-1.5">
            <Avatar name={recipient.prenom} handle={recipient.pseudo} color={recipient.avatar_color} />
            <span className="min-w-0 flex-1 truncate text-13">
              <span className="font-bold">{recipient.prenom}</span>{" "}
              <span className="font-mono text-12 text-chalk-3">@{recipient.pseudo}</span>
            </span>
            <button
              type="button"
              onClick={removeRecipient}
              className="shrink-0 rounded-(--radius-chip) px-1.5 py-1 font-mono text-12 text-chalk-4 transition-colors hover:text-signal"
            >
              changer
            </button>
          </div>
        ) : (
          <div className="relative mb-3">
            <div className="flex items-center rounded-(--radius-chip) border border-line-3 bg-surface-2 transition-colors focus-within:border-signal">
              <span aria-hidden="true" className="pl-2.5 font-mono text-13 text-signal">
                @
              </span>
              <input
                ref={recipientRef}
                id="code-mention-recipient"
                value={query}
                onChange={(event) => {
                  const next = event.target.value.replace(/^@/, "");
                  setQuery(next);
                  setError(null);
                  if (!next.trim()) {
                    setCandidates([]);
                    setSearching(false);
                  }
                }}
                onKeyDown={onSearchKeyDown}
                placeholder="pseudo"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                role="combobox"
                aria-expanded={candidates.length > 0}
                aria-controls="code-mention-candidates"
                aria-autocomplete="list"
                className="h-(--h-input) min-w-0 flex-1 bg-transparent px-2 font-mono text-13 outline-none placeholder:text-chalk-4"
              />
              {searching && <Spinner />}
            </div>

            {resolving && (
              <p className="mt-1 font-mono text-12 text-chalk-4">
                Recherche de @{initialPseudo}…
              </p>
            )}

            {!resolving && candidates.length > 0 && (
              <ul
                id="code-mention-candidates"
                role="listbox"
                aria-label="Personnes à mentionner"
                className="mt-1.5 max-h-44 overflow-auto rounded-(--radius-chip) border border-line-3 bg-surface p-1"
              >
                {candidates.map((user, index) => (
                  <li key={user.id} role="option" aria-selected={index === active}>
                    <button
                      type="button"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        choose(user);
                      }}
                      onMouseEnter={() => setActive(index)}
                      className={`flex w-full items-center gap-2 rounded-(--radius-chip) px-2 py-1.5 text-left transition-colors ${
                        index === active ? "bg-signal/12" : "hover:bg-surface-2"
                      }`}
                    >
                      <Avatar name={user.prenom} handle={user.pseudo} color={user.avatar_color} />
                      <span className="min-w-0 flex-1 truncate text-13">
                        {user.prenom}{" "}
                        <span className="font-mono text-12 text-chalk-3">@{user.pseudo}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <label htmlFor="code-mention-message" className="prompt-label mb-1.5 block text-chalk-3">
          ton message
        </label>
        <textarea
          ref={messageRef}
          id="code-mention-message"
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onClose();
              return;
            }
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }}
          rows={3}
          maxLength={CODE_MENTION_MAX}
          placeholder="Explique ce que tu attends de cette ligne…"
          className="block w-full resize-y rounded-(--radius-chip) border border-line-3 bg-surface-2 px-2.5 py-2 text-13 leading-relaxed outline-none placeholder:text-chalk-4 transition-colors focus:border-signal"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="min-w-0 text-12 text-chalk-4">
            <kbd className="rounded-(--radius-chip) border border-line-3 px-1 font-mono text-11">Entrée</kbd> envoie{" "}
            <span aria-hidden="true">·</span>{" "}
            <kbd className="rounded-(--radius-chip) border border-line-3 px-1 font-mono text-11">Maj+Entrée</kbd> ajoute une ligne
          </p>
          <p className={`tnum shrink-0 font-mono text-12 ${message.length > CODE_MENTION_MAX * 0.9 ? "text-warn" : "text-chalk-4"}`}>
            {message.length}/{CODE_MENTION_MAX}
          </p>
        </div>

        {error && (
          <p role="alert" className="mt-2 rounded-(--radius-chip) border border-danger/40 bg-danger/8 px-2 py-1.5 font-mono text-12 text-danger">
            {error}
          </p>
        )}

        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-action inline-flex h-(--h-action) items-center rounded-(--radius-chip) border border-line-2 px-3 text-12 text-chalk-3 transition-colors hover:border-line-3 hover:text-chalk"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || !recipient || !message.trim()}
            className="btn-action mo-press inline-flex h-(--h-action) items-center gap-1.5 rounded-(--radius-chip) border border-signal bg-signal px-3 text-12 font-bold text-void disabled:opacity-40"
          >
            {sending ? <Spinner /> : <Icon name="send" size={12} strokeWidth={2} />}
            {sending ? "Envoi…" : "Envoyer la mention"}
          </button>
        </div>
      </div>
    </section>,
    document.body,
  );
}
