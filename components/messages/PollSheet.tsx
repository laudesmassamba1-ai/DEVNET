"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { MAX_CHOICES, messagePollProblem, type MessagePollDraft } from "@/lib/message-poll";

/** Écrire un sondage. Une ligne vide apparaît dès que la dernière est remplie. */
export function PollSheet({ open, onClose, onSend }: { open: boolean; onClose: () => void; onSend: (draft: MessagePollDraft) => void }) {
  const toast = useToast();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [many, setMany] = useState(false);

  function write(at: number, value: string) {
    setOptions((prev) => {
      const next = prev.map((one, i) => (i === at ? value : one));
      return next.length < MAX_CHOICES && next.every((one) => one.trim()) ? [...next, ""] : next;
    });
  }
  function send() {
    const draft = { question, options: options.filter((one) => one.trim()), many };
    const problem = messagePollProblem(draft);
    if (problem) return toast(problem, "err");
    onSend(draft);
    setQuestion("");
    setOptions(["", ""]);
    setMany(false);
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title="Sondage" footer={<button type="button" className="ev-cta" onClick={send}>Envoyer le sondage</button>}>
      <div className="fm">
        <label>Question
          <input className="cx-in" value={question} maxLength={200} placeholder="On se retrouve quand ?" onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <fieldset className="cx">
          <legend>Réponses</legend>
          {options.map((one, i) => (
            <div className="cx-row" key={i}>
              <input className="cx-in" value={one} maxLength={100} aria-label={`Réponse ${i + 1}`} placeholder={`Réponse ${i + 1}`} onChange={(e) => write(i, e.target.value)} />
              {options.length > 2 && (one || i < options.length - 1) ? (
                <button type="button" className="ib" aria-label={`Retirer la réponse ${i + 1}`} onClick={() => setOptions((prev) => prev.filter((_, k) => k !== i))}><FxIcon name="x" size={18} /></button>
              ) : null}
            </div>
          ))}
        </fieldset>
        <label className="ms-switch"><span>Plusieurs réponses possibles</span><input type="checkbox" role="switch" checked={many} onChange={(e) => setMany(e.target.checked)} /></label>
      </div>
    </Sheet>
  );
}
