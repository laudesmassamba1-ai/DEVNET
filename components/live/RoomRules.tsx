"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { fetchPeople } from "@/lib/live-pulse";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import type { LivePerson } from "@/lib/types";

const SLOW = [
  { seconds: 0, label: "Libre" },
  { seconds: 5, label: "5 s" },
  { seconds: 15, label: "15 s" },
  { seconds: 30, label: "30 s" },
  { seconds: 60, label: "1 min" },
];
const NOBODY: string[] = [];

/** Le débit du chat, et les personnes que l'hôte fait taire. */
export function RoomRules({ feed, onProblem }: { feed: LiveFeed; onProblem: (text: string) => void }) {
  const slow = useRoom(feed, (room) => room.live?.slow_s ?? 0, 0);
  const hushed = useRoom(feed, (room) => room.hushed, NOBODY);
  const [people, setPeople] = useState<LivePerson[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchPeople(hushed).then((rows) => alive && setPeople(rows));
    return () => {
      alive = false;
    };
  }, [hushed]);

  return (
    <section className="rr">
      <h3>Un message par personne toutes les</h3>
      <span className="mk-chips" role="radiogroup" aria-label="Rythme du chat">
        {SLOW.map((one) => (
          <button key={one.seconds} type="button" role="radio" aria-checked={slow === one.seconds} onClick={() => void feed.change({ slow_s: one.seconds }).then((error) => error && onProblem("Le réglage n'est pas parti, réessaie."))}>
            {one.label}
          </button>
        ))}
      </span>
      {hushed.length > 0 ? (
        <>
          <h3>Sans parole pour ce direct</h3>
          <ul>
            {people.filter((one) => hushed.includes(one.id)).map((one) => (
              <li key={one.id}>
                <span>{one.prenom}</span>
                <button type="button" onClick={() => void feed.hush(one.id, false).then((error) => error && onProblem("Ça n'a pas marché, réessaie."))}><FxIcon name="msg" size={17} /> Rendre la parole</button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
