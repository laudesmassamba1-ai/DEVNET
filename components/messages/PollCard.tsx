"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { readPoll, tally, type MessageVote } from "@/lib/message-poll";

/** Un sondage dans la conversation : on touche une réponse, elle se remplit. */
export function PollCard({ text, many, closed, votes, me, names, onVote, onEnd }: {
  text: string; many: boolean; closed: boolean; votes: MessageVote[]; me: string; names: ReadonlyMap<string, string>;
  onVote: (choice: number, on: boolean) => void;
  /** Présent pour l'auteur : terminer le vote. */
  onEnd?: () => void;
}) {
  const [who, setWho] = useState(false);
  const { question, options } = readPoll(text);
  const rows = tally(options, votes, me);
  const people = new Set(votes.map((one) => one.user_id)).size;
  const best = Math.max(...rows.map((one) => one.voters.length), 0);
  return (
    <div className="ms-poll" data-closed={closed}>
      <b>{question}</b>
      <small>{closed ? "Sondage terminé" : many ? "Plusieurs réponses possibles" : "Une seule réponse"}</small>
      <ul>
        {rows.map((row, choice) => (
          <li key={choice}>
            <button type="button" role={many ? "checkbox" : "radio"} aria-checked={row.mine} disabled={closed} data-best={closed && best > 0 && row.voters.length === best}
              style={{ "--part": row.share / 100 } as React.CSSProperties} onClick={() => onVote(choice, !row.mine)}>
              <span className="ms-poll__tick" data-many={many}><FxIcon name="check" size={14} /></span>
              <span className="ms-poll__say">{row.label}</span>
              <span className="ms-poll__n"><Swap>{row.voters.length}</Swap></span>
              <i aria-hidden="true" />
            </button>
            {who && row.voters.length > 0 ? <p>{row.voters.map((id) => (id === me ? "Toi" : names.get(id) ?? "Ancien membre")).join(", ")}</p> : null}
          </li>
        ))}
      </ul>
      <div className="ms-poll__foot">
        {people > 0 ? <button type="button" aria-expanded={who} onClick={() => setWho((one) => !one)}>{who ? "Cacher les votes" : `${people} vote${people > 1 ? "s" : ""}, voir qui`}</button> : <span>Personne n&apos;a encore voté</span>}
        {onEnd && !closed ? <button type="button" onClick={onEnd}>Terminer</button> : null}
      </div>
    </div>
  );
}
