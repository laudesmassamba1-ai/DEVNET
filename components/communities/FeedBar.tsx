"use client";

import { useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import type { FeedApi } from "@/components/communities/useFeed";
import { PERIODS, SORTS } from "@/lib/communities";
import { focusOnMount } from "@/lib/focus-on-mount";
import type { CommunityFlair } from "@/lib/types";

/** Trier, choisir la période, une étiquette, ou chercher un mot. */
export function FeedBar({ feed, flairs }: { feed: FeedApi; flairs: CommunityFlair[] }) {
  const { ask, set } = feed;
  const [seeking, setSeeking] = useState(false);
  const timed = ask.sort === "top" || ask.sort === "discute";
  return (
    <div className="cm-bar">
      <div className="cm-line">
        <div className="chips" role="group" aria-label="Ordre des publications">
          <SlideMark on={ask.sort} />
          {SORTS.map((one) => <button key={one.id} type="button" className={`chip${ask.sort === one.id ? " on" : ""}`} aria-pressed={ask.sort === one.id} onClick={() => set({ sort: one.id })}>{one.label}</button>)}
        </div>
        <button type="button" className="ib" aria-expanded={seeking} aria-label={seeking ? "Fermer la recherche" : "Chercher dans la communauté"} onClick={() => { setSeeking(!seeking); if (seeking) set({ words: "" }); }}><FxIcon name={seeking ? "x" : "search"} size={20} /></button>
      </div>
      {seeking ? <label className="search"><FxIcon name="search" size={19} /><input ref={focusOnMount} value={ask.words} aria-label="Chercher dans la communauté" placeholder="Un mot du titre ou du texte" onChange={(e) => set({ words: e.target.value })} /></label> : null}
      {timed ? <div className="cm-days" role="group" aria-label="Période">{PERIODS.map((one) => <button key={one.days} type="button" aria-pressed={ask.days === one.days} onClick={() => set({ days: one.days })}>{one.label}</button>)}</div> : null}
      {flairs.length > 0 ? (
        <div className="cm-flairs" role="group" aria-label="Étiquettes">
          <button type="button" aria-pressed={ask.flair === null} onClick={() => set({ flair: null })}>Toutes</button>
          {flairs.map((one) => <button key={one.id} type="button" data-tone={one.tone || undefined} aria-pressed={ask.flair === one.id} onClick={() => set({ flair: ask.flair === one.id ? null : one.id })}>{one.name}</button>)}
        </div>
      ) : null}
    </div>
  );
}
