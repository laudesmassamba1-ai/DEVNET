"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { useToast } from "@/components/Toast";
import { fetchSavedSearches, forgetSearch, keepSearch, type SavedSearch } from "@/lib/search-more";

/** Les recherches gardées ; la courante se garde d'un geste. */
export function SavedSearches({ me, term, onPick }: { me: string; term: string; onPick: (query: string) => void }) {
  const toast = useToast();
  const [list, setList] = useState<SavedSearch[]>([]);
  const load = () => fetchSavedSearches(me).then(setList);
  useEffect(() => {
    let alive = true;
    void fetchSavedSearches(me).then((rows) => {
      if (alive) setList(rows);
    });
    return () => {
      alive = false;
    };
  }, [me]);

  const kept = list.find((one) => one.query === term);
  if (term) {
    return (
      <div className="svs">
        <button type="button" className="btn soft" aria-pressed={Boolean(kept)} onClick={() => void (kept ? forgetSearch(kept.id) : keepSearch(me, term)).then((error) => (error ? toast("Ça n'a pas marché, réessaie", "err") : load()))}>
          <FxIcon name={kept ? "check" : "bookmark"} size={17} /> {kept ? "Recherche gardée" : "Garder cette recherche"}
        </button>
      </div>
    );
  }
  if (list.length === 0) return null;
  return (
    <div className="svs" role="group" aria-label="Recherches gardées">
      {list.map((one) => (
        <span key={one.id}>
          <button type="button" onClick={() => onPick(one.query)}><FxIcon name="search" size={16} />{one.query}</button>
          <button type="button" aria-label={`Oublier « ${one.query} »`} onClick={() => void forgetSearch(one.id).then(load)}><FxIcon name="x" size={16} /></button>
        </span>
      ))}
    </div>
  );
}
