"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { haptic } from "@/lib/haptics";
import { readDraft, writeDraft } from "@/lib/message-drafts";
import { canSendMessage, type MessageAttachment } from "@/lib/message-media";
import { prepareFile, sortFiles } from "@/lib/message-upload";
import { play } from "@/lib/sounds";
import type { RecordedNote } from "@/lib/voice/note";

type Written = { id: string; text: string; is_code?: boolean };
/** Ce qui part. Un sticker ou un GIF part seul, sans le texte commencé. */
export type Outgoing<T> = { text: string; attachment?: MessageAttachment; code: boolean; replyTo: T | null };

/**
 * Écrire dans une conversation ou un canal : brouillon gardé, réponse,
 * correction, code, fichiers. L'écran décide de ce que devient le message.
 */
export function useWriter<T extends Written>({ place, field: fieldId, open, refuse, onPost, onEdit }: {
  /** Le brouillon se range ici. */
  place: string;
  /** L'identifiant du champ, pour y remettre le curseur. */
  field: string;
  open: boolean;
  /** Pourquoi ces fichiers ne peuvent pas partir, ou `null`. */
  refuse?: (files: File[]) => string | null;
  onPost: (message: Outgoing<T>) => void | Promise<void>;
  onEdit: (message: T, text: string, code: boolean) => void;
}) {
  const toast = useToast();
  const [draft] = useState(() => readDraft(place));
  const text = useRef(draft);
  const [field, setField] = useState(draft);
  const [reset, setReset] = useState(0);
  const [code, setCode] = useState(false);
  const [replyTo, setReplyTo] = useState<T | null>(null);
  const [editing, setEditing] = useState<T | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState<{ at: number; of: number; part: number } | null>(null);

  const clear = useCallback(() => {
    text.current = "";
    writeDraft(place, "");
    setField("");
    setReset((n) => n + 1);
    setCode(false);
  }, [place]);
  const cancel = useCallback(() => {
    if (editing) { setEditing(null); clear(); } else setReplyTo(null);
  }, [clear, editing]);
  const focus = useCallback(() => requestAnimationFrame(() => document.getElementById(fieldId)?.focus()), [fieldId]);
  const edit = useCallback((message: T) => {
    setReplyTo(null);
    setEditing(message);
    text.current = message.text;
    setField(message.text);
    setCode(Boolean(message.is_code));
    focus();
  }, [focus]);
  const reply = useCallback((message: T) => {
    if (editing) { setEditing(null); clear(); }
    setReplyTo(message);
    focus();
  }, [clear, editing, focus]);

  async function send(attachment?: MessageAttachment, words?: string) {
    const body = (words ?? text.current).trim();
    if (editing && !attachment) {
      if (!body) return;
      const target = editing;
      cancel();
      return onEdit(target, body, code);
    }
    if (!canSendMessage(body, attachment)) return;
    const alone = attachment !== undefined && attachment.kind !== "media" && words === undefined;
    const message: Outgoing<T> = { text: alone ? "" : body, attachment, code: alone ? false : code, replyTo };
    play("envoi");
    haptic("light");
    setReplyTo(null);
    if (!alone && words === undefined) clear();
    await onPost(message);
  }
  /** Remet un texte refusé dans le champ : on ne perd pas ce qu'on a écrit. */
  const giveBack = useCallback((words: string) => {
    if (text.current.trim()) return;
    text.current = words;
    writeDraft(place, words);
    setField(words);
    setReset((n) => n + 1);
  }, [place]);

  function take(list: File[]) {
    if (!open || sending) return;
    const { kept, refused } = sortFiles(list);
    if (refused) toast(refused, "err");
    const no = kept.length > 0 ? refuse?.(kept) : null;
    if (no) return toast(no, "err");
    if (kept.length > 0) setFiles(kept);
  }
  async function sendFiles(list: File[], caption: string, voice?: RecordedNote) {
    setFiles([]);
    for (const [i, file] of list.entries()) {
      setSending({ at: i + 1, of: list.length, part: 0 });
      const { attachment, error, note } = await prepareFile(file, ({ sent, total }) => setSending({ at: i + 1, of: list.length, part: total > 0 ? sent / total : 0 }), voice);
      if (note) toast(note);
      if (!attachment) { toast(error ?? "Ce fichier n'est pas parti", "err"); continue; }
      await send(attachment, i === list.length - 1 ? caption : "");
    }
    setSending(null);
  }
  const sendVoice = (note: RecordedNote) => {
    const no = refuse?.([note.file]);
    if (no) return toast(no, "err");
    void sendFiles([note.file], "", note);
  };
  const change = (next: string) => { text.current = next; if (!editing) writeDraft(place, next); };

  return { field, reset, code, toggleCode: () => setCode((on) => !on), replyTo, editing, reply, edit, cancel, files, setFiles, sending, take, sendFiles, sendVoice, send, change, giveBack };
}
