"use client";

import { FxIcon } from "@/components/flamme/FxIcon";
import { RemoteImage } from "@/components/RemoteImage";
import { Swap } from "@/components/flamme/Swap";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { VISIBILITY_ICON, VISIBILITY_LABEL } from "@/lib/communities";
import { toneFor } from "@/lib/ui/tone";

/** L'en-tête : la bannière, la photo, et ce qu'on peut y faire. */
export function Head({ api, canPost, busy, onWrite, onJoin, onNotify, onMine, onAbout, onTeam }: {
  api: CommunityApi; canPost: boolean; busy: boolean;
  onWrite: () => void; onJoin: () => void; onNotify: () => void; onMine: () => void; onAbout: () => void; onTeam: (view: "file" | "reglages") => void;
}) {
  const { place, mine, staff, canManageContent, inside, parts } = api;
  if (!place) return null;
  const tone = toneFor(place.slug);
  const waiting = mine?.waiting ?? 0;
  const about = place.description || parts.rules.length + parts.guides.length + parts.team.length > 0;
  return (
    <header className="cm-h" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
      <div className="cm-ban" data-photo={Boolean(place.banner_url) || undefined}>
        {place.banner_url ? <RemoteImage src={place.banner_url} alt="" /> : <i aria-hidden="true"><FxIcon name="hash" size={150} /></i>}
      </div>
      <div className="cm-id">
        <GroupPhoto id={place.id} title={place.name} photo={place.photo_url} px={88} />
        <div>
          <h1 className="disp">{place.name}</h1>
          <p><span><FxIcon name="users" size={16} />{place.member_count} membre{place.member_count > 1 ? "s" : ""}</span><span><FxIcon name={VISIBILITY_ICON[place.visibility]} size={16} />{VISIBILITY_LABEL[place.visibility]}</span></p>
        </div>
      </div>
      {place.description ? <p className="cm-say">{place.description}</p> : null}
      <div className="cm-acts">
        {inside ? null : <button type="button" className="btn pri" disabled={busy} onClick={onJoin}><Swap>{busy ? "Entrée…" : "Rejoindre"}</Swap></button>}
        {canPost ? <button type="button" className={`btn ${inside ? "pri" : "soft"}`} onClick={onWrite}><FxIcon name="edit" size={17} />Publier</button> : null}
        {inside ? <button type="button" className="ib" aria-pressed={mine?.notify} aria-label={mine?.notify ? "Ne plus être prévenu des publications" : "Être prévenu des publications"} onClick={onNotify}><FxIcon name="bell" size={20} full={mine?.notify} /></button> : null}
        {inside ? <button type="button" className="ib" aria-label="Moi dans cette communauté" onClick={onMine}><FxIcon name="user" size={20} /></button> : null}
        {about ? <button type="button" className="ib cm-only" aria-label="Règles, guides et équipe" onClick={onAbout}><FxIcon name="info" size={20} /></button> : null}
        {staff || canManageContent ? <button type="button" className="ib" aria-label="Réglages de la communauté" onClick={() => onTeam("reglages")}><FxIcon name="settings" size={20} /></button> : null}
      </div>
      {staff && waiting > 0 ? <button type="button" className="cm-wait" onClick={() => onTeam("file")}><FxIcon name="shield" size={20} /><span>{waiting > 1 ? `${waiting} éléments attendent` : "Un élément attend"} l&apos;équipe</span><FxIcon name="chev" size={18} /></button> : null}
    </header>
  );
}
