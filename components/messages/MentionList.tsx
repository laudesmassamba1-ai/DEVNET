"use client";

import { Avatar } from "@/components/Avatar";
import { findEmojis } from "@/lib/emojis";
import { fold } from "@/lib/fold";
import { rankMentionCandidates, type MentionQuery } from "@/lib/mention-suggest";
import { EVERYONE } from "@/lib/message-thread";

/** Qui on peut citer ici. */
export type Citable = { id: string; prenom: string; pseudo: string; avatar_color?: string | null; avatar_url?: string | null; /** Un rôle du salon, ou un emoji du salon. */ kind?: "role" | "emoji"; url?: string };

/** Les personnes de cette conversation qui répondent à ce qu'on tape après « @ ». */
export function citable(people: Citable[], query: MentionQuery | null): Citable[] {
  if (!query) return [];
  const word = fold(query.query);
  const known = people.filter((one) => one.pseudo && (fold(one.pseudo).includes(word) || fold(one.prenom).includes(word)));
  const ranked = rankMentionCandidates(known, query.query, 6);
  const roles = known.filter((one) => one.kind === "role").slice(0, 3);
  if (roles.length > 0 && word) return [...new Set([...roles, ...ranked])].slice(0, 6);
  return EVERYONE.startsWith(word) && people.length > 1 ? [{ id: EVERYONE, prenom: "Tout le monde", pseudo: EVERYONE }, ...ranked].slice(0, 6) : ranked;
}

/** « :feu » : les emojis dont le nom contient ce qu'on tape, ceux du salon d'abord. */
export function emojiQueryAt(text: string, caret: number): MentionQuery | null {
  const found = /(^|\s):([\p{L}0-9_]{2,24})$/u.exec(text.slice(0, caret));
  return found ? { start: caret - found[2].length - 1, query: found[2] } : null;
}
export function emojisLike(emojis: { id: string; name: string; url: string }[], typed: string): Citable[] {
  const word = fold(typed);
  const house = emojis.filter((one) => one.name.includes(word)).sort((a, b) => Number(b.name.startsWith(word)) - Number(a.name.startsWith(word))).slice(0, 4)
    .map((one): Citable => ({ id: one.id, prenom: `:${one.name}:`, pseudo: one.name, kind: "emoji", url: one.url }));
  const common = findEmojis(word, 6).map((one): Citable => ({ id: one.emoji, prenom: one.name, pseudo: one.emoji, kind: "emoji" }));
  return [...house, ...common].slice(0, 6);
}

export function MentionList({ id, choices, index, onPick, onIndex }: { id: string; choices: Citable[]; index: number; onPick: (one: Citable) => void; onIndex: (i: number) => void }) {
  if (choices.length === 0) return null;
  return (
    <ul className="ms-cites" id={id} role="listbox" aria-label={choices[0].kind === "emoji" ? "Emojis" : "Citer quelqu'un"} onMouseDown={(e) => e.preventDefault()}>
      {choices.map((one, i) => (
        <li key={one.id} role="option" aria-selected={i === index} onMouseEnter={() => onIndex(i)} onClick={() => onPick(one)}>
          {one.kind === "emoji" && !one.url ? <span className="ms-cites__emo" aria-hidden="true">{one.pseudo}</span> : one.kind === "emoji" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={one.url} alt="" width={30} height={30} />
          ) : one.id === EVERYONE || one.kind === "role" ? <span className="ms-cites__all" aria-hidden="true">@</span> : <Avatar name={one.prenom} handle={one.pseudo} color={one.avatar_color ?? undefined} src={one.avatar_url} px={32} />}
          <span><b>{one.prenom}</b>{one.kind === "emoji" ? null : <small>@{one.pseudo}</small>}</span>
        </li>
      ))}
    </ul>
  );
}
