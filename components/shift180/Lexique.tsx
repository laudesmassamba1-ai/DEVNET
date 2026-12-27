"use client";

import { useEffect, useState } from "react";
import { fetchLexicon, type Word } from "@/lib/shift180/lesson";

const flat = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Tous les mots du parcours, avec une recherche qui ignore les accents. */
export function Lexique() {
  const [words, setWords] = useState<Word[] | null | undefined>(undefined);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let alive = true;
    void fetchLexicon().then((value) => {
      if (alive) setWords(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (words === undefined) return <div className="s18-wait" role="status" aria-label="Chargement du lexique"><span /></div>;
  if (words === null) return <p className="s18-sample">Le lexique ne s’ouvre pas. Vérifie ta connexion, puis reviens sur cet onglet.</p>;
  const asked = flat(query.trim());
  /* Le mot lui-même d'abord, puis les définitions qui en parlent. */
  const found = asked
    ? [...words.filter((one) => flat(one.term).includes(asked)), ...words.filter((one) => !flat(one.term).includes(asked) && flat(one.definition).includes(asked))]
    : words;
  return (
    <section className="s18-lex">
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Chercher un mot" aria-label="Chercher un mot du lexique" />
      <p role="status">{found.length ? `${found.length} mot${found.length > 1 ? "s" : ""}` : `Aucun mot pour « ${query.trim()} »`}</p>
      <dl>
        {found.map((one) => (
          <div key={one.term}>
            <dt>{one.term}</dt>
            <dd>{one.definition}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
