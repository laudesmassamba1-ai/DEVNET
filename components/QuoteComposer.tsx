"use client";

import { useState, useRef } from "react";
import { Icon } from "./Icon";
import { useMentionSuggest } from "./MentionSuggest";
import { QuotedPostCard } from "./QuotedPostCard";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { quotePost } from "@/lib/social";
import type { QuotedPost } from "@/lib/types";

/**
 * Citer une publication : un commentaire **et** l'original.
 *
 * La feuille garde les deux sous les yeux — le champ en haut, l'aperçu
 * en bas — parce qu'une citation sans contexte est un commentaire
 * orphelin. Le bouton reste désactivé tant que le texte est vide : une
 * citation sans mots n'est qu'un repost déguisé, et le produit a déjà
 * un geste pour ça.
 */
export function QuoteComposer({
  post,
  meId,
  open,
  onClose,
  onQuoted,
}: {
  post: QuotedPost;
  meId: string | null;
  open: boolean;
  onClose: () => void;
  /** Appelé avec l'identifiant de la citation publiée. */
  onQuoted?: (id: string) => void;
}) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  // Une citation nomme souvent quelqu'un : la complétion évite d'écrire
  // un pseudo de mémoire au moment où l'on parle de cette personne.
  const mention = useMentionSuggest({
    inputRef: fieldRef,
    value: text,
    onChange: setText,
    enabled: open && Boolean(meId),
  });

  async function publish() {
    if (!meId) {
      toast("Connecte-toi pour citer une publication", "err");
      return;
    }
    if (!text.trim()) {
      toast("Écris un commentaire pour citer", "err");
      return;
    }

    setBusy(true);
    const { id, error } = await quotePost(post.id, meId, text);
    setBusy(false);

    if (error || !id) {
      toast(error ?? "Citation impossible", "err");
      return;
    }

    toast("Citation publiée");
    setText("");
    onClose();
    onQuoted?.(id);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Citer la publication">
      <div className="px-(--gutter) pb-2">
        <div className="relative mb-3">
          <textarea
            ref={fieldRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (mention.handleKeyDown(event)) return;
            }}
            rows={4}
            maxLength={4000}
            aria-label="Commentaire de la citation"
            placeholder="Qu’est-ce que tu en penses ?"
            className="w-full rounded-(--radius-input) border border-line-3
              bg-surface px-3.5 py-3 text-15 leading-[1.6]
              placeholder:text-chalk-4"
          />
          {mention.list}
        </div>

        <div className="mb-3">
          <QuotedPostCard post={post} />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="tnum font-mono text-11 text-chalk-4">
            {text.length}/4000
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-(--h-tap) items-center rounded-(--radius-input)
                border border-transparent px-4 text-13 font-bold text-chalk-2
                transition-colors hover:bg-surface-2 hover:text-chalk"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={publish}
              disabled={busy || !text.trim()}
              className="mo-press inline-flex h-(--h-tap) items-center gap-2
                rounded-(--radius-input) border border-line-3 bg-signal px-4
                text-13 font-bold text-void shadow-sh-2 disabled:opacity-40"
            >
              <Icon name="reply" size={14} strokeWidth={2.2} />
              {busy ? "Publication…" : "Citer"}
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
