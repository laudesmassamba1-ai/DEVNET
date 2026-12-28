"use client";

import { useEffect, useState } from "react";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { fetchCommunities, fetchMine, fetchParts } from "@/lib/communities";
import { BLANK, publishIn } from "@/lib/community-post";
import type { Community, CommunityFlair, PostWithAuthor } from "@/lib/types";

/** Reprendre une publication dans une communauté : l'original y est cité. */
export function ShareTo({ post, me, onClose }: { post: PostWithAuthor; me: string; onClose: () => void }) {
  const toast = useToast();
  const [places, setPlaces] = useState<Community[] | null>(null);
  const [place, setPlace] = useState<Community | null>(null);
  const [flairs, setFlairs] = useState<CommunityFlair[]>([]);
  const [flair, setFlair] = useState<string | null>(null);
  const [title, setTitle] = useState(post.title?.trim() || post.text.split("\n")[0].slice(0, 120));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void Promise.all([fetchCommunities(), fetchMine()]).then(([rows, mine]) => {
      const ids = new Set(mine.map((one) => one.id));
      if (alive) setPlaces(rows.filter((one) => ids.has(one.id) && one.id !== post.community_id));
    });
    return () => { alive = false; };
  }, [post.community_id]);
  async function choose(next: Community) {
    setPlace(next); setFlair(null);
    setFlairs((await fetchParts(next.id)).flairs.filter((one) => one.kind === "post" && !one.staff_only));
  }
  async function send() {
    if (!place || busy) return;
    setBusy(true);
    const { id, error, waiting } = await publishIn(place.id, me, { ...BLANK, title, flair }, post.id);
    setBusy(false);
    if (!id) return toast(error ?? "Elle n'a pas été partagée, réessaie", "err");
    toast(waiting ? `Envoyée à l'équipe de ${place.name}` : `Partagée dans ${place.name}`);
    onClose();
  }
  const needs = Boolean(place?.flair_required && flairs.length > 0 && !flair);
  return (
    <Sheet open onClose={onClose} title="Partager dans une communauté" footer={<button type="button" className="ev-cta" disabled={!place || busy || needs || !title.trim()} onClick={() => void send()}>{busy ? "Envoi…" : place ? `Publier dans ${place.name}` : "Choisis une communauté"}</button>}>
      <div className="fm">
        {places === null ? <p className="lvs-note" role="status">Chargement…</p> : places.length === 0 ? <p className="lvs-note">Rejoins une communauté pour y partager cette publication.</p> : (
          <ul className="cm-pick">{places.map((one) => <li key={one.id}><button type="button" aria-pressed={place?.id === one.id} onClick={() => void choose(one)}><GroupPhoto id={one.id} title={one.name} photo={one.photo_url} px={40} /><span><b>{one.name}</b><small>{one.member_count} membre{one.member_count > 1 ? "s" : ""}</small></span></button></li>)}</ul>
        )}
        {place && flairs.length > 0 ? <fieldset className="cx"><legend>Étiquette</legend><div className="cm-flairs">{flairs.map((one) => <button key={one.id} type="button" data-tone={one.tone || undefined} aria-pressed={flair === one.id} onClick={() => setFlair(flair === one.id ? null : one.id)}>{one.name}</button>)}</div></fieldset> : null}
        <label>Titre<input className="cx-in" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      </div>
    </Sheet>
  );
}
