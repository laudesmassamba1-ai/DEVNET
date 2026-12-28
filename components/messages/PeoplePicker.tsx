"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { fold } from "@/lib/fold";
import { searchPeople } from "@/lib/search";
import { fetchFriends } from "@/lib/share-inside";
import type { UserLite } from "@/lib/types";

/** Choisir des personnes : ses contacts d'abord, tout DevNet dès qu'on tape. */
export function PeoplePicker({ me, picked, onPicked, onOne, without, max = 99 }: {
  me: string;
  picked?: UserLite[];
  onPicked?: (people: UserLite[]) => void;
  /** Un seul choix : la personne touchée suffit. */
  onOne?: (person: UserLite) => void;
  without?: ReadonlySet<string>;
  max?: number;
}) {
  const [words, setWords] = useState("");
  const [friends, setFriends] = useState<UserLite[] | null>(null);
  const [found, setFound] = useState<{ words: string; people: UserLite[] } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const asked = words.trim().replace(/^@/, "");

  useEffect(() => {
    let alive = true;
    void fetchFriends(me).then((rows) => { if (alive) setFriends(rows); }, () => { if (alive) setFriends([]); });
    return () => { alive = false; };
  }, [me]);
  useEffect(() => {
    if (!asked) return;
    let alive = true;
    const timer = setTimeout(() => void searchPeople(asked).then((result) => { if (alive) setFound({ words: asked, people: result.data }); }), 180);
    return () => { alive = false; clearTimeout(timer); };
  }, [asked]);

  const rows = useMemo(() => {
    const word = fold(asked);
    const near = (friends ?? []).filter((one) => !word || fold(`${one.prenom} ${one.pseudo}`).includes(word));
    const others = asked && found?.words === asked ? found.people.filter((one) => !near.some((two) => two.id === one.id)) : [];
    return [...near, ...others].filter((one) => one.id !== me && !without?.has(one.id));
  }, [asked, found, friends, me, without]);
  const chosen = new Set(picked?.map((one) => one.id));
  const waiting = friends === null || (asked.length > 0 && found?.words !== asked);

  function touch(person: UserLite) {
    if (onOne) return onOne(person);
    if (!picked || !onPicked) return;
    if (chosen.has(person.id)) return onPicked(picked.filter((one) => one.id !== person.id));
    if (picked.length >= max) return;
    onPicked([...picked, person]);
    setWords("");
    field.current?.focus();
  }

  return (
    <div className="ms-pick">
      {picked && picked.length > 0 ? (
        <ul className="ms-pick__in">
          {picked.map((one) => (
            <li key={one.id}>
              <button type="button" aria-label={`Retirer ${one.prenom}`} onClick={() => touch(one)}>
                <span><Avatar name={one.prenom} handle={one.pseudo} color={one.avatar_color} src={one.avatar_url} px={46} /><i><FxIcon name="x" size={12} /></i></span>
                <small>{one.prenom}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <label className="search ms-pick__q">
        <FxIcon name="search" size={20} />
        <input ref={field} value={words} placeholder="Prénom ou pseudo" aria-label="Chercher une personne" autoComplete="off" onChange={(e) => setWords(e.target.value)} />
      </label>
      {rows.length > 0 ? (
        <ul className="ms-people">
          {rows.map((one) => (
            <li key={one.id}>
              <button type="button" aria-pressed={onOne ? undefined : chosen.has(one.id)} onClick={() => touch(one)}>
                <Avatar name={one.prenom} handle={one.pseudo} color={one.avatar_color} src={one.avatar_url} px={44} />
                <span><b>{one.prenom}</b><small>@{one.pseudo}</small></span>
                {onOne ? null : <i className="ms-tick"><FxIcon name="check" size={15} /></i>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lvs-note" role="status">{waiting ? "Recherche…" : asked ? `Personne ne répond à « ${asked} ».` : "Cherche quelqu'un par son prénom ou son pseudo."}</p>
      )}
    </div>
  );
}
