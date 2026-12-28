"use client";

import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { ReactionGlyph } from "@/components/messages/HouseEmojis";
import { Sheet } from "@/components/Sheet";
import type { Person } from "@/lib/conversations";
import type { MessageRow } from "@/lib/message-delivery";
import type { ReactionSummary } from "@/lib/messages";
import { listTime } from "@/lib/utils";

function PersonLine({ person, say, end }: { person: Pick<Person, "prenom" | "pseudo" | "avatar_color" | "avatar_url">; say?: string; end?: React.ReactNode }) {
  return (
    <li className="ms-line">
      <Avatar name={person.prenom} handle={person.pseudo} color={person.avatar_color} src={person.avatar_url} px={40} />
      <span><b>{person.prenom}</b>{say ? <small>{say}</small> : null}</span>
      {end}
    </li>
  );
}

/** Qui a lu mon message, et quand. */
export function MessageInfo({ message, people, marks, onClose }: { message: MessageRow | null; people: Person[]; marks: Record<string, string | null>; onClose: () => void }) {
  if (!message) return null;
  const sent = Date.parse(message.created_at);
  const read = people.filter((one) => marks[one.id] && Date.parse(marks[one.id]!) >= sent);
  const waiting = people.filter((one) => !read.includes(one));
  return (
    <Sheet open onClose={onClose} title="Qui a lu">
      <div className="ms-info">
        <h3><FxIcon name="checks" size={18} />Lu</h3>
        {read.length > 0 ? <ul>{read.map((one) => <PersonLine key={one.id} person={one} say={`@${one.pseudo}`} />)}</ul> : <p className="lvs-note">Personne pour l&apos;instant.</p>}
        {waiting.length > 0 ? (
          <>
            <h3><FxIcon name="check" size={18} />Envoyé</h3>
            <ul>{waiting.map((one) => <PersonLine key={one.id} person={one} say={`@${one.pseudo}`} />)}</ul>
          </>
        ) : null}
        <p className="lvs-note">Envoyé {listTime(message.created_at)}. Une personne qui cache ses lectures reste dans « Envoyé ».</p>
      </div>
    </Sheet>
  );
}

/** Qui a réagi, emoji par emoji. */
export function WhoReacted({ reactions, people, me, onMine, onClose }: { reactions: ReactionSummary[]; people: ReadonlyMap<string, Person>; me: string; onMine: (emoji: string) => void; onClose: () => void }) {
  if (reactions.length === 0) return null;
  return (
    <Sheet open onClose={onClose} title="Réactions">
      <ul className="ms-info">
        {reactions.flatMap((one) => (one.people ?? []).map((id) => {
          const person = people.get(id);
          return (
            <PersonLine key={`${one.emoji}-${id}`} person={id === me ? { ...(person ?? { pseudo: "", avatar_color: "av-lime", avatar_url: null }), prenom: "Toi" } as Person : person ?? { prenom: "Ancien membre", pseudo: "", avatar_color: "av-lime", avatar_url: null } as unknown as Person}
              end={id === me ? <button type="button" className="ev-b" onClick={() => { onMine(one.emoji); onClose(); }}><ReactionGlyph emoji={one.emoji} /> Retirer</button> : <span className="ms-emo"><ReactionGlyph emoji={one.emoji} /></span>} />
          );
        }))}
      </ul>
    </Sheet>
  );
}
